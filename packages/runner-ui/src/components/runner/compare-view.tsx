"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, ChevronDown, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import {
  diffCaseAssertions,
  type CaseAssertionDiff,
} from "@/lib/assertion-diff";
import { formatMs, formatUsd } from "@/lib/format";
import type { RunResult, RunStatus, TestCaseResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AssertionDiffPanel } from "./assertion-diff-panel";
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
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const left = leftId === runA.id ? runA : leftId === runB.id ? runB : runA;
  const right = rightId === runB.id ? runB : rightId === runA.id ? runA : runB;

  const rows = useMemo(() => {
    const a = flatten(left);
    const b = flatten(right);
    const ids = Array.from(new Set([...a.keys(), ...b.keys()])).sort();
    return ids.map((id) => {
      const caseA = a.get(id);
      const caseB = b.get(id);
      const assertionDiff = diffCaseAssertions(caseA, caseB);
      return {
        id,
        a: caseA,
        b: caseB,
        assertionDiff,
      };
    });
  }, [left, right]);

  const regressions = rows.filter(
    (r) =>
      r.a &&
      r.b &&
      r.a.status !== r.b.status &&
      (r.a.status === "failed" || r.a.status === "flaky"),
  ).length;

  const assertionRegressions = rows.reduce(
    (n, r) => n + (r.assertionDiff?.summary.regressed ?? 0),
    0,
  );
  const assertionFixed = rows.reduce(
    (n, r) => n + (r.assertionDiff?.summary.fixed ?? 0),
    0,
  );
  const failingAsserts = rows.reduce(
    (n, r) =>
      n +
      (r.assertionDiff?.summary.regressed ?? 0) +
      (r.assertionDiff?.summary.stillFailing ?? 0),
    0,
  );

  const defaultExpanded = useMemo(() => {
    const next: Record<string, boolean> = {};
    for (const row of rows) {
      const s = row.assertionDiff?.summary;
      if (s && (s.regressed > 0 || s.stillFailing > 0 || s.fixed > 0)) {
        next[row.id] = true;
      }
    }
    return next;
  }, [rows]);

  const isOpen = (id: string) => expanded[id] ?? defaultExpanded[id] ?? false;

  const toggle = (id: string) => {
    setExpanded((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? defaultExpanded[id] ?? false),
    }));
  };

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
            Side-by-side status, cost, and assertion failures for each case.
            Expand a row to see which expects regressed after a prompt or model
            change.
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard title="Run A" run={left} />
        <SummaryCard title="Run B" run={right} />
        <div className="rounded-xl border border-slate-200 bg-white/70 p-4">
          <div className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
            Case delta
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
            · latency Δ{" "}
            {formatMs(left.totals.latencyMs - right.totals.latencyMs)}
          </p>
        </div>
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4">
          <div className="font-mono text-[10px] tracking-wider text-rose-800/70 uppercase">
            Assertion delta
          </div>
          <p className="mt-2 text-2xl font-semibold text-rose-950 tabular-nums">
            {assertionRegressions}
          </p>
          <p className="text-sm text-rose-900/80">
            asserts regressed (pass→fail)
          </p>
          <p className="mt-3 font-mono text-xs text-rose-900/60">
            {failingAsserts} failing · {assertionFixed} fixed vs baseline
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white/80">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 font-mono text-[10px] tracking-wider text-slate-500 uppercase">
            <tr>
              <th className="w-8 px-2 py-2 font-medium" aria-label="Expand" />
              <th className="px-3 py-2 font-medium">Case</th>
              <th className="px-3 py-2 font-medium">A</th>
              <th className="px-3 py-2 font-medium">B</th>
              <th className="hidden px-3 py-2 font-medium md:table-cell">
                Assert Δ
              </th>
              <th className="hidden px-3 py-2 font-medium sm:table-cell">
                Cost A / B
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, a, b, assertionDiff }) => {
              const changed = a && b && a.status !== b.status;
              const open = isOpen(id);
              const hasAssertDelta =
                (assertionDiff?.summary.noteworthy ?? 0) > 0;
              return (
                <CaseRows
                  key={id}
                  id={id}
                  a={a}
                  b={b}
                  assertionDiff={assertionDiff}
                  changed={!!changed}
                  open={open}
                  hasAssertDelta={hasAssertDelta}
                  onToggle={() => toggle(id)}
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CaseRows({
  id,
  a,
  b,
  assertionDiff,
  changed,
  open,
  hasAssertDelta,
  onToggle,
}: {
  id: string;
  a?: TestCaseResult;
  b?: TestCaseResult;
  assertionDiff: CaseAssertionDiff | null;
  changed: boolean;
  open: boolean;
  hasAssertDelta: boolean;
  onToggle: () => void;
}) {
  const s = assertionDiff?.summary;
  const assertLabel = s
    ? [
        s.regressed > 0 ? `${s.regressed}↓` : null,
        s.fixed > 0 ? `${s.fixed}↑` : null,
        s.stillFailing > 0 ? `${s.stillFailing} fail` : null,
        s.scoreChanged > 0 ? `${s.scoreChanged} score` : null,
      ]
        .filter(Boolean)
        .join(" · ") || "—"
    : "—";

  const highlightAssert =
    (s?.regressed ?? 0) > 0 || (s?.stillFailing ?? 0) > 0;

  return (
    <>
      <tr
        className={cn(
          "border-b border-slate-100 last:border-0",
          changed && "bg-amber-50/40",
          highlightAssert && !changed && "bg-rose-50/25",
        )}
      >
        <td className="px-2 py-2.5 align-middle">
          <button
            type="button"
            onClick={onToggle}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-md text-slate-500 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600/30",
              !hasAssertDelta && "opacity-40",
            )}
            aria-expanded={open}
            aria-label={
              open ? "Collapse assertion diff" : "Expand assertion diff"
            }
            disabled={!assertionDiff}
          >
            {open ? (
              <ChevronDown className="size-4" aria-hidden />
            ) : (
              <ChevronRight className="size-4" aria-hidden />
            )}
          </button>
        </td>
        <td className="px-3 py-2.5">
          <div className="font-medium text-slate-900">
            {a?.title ?? b?.title ?? id}
          </div>
          <div className="font-mono text-[10px] text-slate-500">{id}</div>
        </td>
        <td className="px-3 py-2.5">
          {a ? <StatusBadge status={a.status} /> : "—"}
        </td>
        <td className="px-3 py-2.5">
          {b ? <StatusBadge status={b.status} /> : "—"}
        </td>
        <td
          className={cn(
            "hidden px-3 py-2.5 font-mono text-xs md:table-cell",
            highlightAssert ? "text-rose-800" : "text-slate-600",
          )}
        >
          {assertLabel}
        </td>
        <td className="hidden px-3 py-2.5 font-mono text-xs text-slate-600 sm:table-cell">
          {a ? formatUsd(a.metrics.costUsd) : "—"} /{" "}
          {b ? formatUsd(b.metrics.costUsd) : "—"}
        </td>
      </tr>
      {open && assertionDiff && (
        <tr className="border-b border-slate-100 bg-slate-50/40 last:border-0">
          <td colSpan={6} className="px-0 py-0">
            <div className="border-t border-dashed border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3">
                <p className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
                  Assertion diff · A vs B
                </p>
                {s && (
                  <p className="font-mono text-[10px] text-slate-500">
                    {s.regressed} regressed · {s.fixed} fixed ·{" "}
                    {s.stillFailing} still failing
                  </p>
                )}
              </div>
              <AssertionDiffPanel pairs={assertionDiff.pairs} />
            </div>
          </td>
        </tr>
      )}
    </>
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
        {run.totals.passed}P / {run.totals.failed}F / {run.totals.flaky}X · app{" "}
        {formatUsd(run.totals.costUsd)} · judge{" "}
        {formatUsd(run.totals.judgeCostUsd ?? 0)}
      </p>
    </div>
  );
}
