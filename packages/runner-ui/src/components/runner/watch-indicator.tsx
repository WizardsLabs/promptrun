"use client";

import { Eye, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

export function WatchIndicator({
  active,
  reloading = false,
  lastMessage,
}: {
  active: boolean;
  reloading?: boolean;
  lastMessage?: string | null;
}) {
  if (!active) {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500">
        <Eye className="size-3.5 opacity-50" aria-hidden />
        watch off
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-teal-600/30",
        "bg-teal-50/80 px-2 py-1 font-mono text-[11px] text-teal-800",
        !reloading && "animate-[pr-watch-pulse_2.4s_ease-in-out_infinite]",
        reloading && "border-amber-500/40 bg-amber-50 text-amber-900",
      )}
      title={
        lastMessage ??
        "Watch mode: engine reloads suites when *.llm.ts files change"
      }
    >
      {reloading ? (
        <RefreshCw className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <Eye className="size-3.5" aria-hidden />
      )}
      {reloading ? "reloading" : "watching"}
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          reloading
            ? "bg-amber-600"
            : "bg-teal-600 shadow-[0_0_0_3px_rgba(13,148,136,0.2)]",
        )}
      />
    </span>
  );
}
