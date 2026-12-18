import { Badge } from "@/components/ui/badge";
import type { RunStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STYLES: Record<RunStatus, string> = {
  passed:
    "border-teal-600/25 bg-teal-50 text-teal-800 dark:border-teal-400/30 dark:bg-teal-950/40 dark:text-teal-200",
  failed:
    "border-rose-600/25 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-950/40 dark:text-rose-200",
  flaky:
    "border-amber-600/30 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-950/40 dark:text-amber-100",
  pending:
    "border-slate-400/40 bg-slate-100 text-slate-700 dark:border-slate-500/40 dark:bg-slate-800 dark:text-slate-200",
  running:
    "border-sky-600/25 bg-sky-50 text-sky-800 dark:border-sky-400/30 dark:bg-sky-950/40 dark:text-sky-200",
};

export function StatusBadge({
  status,
  className,
}: {
  status: RunStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-mono text-[10px] uppercase tracking-wide",
        STYLES[status],
        className,
      )}
    >
      {status}
    </Badge>
  );
}

export function StatusDot({ status }: { status: RunStatus }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        status === "passed" && "bg-teal-600",
        status === "failed" && "bg-rose-600",
        status === "flaky" && "bg-amber-500",
        status === "pending" && "bg-slate-400",
        status === "running" && "animate-pulse bg-sky-500",
      )}
    />
  );
}
