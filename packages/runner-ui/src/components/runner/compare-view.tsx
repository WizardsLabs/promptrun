"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { formatMs, formatUsd } from "@/lib/format";
import type { RunResult, RunStatus, TestCaseResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./status-badge";

type RunSummary = {
  id: string;
  label?: string;
  status: RunStatus;
  startedAt: string;
  totals: RunResult["totals"];
};

function flatten(run: RunResult): Map<string, TestCaseResult> {
  const map = new Map<string, TestCaseResult>();
  for (const suite of run.suites) {
    for (const t of suite.tests) map.set(t.id, t);
  }
  return map;
}

export function CompareView({
  runs,
  runA,
  runB,
}: {
  runs: RunSummary[];
  runA: RunResult;
  runB: RunResult;
}) {
  const [leftId, setLeftId] = useState(runA.id);
  const [rightId, setRightId] = useState(runB.id);

  const left = leftId === runA.id ? runA : leftId === runB.id ? runB : runA;
  const right = rightId === runB.id ? runB : rightId === runA.id ? runA : runB;

  const rows = useMemo(() => {
    const a = flatten(left);
    const b = flatten(right);
    const ids = Array.from(new Set([...a.keys(), ...b.keys()])).sort();
    return ids.map((id) => ({
      id,
      a: a.get(id),
      b: b.get(id),
    }));
  }, [left, right]);

  const regressions = rows.filter(
    (r) =>
      r.a &&
      r.b &&
      r.a.status !== r.b.status &&
      (r.a.status === "failed" || r.a.status === "flaky"),
  ).length;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] tracking-wider text-teal-700 uppercase">
            Compare
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Diff two PromptRun results
          </h1>
          <p className="mt-1 max-w-xl text-sm text-slate-600">
            Side-by-side status and cost for each case. Useful after a prompt
            tweak or model bump.
          </p>
        </div>
        <Link
          href="/"
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "font-mono text-xs",
          )}
        >
          ← Back to runner
        </Link>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-end">
        <RunPicker
          label="Run A (current)"
          value={leftId}
          runs={runs}
          onChange={setLeftId}
        />
        <div className="hidden justify-center pb-2 md:flex">
          <ArrowLeftRight className="size-4 text-slate-400" aria-hidden />
        </div>
        <RunPicker
          label="Run B (baseline)"
          value={rightId}
          runs={runs}
          onChange={setRightId}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard title="Run A" run={left} />
        <SummaryCard title="Run B" run={right} />
        <div className="rounded-xl border border-slate-200 bg-white/70 p-4">
          <div className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
            Delta
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {regressions}
          </p>
          <p className="text-sm text-slate-600">
            cases worse than baseline
          </p>
          <p className="mt-3 font-mono text-xs text-slate-500">
            app Δ {formatUsd(left.totals.costUsd - right.totals.costUsd)} ·
            judge Δ{" "}
            {formatUsd(
              (left.totals.judgeCostUsd ?? 0) - (right.totals.judgeCostUsd ?? 0),
            )}{" "}
            · latency Δ {formatMs(left.totals.latencyMs - right.totals.latencyMs)}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white/80">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 font-mono text-[10px] tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="px-3 py-2 font-medium">Case</th>
              <th className="px-3 py-2 font-medium">A</th>
              <th className="px-3 py-2 font-medium">B</th>
              <th className="hidden px-3 py-2 font-medium sm:table-cell">
                Cost A / B
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, a, b }) => {
              const changed = a && b && a.status !== b.status;
              return (
                <tr
                  key={id}
                  className={cn(
                    "border-b border-slate-100 last:border-0",
                    changed && "bg-amber-50/40",
                  )}
                >
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-slate-900">
                      {a?.title ?? b?.title ?? id}
                    </div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {id}
                    </div>
                  </td>
                  <td className="px-3 py-2.5">
                    {a ? <StatusBadge status={a.status} /> : "—"}
                  </td>
                  <td className="px-3 py-2.5">
                    {b ? <StatusBadge status={b.status} /> : "—"}
                  </td>
                  <td className="hidden px-3 py-2.5 font-mono text-xs text-slate-600 sm:table-cell">
                    {a ? formatUsd(a.metrics.costUsd) : "—"} /{" "}
                    {b ? formatUsd(b.metrics.costUsd) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RunPicker({
  label,
  value,
  runs,
  onChange,
}: {
  label: string;
  value: string;
  runs: RunSummary[];
  onChange: (id: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[10px] tracking-wider text-slate-500 uppercase">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-teal-600/30"
      >
        {runs.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label ?? r.id} · {r.status}
          </option>
        ))}
      </select>
    </label>
  );
}

function SummaryCard({ title, run }: { title: string; run: RunResult }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
          {title}
        </div>
        <StatusBadge status={run.status} />
      </div>
      <p className="mt-2 truncate text-sm font-medium text-slate-900">
        {run.label ?? run.id}
      </p>
      <p className="mt-2 font-mono text-xs text-slate-600">
        {run.totals.passed}P / {run.totals.failed}F / {run.totals.flaky}X ·{" "}
        app {formatUsd(run.totals.costUsd)} · judge{" "}
        {formatUsd(run.totals.judgeCostUsd ?? 0)}
      </p>
    </div>
  );
}
