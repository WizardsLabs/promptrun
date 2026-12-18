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
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-3 sm:grid-cols-4",
        className,
      )}
    >
      <Metric
        label="Tokens"
        value={formatTokens(tokens)}
        hint={`${formatTokens(metrics.inputTokens)} in / ${formatTokens(metrics.outputTokens)} out`}
      />
      <Metric label="Cost" value={formatUsd(metrics.costUsd)} />
      <Metric label="Latency" value={formatMs(metrics.latencyMs)} />
      <Metric
        label="Judge"
        value={
          metrics.judgeCostUsd != null
            ? formatUsd(metrics.judgeCostUsd)
            : "—"
        }
      />
    </dl>
  );
}

export function RunTotalsBar({ run }: { run: RunResult }) {
  const { totals } = run;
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
      <div>{formatUsd(totals.costUsd)}</div>
      <div>{formatMs(totals.latencyMs)}</div>
    </dl>
  );
}
