import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkAvailableGeminiModels,
  getTriageEnvironmentInfo,
  runEmergencyTriage,
  type TriageRequestBody,
} from './src/lib/geminiTriage.ts';
import {
  DEFAULT_BENGALURU_COORDS,
  sortHospitalAlerts,
} from './src/lib/hospitalRouter.ts';
import type { HospitalAlert } from './src/lib/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

let serverAlerts: HospitalAlert[] = [];
const sseClients = new Set<Response>();

function broadcastAlerts(eventType: string = 'alerts_update') {
  const sorted = sortHospitalAlerts(serverAlerts);
  const payload = `event: ${eventType}\ndata: ${JSON.stringify({ alerts: sorted })}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      sse: true,
      timestamp: new Date().toISOString(),
      ...getTriageEnvironmentInfo(),
    });
  });

  app.get('/api/models-check', async (_req: Request, res: Response) => {
    const result = await checkAvailableGeminiModels();
    res.status(result.status).json(result.payload);
  });

  app.get('/api/alerts', (_req: Request, res: Response) => {
    res.json({ alerts: sortHospitalAlerts(serverAlerts) });
  });

  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    res.write(
      `event: alerts_update\ndata: ${JSON.stringify({ alerts: sortHospitalAlerts(serverAlerts) })}\n\n`,
    );
    sseClients.add(res);

    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  app.post('/api/triage', async (req: Request, res: Response) => {
    const result = await runEmergencyTriage((req.body ?? {}) as TriageRequestBody);
    res.status(result.status).json(result.payload);
  });

  app.post('/api/prealerts', (req: Request, res: Response) => {
    const alert = req.body?.alert as HospitalAlert | undefined;
    if (!alert || !alert.id || !alert.triage || !alert.hospital_name) {
      res.status(400).json({ error: 'Invalid pre-alert payload.' });
      return;
    }

    const normalized: HospitalAlert = {
      ...alert,
      user_coords: alert.user_coords ?? DEFAULT_BENGALURU_COORDS,
      status: alert.status === 'acknowledged' ? 'acknowledged' : 'incoming',
      sent_at: alert.sent_at || new Date().toISOString(),
      acknowledged_at: alert.acknowledged_at ?? null,
    };

    const existingIdx = serverAlerts.findIndex((a) => a.id === normalized.id);
    if (existingIdx >= 0) {
      serverAlerts[existingIdx] = normalized;
    } else {
      serverAlerts = [normalized, ...serverAlerts.slice(0, 24)];
    }

    broadcastAlerts('prealert_created');
    res.status(201).json({ alert: normalized, alerts: sortHospitalAlerts(serverAlerts) });
  });

  app.post('/api/prealerts/:id/acknowledge', (req: Request, res: Response) => {
    const id = req.params.id;
    const found = serverAlerts.find((a) => a.id === id);
    if (!found) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }

    serverAlerts = serverAlerts.map((a) =>
      a.id === id
        ? { ...a, status: 'acknowledged', acknowledged_at: new Date().toISOString() }
        : a,
    );
    broadcastAlerts('prealert_acknowledged');
    res.json({ alerts: sortHospitalAlerts(serverAlerts) });
  });

  app.post('/api/reset', (_req: Request, res: Response) => {
    serverAlerts = [];
    broadcastAlerts('alerts_reset');
    res.json({ alerts: [] });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  const isProd =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));
  if (isProd) {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RakshaAI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RakshaAI server:', err);
  process.exit(1);
});
