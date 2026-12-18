import { connection } from "next/server";
import {
  assertSameOriginMutation,
  forceDemo,
  postEngineRun,
  probeEngine,
} from "@/lib/engine";

/** Proxy full-suite run to the PromptRun engine (`POST /api/run`). */
export async function POST(request: Request) {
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

  try {
    const { run } = await postEngineRun();
    return Response.json({ run, demo: false, health });
  } catch (e) {
    return Response.json(
      {
        error: e instanceof Error ? e.message : String(e),
      },
      { status: 500 },
    );
  }
}
