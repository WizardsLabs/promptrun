"use client";

import { formatJson } from "@/lib/format";
import type { AssertionDiffKind, AssertionPair } from "@/lib/assertion-diff";
import { isNoteworthyAssertion } from "@/lib/assertion-diff";
import type { AssertionResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./status-badge";

const KIND_LABEL: Record<AssertionDiffKind, string> = {
  regressed: "regressed",
  fixed: "fixed",
  "still-failing": "still failing",
  "still-passing": "unchanged",
  "score-changed": "score Δ",
  added: "new in A",
  removed: "only in B",
};

const KIND_STYLE: Record<AssertionDiffKind, string> = {
  regressed:
    "border-rose-600/30 bg-rose-50/70 text-rose-900",
  fixed: "border-teal-600/30 bg-teal-50/70 text-teal-900",
  "still-failing":
    "border-rose-600/20 bg-rose-50/40 text-rose-800",
  "still-passing":
    "border-slate-200 bg-slate-50/60 text-slate-600",
  "score-changed":
    "border-amber-600/25 bg-amber-50/60 text-amber-950",
  added: "border-sky-600/25 bg-sky-50/60 text-sky-900",
  removed: "border-slate-300 bg-slate-100/80 text-slate-700",
};

export function AssertionDiffPanel({
  pairs,
  showPassing = false,
}: {
  pairs: AssertionPair[];
  showPassing?: boolean;
}) {
  const visible = showPassing
    ? pairs
    : pairs.filter((p) => isNoteworthyAssertion(p.kind));

  if (visible.length === 0) {
    return (
      <p className="px-3 py-2 font-mono text-[11px] text-slate-500">
        No assertion deltas between these runs.
      </p>
    );
  }

  return (
    <div className="space-y-2 px-3 py-2">
      {visible.map((pair) => (
        <AssertionDiffRow key={pair.name} pair={pair} />
      ))}
    </div>
  );
}

function AssertionDiffRow({ pair }: { pair: AssertionPair }) {
  const highlightFail =
    pair.kind === "regressed" || pair.kind === "still-failing";

  return (
    <article
      className={cn(
        "rounded-lg border",
        highlightFail
          ? "border-rose-600/35 bg-rose-50/40 ring-1 ring-rose-600/10"
          : "border-slate-200 bg-white/80",
      )}
    >
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-2">
        <h4 className="font-mono text-xs font-medium text-slate-900">
          {pair.name}
        </h4>
        <span
          className={cn(
            "rounded-md border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide",
            KIND_STYLE[pair.kind],
          )}
        >
          {KIND_LABEL[pair.kind]}
        </span>
      </header>

      <div className="grid gap-0 sm:grid-cols-2">
        <SideColumn
          label="A (current)"
          assertion={pair.a}
          emphasizeFail={pair.a?.passed === false}
        />
        <SideColumn
          label="B (baseline)"
          assertion={pair.b}
          emphasizeFail={pair.b?.passed === false}
          borderLeft
        />
      </div>
    </article>
  );
}

function SideColumn({
  label,
  assertion,
  emphasizeFail,
  borderLeft,
}: {
  label: string;
  assertion?: AssertionResult;
  emphasizeFail?: boolean;
  borderLeft?: boolean;
}) {
  if (!assertion) {
    return (
      <div
        className={cn(
          "px-3 py-3",
          borderLeft && "border-t border-slate-100 sm:border-t-0 sm:border-l",
        )}
      >
        <div className="mb-1 font-mono text-[10px] tracking-wider text-slate-500 uppercase">
          {label}
        </div>
        <p className="font-mono text-xs text-slate-400">— not present</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "px-3 py-3",
        borderLeft && "border-t border-slate-100 sm:border-t-0 sm:border-l",
        emphasizeFail && "bg-rose-50/50",
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">
          {label}
        </span>
        <StatusBadge status={assertion.passed ? "passed" : "failed"} />
        {assertion.score != null && (
          <span className="font-mono text-[10px] text-slate-600">
            score {assertion.score.toFixed(2)}
          </span>
        )}
      </div>

      {assertion.criterion && (
        <p className="mb-2 text-xs text-slate-700">{assertion.criterion}</p>
      )}

      {assertion.explanation && (
        <p
          className={cn(
            "mb-2 border-l-2 pl-2 text-xs leading-relaxed text-slate-600",
            assertion.passed ? "border-teal-500/40" : "border-rose-500/50",
          )}
        >
          {assertion.explanation}
        </p>
      )}

      <div className="grid gap-2">
        <MiniBlock label="Expected" value={assertion.expected} />
        <MiniBlock
          label="Actual"
          value={assertion.actual}
          tone={assertion.passed ? "ok" : "bad"}
        />
      </div>
    </div>
  );
}

function MiniBlock({
  label,
  value,
  tone,
}: {
  label: string;
  value: unknown;
  tone?: "ok" | "bad";
}) {
  if (value === undefined) return null;
  return (
    <div>
      <div className="mb-0.5 font-mono text-[9px] tracking-wider text-slate-500 uppercase">
        {label}
      </div>
      <pre
        className={cn(
          "max-h-28 overflow-auto rounded-md border p-1.5 font-mono text-[10px] leading-relaxed text-slate-800",
          tone === "ok" && "border-teal-600/20 bg-teal-50/30",
          tone === "bad" && "border-rose-600/25 bg-rose-50/40",
          !tone && "border-slate-200 bg-white/80",
        )}
      >
        {formatJson(value)}
      </pre>
    </div>
  );
}
