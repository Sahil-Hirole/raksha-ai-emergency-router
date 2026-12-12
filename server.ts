import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  DEFAULT_BENGALURU_COORDS,
  sortHospitalAlerts,
  validateReportText,
} from './src/lib/hospitalRouter.ts';
import type {
  HospitalAlert,
  LanguageCode,
  TriageRecord,
  TriageSeverity,
} from './src/lib/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

// Server-side Gemini client using AI Studio environment secret
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const LANGUAGE_NAMES: Record<LanguageCode, string> = {
  en: 'English',
  hi: 'Hindi (Devanagari script)',
  kn: 'Kannada (Kannada script)',
  te: 'Telugu (Telugu script)',
};

let serverAlerts: HospitalAlert[] = [];
const sseClients = new Set<Response>();

function broadcastAlerts(eventType: string = 'alerts_update') {
  const sorted = sortHospitalAlerts(serverAlerts);
  const payload = `event: ${eventType}\ndata: ${JSON.stringify({ alerts: sorted })}\n\n`;
  for (const client of sseClients) {
    client.write(payload);
  }
}

function normalizeLanguage(val: unknown): LanguageCode {
  if (val === 'hi' || val === 'kn' || val === 'te') return val;
  return 'en';
}

function normalizeSeverity(val: unknown): TriageSeverity {
  const lower = String(val ?? '').toLowerCase();
  if (lower === 'critical') return 'critical';
  if (lower === 'moderate') return 'moderate';
  return 'serious';
}

function extractJson(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('AI returned unreadable JSON response.');
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('503 Request timed out')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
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
    const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
    const language = normalizeLanguage(req.body?.language);
    const patientName =
      typeof req.body?.patient_name === 'string' ? req.body.patient_name.trim() : '';
    const age = typeof req.body?.age === 'string' ? req.body.age.trim() : '';

    const validation = validateReportText(rawText);
    if (!validation.valid) {
      res.status(400).json({ error: validation.reason });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run AI triage.',
      });
      return;
    }

    const targetLanguageName = LANGUAGE_NAMES[language];
    const prompt =
      `Selected user language: ${targetLanguageName}\n` +
      `Patient name (if provided): ${patientName || 'Not provided'}\n` +
      `Patient age (if provided): ${age || 'Not provided'}\n` +
      `Emergency report: "${rawText.trim()}"`;

    const triageConfig = {
      systemInstruction:
        'You are RakshaAI, an emergency medical triage assistant. ' +
        'Return ONLY valid JSON matching the exact schema. ' +
        'Always use cautious wording ("possible", "suggested") and NEVER claim a confirmed medical diagnosis. ' +
        'Classify severity strictly as "critical", "serious", or "moderate". ' +
        `Write "symptoms", "likely_category", and "recommended_action" in ${targetLanguageName} so the caller can read it easily. ` +
        'Always write "english_summary", "required_specialty", and "suggested_equipment" in clear clinical English for the hospital ER dashboard.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          patient_name: {
            type: Type.STRING,
            description: 'Patient name if provided, else "Unknown Patient".',
          },
          age: {
            type: Type.STRING,
            description: 'Patient age if provided or mentioned in text, else "Not specified".',
          },
          symptoms: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: `2 to 4 extracted symptoms written in ${targetLanguageName}.`,
          },
          severity: {
            type: Type.STRING,
            description: 'Must be exactly one of: "critical", "serious", "moderate".',
          },
          likely_category: {
            type: Type.STRING,
            description: `Cautious category label in ${targetLanguageName} (e.g. "possible cardiac emergency").`,
          },
          required_specialty: {
            type: Type.STRING,
            description:
              'Primary hospital specialty in English (e.g. "Cardiac", "Trauma", "Burns", "Neurology", "Pediatrics", "Emergency").',
          },
          suggested_equipment: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 4 suggested clinical resources in English (e.g. "ECG", "Cardiac ICU", "Oxygen").',
          },
          recommended_action: {
            type: Type.STRING,
            description: `Short cautious next-step recommendation in ${targetLanguageName}.`,
          },
          english_summary: {
            type: Type.STRING,
            description: 'Concise clinical summary in English for the receiving hospital team, using cautious phrasing.',
          },
        },
        required: [
          'patient_name',
          'age',
          'symptoms',
          'severity',
          'likely_category',
          'required_specialty',
          'suggested_equipment',
          'recommended_action',
          'english_summary',
        ],
      },
    };

    const attempts: Array<{ model: string; useThinking: boolean; timeoutMs: number }> = [
      { model: 'gemini-4-hydrogen', useThinking: true, timeoutMs: 10000 },
      { model: 'gemini-3.5-flash-lite', useThinking: false, timeoutMs: 10000 },
      { model: 'gemini-4-hydrogen', useThinking: false, timeoutMs: 12000 },
    ];

    let lastError: unknown;
    for (const attempt of attempts) {
      try {
        const result = await withTimeout(
          ai.models.generateContent({
            model: attempt.model,
            contents: [prompt],
            config: attempt.useThinking
              ? { ...triageConfig, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : triageConfig,
          }),
          attempt.timeoutMs,
        );

        const parsed = extractJson(result.text ?? '{}');
        const triage: TriageRecord = {
          id: `CASE-${Date.now().toString(36).toUpperCase()}`,
          patient_name:
            patientName || String(parsed.patient_name ?? 'Unknown Patient').trim(),
          age: age || String(parsed.age ?? 'Not specified').trim(),
          symptoms: Array.isArray(parsed.symptoms)
            ? parsed.symptoms.slice(0, 5).map(String)
            : ['Symptom reported'],
          severity: normalizeSeverity(parsed.severity),
          likely_category: String(
            parsed.likely_category ?? 'possible acute emergency',
          ).trim(),
          required_specialty: String(
            parsed.required_specialty ?? 'Emergency',
          ).trim(),
          suggested_equipment: Array.isArray(parsed.suggested_equipment)
            ? parsed.suggested_equipment.slice(0, 5).map(String)
            : ['Emergency Triage Bay', 'Vital Signs Monitor'],
          recommended_action: String(
            parsed.recommended_action ??
              'Proceed promptly to the nearest equipped emergency hospital or call 112.',
          ).trim(),
          english_summary: String(
            parsed.english_summary ??
              'Possible acute medical emergency requiring prompt emergency evaluation.',
          ).trim(),
          language,
          raw_report: rawText.trim(),
          created_at: new Date().toISOString(),
        };

        res.json({ triage });
        return;
      } catch (err) {
        lastError = err;
        console.warn(
          `Triage attempt failed (${attempt.model}):`,
          err instanceof Error ? err.message : String(err),
        );
      }
    }

    const rawMsg =
      lastError instanceof Error ? lastError.message : 'Unable to reach AI triage service.';
    let friendly = rawMsg;
    try {
      const parsedErr = JSON.parse(rawMsg);
      if (parsedErr?.error?.message) {
        friendly = String(parsedErr.error.message);
      }
    } catch {
      // keep rawMsg
    }

    res.status(502).json({
      error: `AI triage could not complete (${friendly}). Tap Retry to try again.`,
    });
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

  const isProd =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));
  if (isProd) {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RakshaAI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RakshaAI server:', err);
  process.exit(1);
});
