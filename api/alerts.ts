export async function GET(): Promise<Response> {
  return Response.json({ alerts: [] }, { status: 200 });
}
