import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PromptRunConfig } from "../types/config.js";
import type { RunResult, RunStatus } from "../types/run-result.js";
import type { TargetHandle } from "../types/target.js";
import { runTests, type RunOptions } from "./runner.js";

let active: TargetHandle | null = null;

export function setActiveMatrixTarget(target: TargetHandle | null): void {
  active = target;
}

export function getActiveMatrixTarget(): TargetHandle | null {
  return active;
}

/**
 * Target used by suites under `promptrun run --matrix`.
 * The returned handle forwards to the cell that is currently running.
 */
export function matrixTarget(): TargetHandle {
  const proxy: TargetHandle = {
    get name() {
      return requireActive().name;
    },
    get kind() {
      return requireActive().kind;
    },
    async ask(prompt, options) {
      return requireActive().ask(prompt, options);
    },
    startConversation(options) {
      return requireActive().startConversation(options);
    },
  };
  return proxy;
}

function requireActive(): TargetHandle {
  if (!active) {
    throw new Error(
      "matrixTarget() needs an active matrix cell. Run with `promptrun run --matrix` and define config.matrix.targets.",
    );
  }
  return active;
}

export interface MatrixCell {
  target: string;
  resultFile: string;
  status: RunStatus;
  passed: number;
  failed: number;
  total: number;
  costUsd: number;
  judgeCostUsd: number;
  durationMs: number;
  cases: Array<{
    id: string;
    title: string;
    suite: string;
    status: RunStatus;
    durationMs: number;
    costUsd: number;
  }>;
}

export interface MatrixResult {
  schemaVersion: "1.0.0";
  startedAt: string;
  finishedAt: string;
  status: RunStatus;
  targets: string[];
  cells: MatrixCell[];
}

export async function runMatrix(
  opts: RunOptions,
): Promise<MatrixResult> {
  const targets = opts.config.matrix?.targets ?? [];
  if (targets.length === 0) {
    throw new Error(
      "promptrun run --matrix needs config.matrix.targets with at least one named target",
    );
  }
  const cwd = opts.cwd ?? process.cwd();
  const resultsDir = join(cwd, opts.config.resultsDir ?? ".promptrun/results");
  mkdirSync(resultsDir, { recursive: true });
  const startedAt = new Date().toISOString();
  const cells: MatrixCell[] = [];

  try {
    for (const entry of targets) {
      setActiveMatrixTarget(entry.target);
      const result = await runTests({ ...opts, config: opts.config });
      const resultFile = `matrix-${slug(entry.name)}.json`;
      writeFileSync(join(resultsDir, resultFile), JSON.stringify(result, null, 2));
      cells.push(cellFromRun(entry.name, resultFile, result));
    }
  } finally {
    setActiveMatrixTarget(null);
  }

  const status: RunStatus = cells.some((c) => c.status === "failed" || c.failed > 0)
    ? "failed"
    : cells.some((c) => c.status === "flaky")
      ? "flaky"
      : "passed";
  const matrix: MatrixResult = {
    schemaVersion: "1.0.0",
    startedAt,
    finishedAt: new Date().toISOString(),
    status,
    targets: targets.map((t) => t.name),
    cells,
  };
  writeFileSync(join(resultsDir, "matrix.json"), JSON.stringify(matrix, null, 2));
  return matrix;
}

function cellFromRun(target: string, resultFile: string, result: RunResult): MatrixCell {
  const cases = result.suites.flatMap((suite) =>
    suite.tests.map((test) => ({
      id: test.id,
      title: test.title,
      suite: suite.title,
      status: test.status,
      durationMs: test.durationMs,
      costUsd: test.metrics.costUsd + test.metrics.judgeCostUsd,
    })),
  );
  return {
    target,
    resultFile,
    status: result.status,
    passed: result.summary.passed,
    failed: result.summary.failed,
    total: result.summary.total,
    costUsd: result.summary.totalCostUsd,
    judgeCostUsd: result.summary.totalJudgeCostUsd,
    durationMs: result.durationMs,
    cases,
  };
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "target";
}

export function printMatrixSummary(matrix: MatrixResult): void {
  console.log("");
  console.log("PromptRun matrix");
  console.log("────────────────");
  console.log(`  targets: ${matrix.targets.join(", ")}`);
  console.log(`  status: ${matrix.status}`);
  console.log("  grid: .promptrun/results/matrix.json");
  for (const cell of matrix.cells) {
    console.log(
      `  ${cell.target}: ${cell.passed}/${cell.total} passed · ${cell.status} · $${(cell.costUsd + cell.judgeCostUsd).toFixed(6)}`,
    );
  }
  console.log("");
}
