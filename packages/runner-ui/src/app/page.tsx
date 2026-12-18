import { Suspense } from "react";
import { connection } from "next/server";
import { RunnerShell } from "@/components/runner/runner-shell";
import { fetchLatestRun } from "@/lib/engine";

async function RunnerPage() {
  await connection();
  const { run, demo, health } = await fetchLatestRun();
  return <RunnerShell run={run} health={health} demo={demo} />;
}

function RunnerFallback() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <p className="animate-pulse font-mono text-sm text-slate-500">
        Loading latest PromptRun result…
      </p>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden">
      <Suspense fallback={<RunnerFallback />}>
        <RunnerPage />
      </Suspense>
    </div>
  );
}
