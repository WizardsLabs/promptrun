import { fetchRun } from "@/lib/engine";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const { run, demo } = await fetchRun(id);
  return Response.json({ run, demo });
}
