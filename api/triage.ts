import { runEmergencyTriage, type TriageRequestBody } from '../src/lib/geminiTriage.ts';

export const maxDuration = 30;

export async function POST(request: Request): Promise<Response> {
  let body: TriageRequestBody;
  try {
    body = (await request.json()) as TriageRequestBody;
  } catch {
    return Response.json(
      { error: 'Invalid JSON request body for AI triage.' },
      { status: 400 },
    );
  }

  try {
    const result = await runEmergencyTriage(body);
    return Response.json(result.payload, { status: result.status });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected server error during AI triage.';
    return Response.json({ error: message }, { status: 500 });
  }
}
