import { checkAvailableGeminiModels } from '../src/lib/geminiTriage.ts';

export const maxDuration = 30;

export async function GET(): Promise<Response> {
  const result = await checkAvailableGeminiModels();
  return Response.json(result.payload, { status: result.status });
}
