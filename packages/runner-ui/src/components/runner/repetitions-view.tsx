"use client";

import type { TestCaseResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CaseMetrics } from "./metrics-panel";
import { StatusBadge } from "./status-badge";

export function RepetitionsView({ test }: { test: TestCaseResult }) {
  const reps = test.repetitions;
  if (!reps || reps.length < 2) return null;

  return (
    <section className="border-t border-slate-200/80 bg-slate-50/50 px-3 py-3">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-mono text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
          Repetitions side-by-side
        </h3>
        <span className="font-mono text-[10px] text-slate-500">
          repeat={reps.length}
        </span>
      </header>
      <div
        className={cn(
          "grid gap-3",
          reps.length === 2 ? "md:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3",
        )}
      >
        {reps.map((rep, i) => (
          <article
            key={rep.id}
            className="rounded-lg border border-slate-200 bg-white/80 p-3 shadow-[0_1px_0_rgba(15,23,42,0.04)]"
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-slate-500">#{i + 1}</span>
              <StatusBadge status={rep.status} />
            </div>
            <p className="mb-3 text-sm text-slate-800">{rep.title}</p>
            <CaseMetrics metrics={rep.metrics} className="gap-2" />
            {rep.assertions[0] && (
              <p className="mt-3 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-600">
                {rep.assertions[0].explanation ??
                  `${rep.assertions[0].name}: ${
                    rep.assertions[0].passed ? "passed" : "failed"
                  }`}
              </p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
