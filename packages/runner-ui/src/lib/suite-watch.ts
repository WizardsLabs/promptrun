import type { EngineSseEvent } from "./types";

export interface SuiteReloadInfo {
  generation: number;
  suiteCount?: number;
  testCount?: number;
  reloadedAt?: string;
  ok: boolean;
  message?: string;
  error?: string;
}

/** Parse one SSE `data:` JSON payload into a suite-reload summary when applicable. */
export function parseSuitesReloadEvent(
  raw: unknown,
): SuiteReloadInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const ev = raw as EngineSseEvent;
  if (ev.type !== "suites:reload") return null;
  const generation = ev.data?.generation;
  if (typeof generation !== "number") return null;
  return {
    generation,
    suiteCount: ev.data?.suiteCount,
    testCount: ev.data?.testCount,
    reloadedAt: ev.data?.reloadedAt,
    ok: ev.data?.ok !== false,
    message: ev.message,
    error: ev.data?.error,
  };
}

/**
 * Build the EventSource URL for engine SSE.
 * Prefer same-origin UI proxy (`/api/events`) when `preferProxy` is true (browser default).
 */
export function resolveEventsUrl(engineUrl: string, preferProxy = true): string {
  if (preferProxy) {
    return "/api/events";
  }
  return `${engineUrl.replace(/\/$/, "")}/api/events`;
}
