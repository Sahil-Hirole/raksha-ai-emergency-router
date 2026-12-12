import { runEmergencyTriage, type TriageRequestBody } from '../src/lib/geminiTriage.ts';

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as TriageRequestBody;
    const result = await runEmergencyTriage(body);
    return Response.json(result.payload, { status: result.status });
  } catch {
    return Response.json(
      { error: 'Invalid request body for AI triage.' },
      { status: 400 },
    );
  }
}
