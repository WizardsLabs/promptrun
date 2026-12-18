import { connection } from "next/server";
import {
  assertSameOriginMutation,
  forceDemo,
  postEngineRun,
  probeEngine,
} from "@/lib/engine";

export async function POST(
  request: Request,
  context: { params: Promise<{ testId: string }> },
) {
  await connection();
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;

  if (forceDemo()) {
    return Response.json(
      { error: "Rerun disabled in demo mode — start the engine with promptrun open" },
      { status: 503 },
    );
  }

  const health = await probeEngine();
  if (health.demo || !health.ok) {
    return Response.json(
      { error: "Engine unreachable", health },
      { status: 503 },
    );
  }

  const { testId: rawId } = await context.params;
  const testId = decodeURIComponent(rawId);
  if (!testId) {
    return Response.json({ error: "testId required" }, { status: 400 });
  }

  try {
    const { run } = await postEngineRun(testId);
    const matched = run.suites.some((s) =>
      s.tests.some((t) => t.id === testId),
    );
    if (!matched) {
      return Response.json(
        { error: `No test matched id ${testId}`, run },
        { status: 404 },
      );
    }
    return Response.json({ run, demo: false, health, testId });
  } catch (e) {
    return Response.json(
      {
        error: e instanceof Error ? e.message : String(e),
      },
      { status: 500 },
    );
  }
}
