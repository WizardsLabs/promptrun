"use client";

import { Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatLiveEvent, type LiveProgressEvent } from "@/lib/live-events";
import { cn } from "@/lib/utils";

export function LiveProgress({
  events,
  connected,
  busy,
  onClear,
  demo,
}: {
  events: LiveProgressEvent[];
  connected: boolean;
  busy: boolean;
  onClear: () => void;
  demo: boolean;
}) {
  if (demo) return null;

  return (
    <div className="border-t border-slate-200/80 bg-white/70">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <Radio
            className={cn(
              "size-3.5 shrink-0",
              busy
                ? "animate-pulse text-sky-600"
                : connected
                  ? "text-teal-600"
                  : "text-slate-400",
            )}
            aria-hidden
          />
          <p className="truncate font-mono text-[11px] text-slate-600">
            {busy
              ? "Live rerun in progress…"
              : connected
                ? "SSE connected · waiting for events"
                : "SSE disconnected"}
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 font-mono text-[10px]"
          onClick={onClear}
          disabled={events.length === 0}
        >
          Clear
        </Button>
      </div>
      {events.length > 0 && (
        <ScrollArea className="h-24 border-t border-slate-200/60">
          <ol className="space-y-0.5 px-3 py-2 font-mono text-[10px] leading-relaxed text-slate-700">
            {events
              .slice()
              .reverse()
              .map((event, i) => (
                <li key={`${event.ts}-${i}-${event.type}`}>
                  <span className="text-slate-400">
                    {new Date(event.ts).toLocaleTimeString()}
                  </span>{" "}
                  {formatLiveEvent(event)}
                </li>
              ))}
          </ol>
        </ScrollArea>
      )}
    </div>
  );
}
