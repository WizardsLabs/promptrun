import { formatJson } from "@/lib/format";
import type { AssertionResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./status-badge";

export function AssertionDetail({
  assertion,
}: {
  assertion: AssertionResult;
}) {
  return (
    <article
      className={cn(
        "rounded-lg border px-3 py-3",
        assertion.passed
          ? "border-teal-600/20 bg-teal-50/40"
          : "border-rose-600/20 bg-rose-50/50",
      )}
    >
      <header className="flex flex-wrap items-center gap-2">
        <h4 className="font-mono text-sm font-medium text-slate-900">
          {assertion.name}
        </h4>
        <StatusBadge status={assertion.passed ? "passed" : "failed"} />
        {assertion.score != null && (
          <span className="font-mono text-xs text-slate-600">
            score {assertion.score.toFixed(2)}
          </span>
        )}
      </header>

      {assertion.criterion && (
        <p className="mt-2 text-sm text-slate-700">{assertion.criterion}</p>
      )}

      {assertion.explanation && (
        <p className="mt-2 border-l-2 border-slate-300 pl-3 text-sm leading-relaxed text-slate-600">
          {assertion.explanation}
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <CompareBlock label="Expected" value={assertion.expected} />
        <CompareBlock
          label="Actual"
          value={assertion.actual}
          tone={assertion.passed ? "ok" : "bad"}
        />
      </div>
    </article>
  );
}

function CompareBlock({
  label,
  value,
  tone,
}: {
  label: string;
  value: unknown;
  tone?: "ok" | "bad";
}) {
  return (
    <div>
      <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-slate-500">
        {label}
      </div>
      <pre
        className={cn(
          "max-h-48 overflow-auto rounded-md border bg-white/80 p-2 font-mono text-[11px] leading-relaxed text-slate-800",
          tone === "ok" && "border-teal-600/20",
          tone === "bad" && "border-rose-600/25",
          !tone && "border-slate-200",
        )}
      >
        {value === undefined ? "—" : formatJson(value)}
      </pre>
    </div>
  );
}
