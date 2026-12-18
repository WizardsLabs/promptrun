"use client";

import { Eye } from "lucide-react";
import { cn } from "@/lib/utils";

export function WatchIndicator({ active }: { active: boolean }) {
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
        "animate-[pr-watch-pulse_2.4s_ease-in-out_infinite]",
      )}
      title="Watch mode: runner reloads when suite files change"
    >
      <Eye className="size-3.5" aria-hidden />
      watching
      <span
        aria-hidden
        className="size-1.5 rounded-full bg-teal-600 shadow-[0_0_0_3px_rgba(13,148,136,0.2)]"
      />
    </span>
  );
}
