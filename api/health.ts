import { getTriageEnvironmentInfo } from '../src/lib/geminiTriage.ts';

export async function GET(): Promise<Response> {
  return Response.json({
    ok: true,
    sse: false,
    timestamp: new Date().toISOString(),
    ...getTriageEnvironmentInfo(),
  });
}
