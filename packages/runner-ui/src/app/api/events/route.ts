import { connection } from "next/server";
import { forceDemo, getEngineUrl } from "@/lib/engine";

/**
 * Same-origin SSE proxy to the PromptRun engine `/api/events`.
 * Used by the visual runner watch indicator so the browser stays same-origin.
 */
export async function GET() {
  await connection();

  if (forceDemo()) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "log",
              message: "demo — watch SSE not connected",
              ts: Date.now(),
              data: { watchMode: false },
            })}\n\n`,
          ),
        );
        controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  }

  const engineUrl = getEngineUrl();
  let upstream: Response;
  try {
    upstream = await fetch(`${engineUrl}/api/events`, {
      headers: { Accept: "text/event-stream" },
      cache: "no-store",
    });
  } catch {
    return Response.json(
      { error: "engine unreachable" },
      { status: 502 },
    );
  }

  if (!upstream.ok || !upstream.body) {
    return Response.json(
      { error: `engine events ${upstream.status}` },
      { status: 502 },
    );
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
