import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { getEngineUrl } from "@/lib/engine";

interface MatrixCase {
  id: string;
  title: string;
  suite: string;
  status: string;
  durationMs: number;
  costUsd: number;
}

interface MatrixCell {
  target: string;
  status: string;
  passed: number;
  total: number;
  costUsd: number;
  judgeCostUsd: number;
  durationMs: number;
  cases: MatrixCase[];
}

interface MatrixResult {
  status: string;
  targets: string[];
  cells: MatrixCell[];
}

async function loadMatrix(): Promise<MatrixResult | null> {
  try {
    const res = await fetch(`${getEngineUrl()}/api/matrix`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return null;
    return (await res.json()) as MatrixResult;
  } catch {
    return null;
  }
}

async function MatrixBody() {
  await connection();
  const matrix = await loadMatrix();
  if (!matrix) {
    return (
      <main className="p-8">
        <p className="font-mono text-sm text-slate-600">
          No matrix.json yet. Run <code>promptrun run --matrix</code>, then reopen this page.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-teal-700 underline">
          Back to the runner
        </Link>
      </main>
    );
  }

  const caseKeys = [
    ...new Map(
      matrix.cells.flatMap((cell) =>
        cell.cases.map((c) => [`${c.suite}::${c.title}`, c] as const),
      ),
    ).values(),
  ];

  return (
    <main className="p-6">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.22em] text-teal-700 uppercase">
            Target comparison
          </p>
          <h1 className="text-3xl font-semibold text-slate-900">Matrix</h1>
          <p className="mt-1 text-sm text-slate-600">
            Case by target. This compares configured targets. It is a local grid.
          </p>
        </div>
        <Link href="/" className="text-sm text-teal-700 underline">
          Runner
        </Link>
      </div>
      <p className="mb-3 font-mono text-xs text-slate-500">status: {matrix.status}</p>
      <div className="overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 font-mono text-xs text-slate-600">
            <tr>
              <th className="px-3 py-2">Case</th>
              {matrix.cells.map((cell) => (
                <th key={cell.target} className="px-3 py-2">
                  {cell.target}
                  <div className="font-normal text-slate-500">
                    {cell.passed}/{cell.total} · ${(cell.costUsd + cell.judgeCostUsd).toFixed(4)} · {cell.durationMs}ms
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {caseKeys.map((row) => (
              <tr key={`${row.suite}::${row.title}`} className="border-t border-slate-100">
                <td className="px-3 py-2">
                  <div className="font-medium text-slate-800">{row.title}</div>
                  <div className="font-mono text-[11px] text-slate-500">{row.suite}</div>
                </td>
                {matrix.cells.map((cell) => {
                  const hit = cell.cases.find(
                    (c) => c.suite === row.suite && c.title === row.title,
                  );
                  return (
                    <td key={cell.target} className="px-3 py-2 font-mono text-xs">
                      {hit ? (
                        <>
                          <div>{hit.status}</div>
                          <div className="text-slate-500">
                            {hit.durationMs}ms · ${hit.costUsd.toFixed(4)}
                          </div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export default function MatrixPage() {
  return (
    <Suspense fallback={<p className="p-8 font-mono text-sm">Loading matrix…</p>}>
      <MatrixBody />
    </Suspense>
  );
}
