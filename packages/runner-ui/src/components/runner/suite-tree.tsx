"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search, Tags } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { RunResult, RunStatus, TestCaseResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { StatusDot } from "./status-badge";

const STATUS_FILTERS: Array<RunStatus | "all"> = [
  "all",
  "passed",
  "failed",
  "flaky",
  "pending",
];

export function SuiteTree({
  run,
  selectedId,
  onSelect,
}: {
  run: RunResult;
  selectedId: string | null;
  onSelect: (test: TestCaseResult) => void;
}) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<RunStatus | "all">("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const suite of run.suites) {
      for (const t of suite.tests) t.tags.forEach((tag) => set.add(tag));
    }
    return Array.from(set).sort();
  }, [run]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return run.suites
      .map((suite) => ({
        ...suite,
        tests: suite.tests.filter((t) => {
          if (statusFilter !== "all" && t.status !== statusFilter) return false;
          if (tagFilter && !t.tags.includes(tagFilter)) return false;
          if (!q) return true;
          return (
            t.title.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q) ||
            t.tags.some((tag) => tag.toLowerCase().includes(q))
          );
        }),
      }))
      .filter((s) => s.tests.length > 0);
  }, [run, query, statusFilter, tagFilter]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 border-b border-slate-200/80 p-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search cases, ids, tags…"
            className="h-9 pl-8 font-mono text-xs"
            aria-label="Search test cases"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {STATUS_FILTERS.map((s) => (
            <Button
              key={s}
              type="button"
              size="sm"
              variant={statusFilter === s ? "default" : "outline"}
              className={cn(
                "h-7 px-2 font-mono text-[10px] uppercase",
                statusFilter === s && "bg-slate-800 text-white hover:bg-slate-700",
              )}
              onClick={() => setStatusFilter(s)}
            >
              {s}
            </Button>
          ))}
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <Tags className="size-3.5 text-slate-400" aria-hidden />
            <Button
              type="button"
              size="sm"
              variant={tagFilter === null ? "secondary" : "ghost"}
              className="h-6 px-1.5 font-mono text-[10px]"
              onClick={() => setTagFilter(null)}
            >
              all tags
            </Button>
            {allTags.map((tag) => (
              <Button
                key={tag}
                type="button"
                size="sm"
                variant={tagFilter === tag ? "secondary" : "ghost"}
                className="h-6 px-1.5 font-mono text-[10px]"
                onClick={() =>
                  setTagFilter((cur) => (cur === tag ? null : tag))
                }
              >
                {tag}
              </Button>
            ))}
          </div>
        )}
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="p-2 pb-6">
          {filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-slate-500">
              No cases match these filters.
            </p>
          ) : (
            filtered.map((suite) => {
              const isCollapsed = collapsed[suite.name] ?? false;
              return (
                <div key={suite.name} className="mb-1">
                  <button
                    type="button"
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-semibold tracking-wide text-slate-700 uppercase hover:bg-slate-100/80"
                    onClick={() =>
                      setCollapsed((c) => ({
                        ...c,
                        [suite.name]: !isCollapsed,
                      }))
                    }
                    aria-expanded={!isCollapsed}
                  >
                    {isCollapsed ? (
                      <ChevronRight className="size-3.5" />
                    ) : (
                      <ChevronDown className="size-3.5" />
                    )}
                    {suite.name}
                    <span className="ml-auto font-mono text-[10px] font-normal text-slate-400">
                      {suite.tests.length}
                    </span>
                  </button>
                  {!isCollapsed && (
                    <ul className="ml-2 space-y-0.5 border-l border-slate-200 pl-2">
                      {suite.tests.map((test) => {
                        const selected = selectedId === test.id;
                        return (
                          <li key={test.id}>
                            <button
                              type="button"
                              onClick={() => onSelect(test)}
                              className={cn(
                                "flex w-full items-start gap-2 rounded-md px-2 py-2 text-left transition-colors",
                                selected
                                  ? "bg-teal-50 text-slate-900 ring-1 ring-teal-600/20"
                                  : "hover:bg-slate-50 text-slate-700",
                              )}
                            >
                              <StatusDot status={test.status} />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm leading-snug">
                                  {test.title}
                                </span>
                                <span className="mt-0.5 block truncate font-mono text-[10px] text-slate-500">
                                  {test.id}
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
