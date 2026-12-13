export async function POST(): Promise<Response> {
  return Response.json(
    { error: 'Cross-device sync requires the Node server deployment' },
    { status: 501 },
  );
}
