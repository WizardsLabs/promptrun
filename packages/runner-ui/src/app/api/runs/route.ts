import { assertSameOriginMutation, listRuns } from "@/lib/engine";

export async function GET() {
  const { runs, demo } = await listRuns();
  return Response.json({
    runs: runs.map((r) => ({
      id: r.id,
      label: r.label,
      status: r.status,
      startedAt: r.startedAt,
      finishedAt: r.finishedAt,
      totals: r.totals,
      watchMode: r.watchMode,
    })),
    demo,
  });
}

export async function POST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  return Response.json(
    {
      error:
        "Run creation is handled by the PromptRun CLI engine. Start a run from the CLI; this UI observes results.",
    },
    { status: 501 },
  );
}
