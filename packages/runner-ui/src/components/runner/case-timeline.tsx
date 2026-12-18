"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Braces,
  CheckCircle2,
  Download,
  Gauge,
  MessageSquare,
  PhoneCall,
  Radio,
  RotateCw,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { downloadLlmStub } from "@/lib/export-llm-stub";
import { formatJson, formatMs } from "@/lib/format";
import type { TimelineStep, TestCaseResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AssertionDetail } from "./assertion-detail";
import { CaseMetrics } from "./metrics-panel";
import { StatusBadge } from "./status-badge";

const ICONS = {
  input: MessageSquare,
  call: PhoneCall,
  response: Braces,
  tool: Wrench,
  stream: Radio,
  assertion: CheckCircle2,
  metric: Gauge,
} as const;

export function CaseTimeline({
  test,
  onRerun,
  rerunning = false,
  rerunDisabled = false,
  rerunHint,
}: {
  test: TestCaseResult;
  onRerun?: (testId: string) => void;
  rerunning?: boolean;
  rerunDisabled?: boolean;
  rerunHint?: string;
}) {
  const steps = test.steps;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
  }, [test.id]);

  useEffect(() => {
    if (test.status === "running" && steps.length > 0) {
      setIndex(steps.length - 1);
    }
  }, [test.status, steps.length]);

  const step = steps[index] ?? null;
  const assertionForStep = useMemo(() => {
    if (!step || step.type !== "assertion") return null;
    const name =
      typeof step.data === "object" &&
      step.data &&
      "name" in step.data &&
      typeof (step.data as { name: unknown }).name === "string"
        ? (step.data as { name: string }).name
        : step.title;
    return (
      test.assertions.find((a) => a.name === name) ??
      test.assertions.find((a) => step.title.includes(a.name)) ??
      null
    );
  }, [step, test.assertions]);

  if (steps.length === 0) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-slate-900">
                {test.title}
              </h2>
              <StatusBadge status={test.status} />
            </div>
            <p className="mt-0.5 font-mono text-[11px] text-slate-500">
              {test.suite} · {test.id}
            </p>
          </div>
          {onRerun && (
            <Button
              type="button"
              size="sm"
              variant="default"
              className="h-8 gap-1.5 font-mono text-xs"
              disabled={rerunDisabled || rerunning}
              title={rerunHint}
              onClick={() => onRerun(test.id)}
            >
              <RotateCw
                className={cn("size-3.5", rerunning && "animate-spin")}
              />
              {rerunning ? "Running…" : "Rerun"}
            </Button>
          )}
        </div>
        <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
          This case has no timeline steps yet.
          {onRerun && !rerunDisabled
            ? " Use Rerun to execute it against the live engine."
            : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3 py-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold text-slate-900">
              {test.title}
            </h2>
            <StatusBadge status={test.status} />
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
            {test.suite} · {test.id}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="default"
            className="h-8 gap-1.5 font-mono text-xs"
            disabled={rerunDisabled || rerunning || !onRerun}
            title={rerunHint}
            onClick={() => onRerun?.(test.id)}
          >
            <RotateCw className={cn("size-3.5", rerunning && "animate-spin")} />
            {rerunning ? "Running…" : "Rerun"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1 font-mono text-xs"
            title="Download a stub .llm.ts from this timeline"
            onClick={() => downloadLlmStub(test)}
          >
            <Download className="size-3.5" />
            Save as test
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1 font-mono text-xs"
            disabled={index <= 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            <ArrowLeft className="size-3.5" />
            Back
          </Button>
          <span className="px-2 font-mono text-xs text-slate-500 tabular-nums">
            {index + 1}/{steps.length}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1 font-mono text-xs"
            disabled={index >= steps.length - 1}
            onClick={() => setIndex((i) => Math.min(steps.length - 1, i + 1))}
          >
            Forward
            <ArrowRight className="size-3.5" />
          </Button>
        </div>
      </div>

      <div className="border-b border-slate-200/80 px-3 py-2">
        <CaseMetrics metrics={test.metrics} />
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
        <ScrollArea className="max-h-40 border-b border-slate-200/80 lg:max-h-none lg:border-r lg:border-b-0">
          <ol className="space-y-0.5 p-2">
            {steps.map((s, i) => (
              <li key={s.id}>
                <StepRailItem
                  step={s}
                  active={i === index}
                  index={i}
                  onClick={() => setIndex(i)}
                  t0={steps[0]?.timestamp ?? s.timestamp}
                />
              </li>
            ))}
          </ol>
        </ScrollArea>

        <ScrollArea className="min-h-0">
          <div className="animate-[pr-fade-up_280ms_ease-out] space-y-4 p-4">
            {step && (
              <>
                <header className="flex flex-wrap items-center gap-2">
                  <StepTypePill type={step.type} />
                  <h3 className="text-sm font-medium text-slate-900">
                    {step.title}
                  </h3>
                  {step.status && <StatusBadge status={step.status} />}
                </header>

                {assertionForStep ? (
                  <AssertionDetail assertion={assertionForStep} />
                ) : (
                  <pre className="overflow-auto rounded-lg border border-slate-200 bg-white/70 p-3 font-mono text-[11px] leading-relaxed text-slate-800">
                    {formatJson(step.data)}
                  </pre>
                )}

                {test.assertions.length > 0 && step.type !== "assertion" && (
                  <section>
                    <h4 className="mb-2 font-mono text-[10px] uppercase tracking-wider text-slate-500">
                      All assertions
                    </h4>
                    <div className="space-y-2">
                      {test.assertions.map((a) => (
                        <AssertionDetail key={a.name} assertion={a} />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}

function StepRailItem({
  step,
  active,
  index,
  onClick,
  t0,
}: {
  step: TimelineStep;
  active: boolean;
  index: number;
  onClick: () => void;
  t0: number;
}) {
  const Icon = ICONS[step.type];
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-start gap-2 rounded-md px-2 py-2 text-left transition-colors",
        active
          ? "bg-slate-800 text-white"
          : "text-slate-700 hover:bg-slate-100",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-3.5 shrink-0",
          active ? "text-teal-300" : "text-slate-400",
        )}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-medium">{step.title}</span>
        <span
          className={cn(
            "mt-0.5 block font-mono text-[10px]",
            active ? "text-slate-300" : "text-slate-500",
          )}
        >
          #{index + 1} · +{formatMs(step.timestamp - t0)}
        </span>
      </span>
    </button>
  );
}

function StepTypePill({ type }: { type: TimelineStep["type"] }) {
  return (
    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-slate-600">
      {type}
    </span>
  );
}
