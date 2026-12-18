import type { EngineTimelineEvent } from "./adapt-engine-run";

export type LiveProgressEvent = EngineTimelineEvent & {
  /** Local client clock when the event was received. */
  receivedAt?: number;
};

/**
 * Parse one SSE `data:` payload into a timeline event.
 * Returns null for heartbeats / non-JSON.
 */
export function parseSseData(data: string): LiveProgressEvent | null {
  const trimmed = data.trim();
  if (!trimmed || trimmed === ":") return null;
  try {
    const parsed = JSON.parse(trimmed) as LiveProgressEvent;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      ...parsed,
      ts: typeof parsed.ts === "number" ? parsed.ts : Date.now(),
      type: typeof parsed.type === "string" ? parsed.type : "log",
      receivedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export function formatLiveEvent(event: LiveProgressEvent): string {
  const bits = [
    event.type,
    event.testTitle ?? event.testId,
    event.message,
  ].filter(Boolean);
  return bits.join(" · ");
}
