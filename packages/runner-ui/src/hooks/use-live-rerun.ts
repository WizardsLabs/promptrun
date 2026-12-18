"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  markTestRunning,
  mergeSingleCaseRun,
} from "@/lib/adapt-engine-run";
import {
  formatLiveEvent,
  parseSseData,
  type LiveProgressEvent,
} from "@/lib/live-events";
import type { RunResult } from "@/lib/types";

const MAX_EVENTS = 80;

export function useLiveRerun(initialRun: RunResult, demo: boolean) {
  const [run, setRun] = useState(initialRun);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<LiveProgressEvent[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const sourceRef = useRef<EventSource | null>(null);
  const selectedRef = useRef<string | null>(null);

  useEffect(() => {
    setRun(initialRun);
  }, [initialRun]);

  useEffect(() => {
    if (demo) return;

    const es = new EventSource("/api/events");
    sourceRef.current = es;

    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.onmessage = (msg) => {
      const event = parseSseData(msg.data);
      if (!event) return;
      setEvents((prev) => {
        const next = [...prev, event];
        return next.length > MAX_EVENTS ? next.slice(-MAX_EVENTS) : next;
      });
    };

    return () => {
      es.close();
      sourceRef.current = null;
      setSseConnected(false);
    };
  }, [demo]);

  const rerunCase = useCallback(
    async (testId: string) => {
      if (demo) {
        setError("Rerun needs a live engine (promptrun open). Demo mode is read-only.");
        return;
      }
      if (busy) return;

      setBusy(true);
      setError(null);
      selectedRef.current = testId;
      setEvents((prev) => [
        ...prev,
        {
          ts: Date.now(),
          type: "log",
          message: `rerun requested · ${testId}`,
          testId,
          receivedAt: Date.now(),
        },
      ]);

      let snapshot: RunResult | null = null;
      setRun((prev) => {
        snapshot = prev;
        return markTestRunning(prev, testId);
      });

      try {
        const res = await fetch(`/api/run/${encodeURIComponent(testId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: "{}",
        });
        const body = (await res.json()) as {
          run?: RunResult;
          error?: string;
        };
        if (!res.ok || !body.run) {
          throw new Error(body.error ?? `Rerun failed (${res.status})`);
        }
        setRun((prev) => mergeSingleCaseRun(prev, body.run!, testId));
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        if (snapshot) setRun(snapshot);
      } finally {
        setBusy(false);
        selectedRef.current = null;
      }
    },
    [busy, demo],
  );

  const clearEvents = useCallback(() => setEvents([]), []);

  return {
    run,
    busy,
    error,
    events,
    sseConnected,
    rerunCase,
    clearEvents,
    eventLines: events.map(formatLiveEvent),
  };
}
