"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { GitCompareArrows, Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLiveRerun } from "@/hooks/use-live-rerun";
import { useSuiteWatch } from "@/hooks/use-suite-watch";
import { formatTime } from "@/lib/format";
import type { EngineHealth, RunResult, TestCaseResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CaseTimeline } from "./case-timeline";
import { LiveProgress } from "./live-progress";
import { RunTotalsBar } from "./metrics-panel";
import { RepetitionsView } from "./repetitions-view";
import { SuiteTree } from "./suite-tree";
import { StatusBadge } from "./status-badge";
import { WatchIndicator } from "./watch-indicator";

export function RunnerShell({
  run: initialRun,
  health,
  demo,
}: {
  run: RunResult;
  health: EngineHealth;
  demo: boolean;
}) {
  const {
    run,
    busy,
    error,
    events,
    sseConnected,
    rerunCase,
    clearEvents,
  } = useLiveRerun(initialRun, demo);

  const firstCase = useMemo(() => {
    for (const suite of run.suites) {
      if (suite.tests[0]) return suite.tests[0];
    }
    return null;
  }, [run]);

  const [selectedId, setSelectedId] = useState<string | null>(
    firstCase?.id ?? null,
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    if (!selectedId && firstCase) setSelectedId(firstCase.id);
  }, [firstCase, selectedId]);

  const selected: TestCaseResult | null = useMemo(() => {
    if (!selectedId) return firstCase;
    for (const suite of run.suites) {
      const hit = suite.tests.find((t) => t.id === selectedId);
      if (hit) return hit;
    }
    return firstCase;
  }, [run, selectedId, firstCase]);

  const watchActive = Boolean(
    health.watchMode ?? run.watchMode ?? health.watch?.enabled,
  );
  const { lastReload, reloadingFlash } = useSuiteWatch({
    enabled: watchActive,
    engineUrl: health.engineUrl,
    demo,
  });

  const rerunHint = demo
    ? "Rerun requires a live engine (promptrun open)"
    : busy
      ? "A rerun is already in progress"
      : "POST /api/run/:testId via the engine (SSE progress below)";

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <header className="relative z-10 border-b border-slate-200/80 bg-white/70 backdrop-blur-md">
        <div className="flex flex-wrap items-stretch gap-4 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="shrink-0 md:hidden"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label={sidebarOpen ? "Hide suite tree" : "Show suite tree"}
            >
              <Menu className="size-4" />
            </Button>

            <div className="min-w-0 animate-[pr-brand-in_520ms_ease-out]">
              <p className="font-mono text-[11px] tracking-[0.22em] text-teal-700 uppercase">
                Local LLM test runner
              </p>
              <h1 className="font-[family-name:var(--font-plex-sans)] text-3xl leading-none font-semibold tracking-tight text-slate-900 sm:text-4xl">
                Prompt<span className="text-teal-700">Run</span>
              </h1>
              <p className="mt-1.5 max-w-md text-sm text-slate-600">
                Inspect suites, step timelines, judge scores, and cost the way
                Cypress Open does for e2e — built for prompt tests.
              </p>
            </div>
          </div>

          <div className="flex flex-col items-stretch justify-center gap-2 sm:items-end">
            <div className="flex flex-wrap items-center justify-end gap-2">
              <WatchIndicator
                active={watchActive}
                reloading={reloadingFlash || Boolean(health.watch?.reloading)}
                lastMessage={lastReload?.message}
              />
              <StatusBadge status={busy ? "running" : run.status} />
              <Link
                href="/compare"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "h-8 gap-1.5 font-mono text-xs",
                )}
              >
                <GitCompareArrows className="size-3.5" />
                Compare
              </Link>
              <Link
                href="/matrix"
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "h-8 font-mono text-xs",
                )}
              >
                Matrix
              </Link>
            </div>
            <RunTotalsBar run={run} />
            <p className="font-mono text-[10px] text-slate-500">
              {run.label ?? run.id} · {formatTime(run.startedAt)}–
              {formatTime(run.finishedAt)}
              {lastReload
                ? ` · suites gen ${lastReload.generation}`
                : health.watch?.generation != null
                  ? ` · suites gen ${health.watch.generation}`
                  : ""}
            </p>
          </div>
        </div>

        <div
          className={cn(
            "flex items-center justify-between gap-3 border-t border-slate-200/70 px-4 py-1.5 sm:px-6",
            demo
              ? "bg-amber-50/80 text-amber-950"
              : reloadingFlash
                ? "bg-amber-50/80 text-amber-950"
                : "bg-teal-50/60 text-teal-900",
          )}
        >
          <p className="font-mono text-[11px]">
            {demo
              ? `Demo data · ${health.message}`
              : reloadingFlash && lastReload
                ? `Suites reloaded (gen ${lastReload.generation}` +
                  (lastReload.testCount != null
                    ? `, ${lastReload.testCount} tests`
                    : "") +
                  ") — re-run to refresh results"
                : `Live engine · ${health.message}`}
            {!demo && (
              <span className="ml-2 opacity-70">
                · SSE {sseConnected ? "on" : "off"}
              </span>
            )}
          </p>
          <p className="hidden font-mono text-[10px] opacity-70 sm:block">
            {health.engineUrl}
          </p>
        </div>
        {error && (
          <div className="border-t border-rose-200/80 bg-rose-50 px-4 py-1.5 font-mono text-[11px] text-rose-900 sm:px-6">
            Rerun failed: {error}
          </div>
        )}
      </header>

      <div className="relative z-10 flex min-h-0 flex-1">
        <aside
          className={cn(
            "absolute inset-y-0 left-0 z-20 w-[min(100%,320px)] border-r border-slate-200/80 bg-white/90 backdrop-blur-md transition-transform duration-200 md:static md:z-0 md:w-[300px] md:translate-x-0 md:bg-white/55",
            sidebarOpen ? "translate-x-0" : "-translate-x-full md:w-0 md:border-0",
          )}
        >
          <div
            className={cn(
              "flex h-full min-h-0 flex-col",
              !sidebarOpen && "md:hidden",
            )}
          >
            <div className="hidden items-center justify-between border-b border-slate-200/80 px-3 py-2 md:flex">
              <span className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
                Suites
              </span>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                onClick={() => setSidebarOpen(false)}
                aria-label="Collapse suite tree"
                title="Collapse"
              >
                <PanelLeftClose className="size-3.5" />
              </Button>
            </div>
            <SuiteTree
              run={run}
              selectedId={selected?.id ?? null}
              onSelect={(t) => {
                setSelectedId(t.id);
                if (typeof window !== "undefined" && window.innerWidth < 768) {
                  setSidebarOpen(false);
                }
              }}
            />
          </div>
        </aside>

        {!sidebarOpen && (
          <div className="hidden border-r border-slate-200/80 md:flex">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="m-1"
              onClick={() => setSidebarOpen(true)}
              aria-label="Expand suite tree"
            >
              <PanelLeftOpen className="size-4" />
            </Button>
          </div>
        )}

        {sidebarOpen && (
          <button
            type="button"
            className="absolute inset-0 z-10 bg-slate-900/20 md:hidden"
            aria-label="Close suite tree"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-white/40">
          {selected ? (
            <>
              <div className="min-h-0 flex-1">
                <CaseTimeline
                  test={selected}
                  onRerun={rerunCase}
                  rerunning={busy && selected.status === "running"}
                  rerunDisabled={demo || busy}
                  rerunHint={rerunHint}
                />
              </div>
              <RepetitionsView test={selected} />
              <LiveProgress
                events={events}
                connected={sseConnected}
                busy={busy}
                onClear={clearEvents}
                demo={demo}
              />
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
              Select a case from the suite tree to inspect its timeline.
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
