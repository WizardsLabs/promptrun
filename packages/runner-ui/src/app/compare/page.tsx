import { Suspense } from "react";
import { connection } from "next/server";
import { CompareView } from "@/components/runner/compare-view";
import { fetchRun, listRuns } from "@/lib/engine";
import { DEMO_RUN_A, DEMO_RUN_B } from "@/lib/mock-data";

async function ComparePageBody() {
  await connection();
  const { runs, demo } = await listRuns();
  const aId = runs[0]?.id ?? DEMO_RUN_A.id;
  const bId = runs[1]?.id ?? runs[0]?.id ?? DEMO_RUN_B.id;
  const [{ run: runA }, { run: runB }] = await Promise.all([
    fetchRun(aId),
    fetchRun(bId),
  ]);

  return (
    <>
      {demo && (
        <div className="border-b border-amber-200/80 bg-amber-50/90 px-4 py-2 text-center font-mono text-[11px] text-amber-950 sm:px-6">
          Demo comparison — engine unreachable or NEXT_PUBLIC_DEMO=1
        </div>
      )}
      <CompareView runs={runs} runA={runA} runB={runB} />
    </>
  );
}

export default function ComparePage() {
  return (
    <div className="min-h-dvh pb-16">
      <Suspense
        fallback={
          <p className="p-8 text-center font-mono text-sm text-slate-500">
            Loading runs to compare…
          </p>
        }
      >
        <ComparePageBody />
      </Suspense>
    </div>
  );
}
