"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  parseSuitesReloadEvent,
  resolveEventsUrl,
  type SuiteReloadInfo,
} from "@/lib/suite-watch";

export function useSuiteWatch(opts: {
  enabled: boolean;
  engineUrl: string;
  demo: boolean;
}): {
  lastReload: SuiteReloadInfo | null;
  reloadingFlash: boolean;
} {
  const router = useRouter();
  const [lastReload, setLastReload] = useState<SuiteReloadInfo | null>(null);
  const [reloadingFlash, setReloadingFlash] = useState(false);

  useEffect(() => {
    if (!opts.enabled || opts.demo) return;

    const url = resolveEventsUrl(opts.engineUrl, true);
    const es = new EventSource(url);
    let flashTimer: ReturnType<typeof setTimeout> | null = null;

    es.onmessage = (msg) => {
      try {
        const parsed: unknown = JSON.parse(msg.data as string);
        const info = parseSuitesReloadEvent(parsed);
        if (!info) return;
        setLastReload(info);
        setReloadingFlash(true);
        if (flashTimer) clearTimeout(flashTimer);
        flashTimer = setTimeout(() => setReloadingFlash(false), 2400);
        // Refresh RSC payload (latest run + health.watch generation)
        router.refresh();
      } catch {
        /* ignore malformed SSE */
      }
    };

    return () => {
      es.close();
      if (flashTimer) clearTimeout(flashTimer);
    };
  }, [opts.enabled, opts.demo, opts.engineUrl, router]);

  return { lastReload, reloadingFlash };
}
