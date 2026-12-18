import { formatMs, formatTokens, formatUsd } from "@/lib/format";
import type { RunResult, TestCaseResult } from "@/lib/types";
import { cn } from "@/lib/utils";

function Metric({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="mt-0.5 truncate font-mono text-sm text-slate-900" title={hint}>
        {value}
      </dd>
    </div>
  );
}

export function CaseMetrics({
  metrics,
  className,
}: {
  metrics: TestCaseResult["metrics"];
  className?: string;
}) {
  const tokens = metrics.inputTokens + metrics.outputTokens;
  const judge = metrics.judgeCostUsd ?? 0;
  const combined = metrics.costUsd + judge;
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-3 sm:grid-cols-5",
        className,
      )}
    >
      <Metric
        label="Tokens"
        value={formatTokens(tokens)}
        hint={`${formatTokens(metrics.inputTokens)} in / ${formatTokens(metrics.outputTokens)} out`}
      />
      <Metric
        label="App cost"
        value={formatUsd(metrics.costUsd)}
        hint="Target / model under test (excludes judge)"
      />
      <Metric
        label="Judge cost"
        value={formatUsd(judge)}
        hint="Eval LLM spend (toSatisfy, grounded, …)"
      />
      <Metric
        label="Total $"
        value={formatUsd(combined)}
        hint="App + judge"
      />
      <Metric label="Latency" value={formatMs(metrics.latencyMs)} />
    </dl>
  );
}

export function RunTotalsBar({ run }: { run: RunResult }) {
  const { totals } = run;
  const judge = totals.judgeCostUsd ?? 0;
  const combined = totals.costUsd + judge;
  return (
    <dl className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-slate-600">
      <div className="flex items-center gap-1.5">
        <span className="text-teal-700">{totals.passed}</span>
        <span>passed</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-rose-700">{totals.failed}</span>
        <span>failed</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-amber-700">{totals.flaky}</span>
        <span>flaky</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-slate-500">{totals.pending}</span>
        <span>pending</span>
      </div>
      <div className="h-3 w-px bg-slate-300" aria-hidden />
      <div title="App (target) cost">app {formatUsd(totals.costUsd)}</div>
      <div title="Judge cost">judge {formatUsd(judge)}</div>
      <div title="App + judge" className="text-slate-800">
        Σ {formatUsd(combined)}
      </div>
      <div>{formatMs(totals.latencyMs)}</div>
    </dl>
  );
}
