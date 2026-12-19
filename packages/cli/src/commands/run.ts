import { join, isAbsolute } from "node:path";
import {
  loadConfig,
  runTests,
  runMatrix,
  printMatrixSummary,
  printSummary,
  compareToBaselineFile,
  printBaselineCompare,
  exportTraceFile,
  type TraceFormat,
} from "@promptrun/core";
import { writeReports, type ReporterName } from "@promptrun/reporters";
import { uploadRunToCloud } from "../cloud-upload.js";
import { envValue, loadDotEnv } from "../dotenv.js";

export interface RunCliOptions {
  cwd?: string;
  tag?: string[];
  repeat?: number;
  /** Upload run to PromptRun Cloud */
  record?: boolean;
  /** Save provider/tool responses for local replay */
  saveRecordings?: boolean;
  reporters?: string[];
  /** Path to a previous RunResult JSON for regression gating */
  baseline?: string;
  /** Override config baseline.maxPassRateDrop (0–1) */
  maxPassRateDrop?: number;
  /** Override config baseline.maxCostIncrease (relative, e.g. 0.1 = +10%) */
  maxCostIncrease?: number;
  /**
   * Opt-in local trace export path. Never enables silent egress or a global
   * TracerProvider — writes a JSON file only when set (or via config.trace.file).
   */
  traceFile?: string;
  /** `promptrun` | `otlp-json` */
  traceFormat?: string;
  /** Run the suite once per config.matrix target */
  matrix?: boolean;
  /** Override config.concurrency */
  concurrency?: number;
  /** Enable the request cache */
  cache?: boolean;
}

function resolveTraceFormat(
  raw: string | undefined,
): TraceFormat | undefined {
  if (!raw) return undefined;
  if (raw === "promptrun" || raw === "otlp-json") return raw;
  throw new Error(
    `Invalid --trace-format "${raw}" (expected promptrun | otlp-json)`,
  );
}

export async function runCommand(opts: RunCliOptions = {}): Promise<number> {
  const cwd = opts.cwd ?? process.cwd();
  loadDotEnv(cwd);
  const config = await loadConfig(cwd);
  if (opts.matrix) {
    const matrix = await runMatrix({
      cwd,
      config,
      tags: opts.tag,
      repeat: opts.repeat,
      record: opts.saveRecordings ?? false,
      concurrency: opts.concurrency,
      cache: opts.cache,
    });
    printMatrixSummary(matrix);
    return matrix.status === "failed" ? 1 : 0;
  }
  const result = await runTests({
    cwd,
    config,
    tags: opts.tag,
    repeat: opts.repeat,
    record: opts.saveRecordings ?? false,
    concurrency: opts.concurrency,
    cache: opts.cache,
  });

  const outDir = join(cwd, config.resultsDir ?? ".promptrun/results");
  const reporters = (opts.reporters ??
    config.reporters ?? ["json", "junit", "markdown", "html"]) as ReporterName[];
  await writeReports(result, outDir, reporters);

  // Opt-in only: CLI --trace-file wins over config.trace.file; neither → skip.
  const tracePath = opts.traceFile ?? config.trace?.file;
  if (tracePath) {
    const abs = isAbsolute(tracePath) ? tracePath : join(cwd, tracePath);
    const format =
      resolveTraceFormat(opts.traceFormat) ??
      config.trace?.format ??
      "promptrun";
    await exportTraceFile(result, {
      file: abs,
      format,
      maskPii: config.trace?.maskPii,
    });
    console.log(`Trace: wrote ${abs} (format=${format}, local file only)`);
  }

  printSummary(result);

  // Explicit --tag with zero matches is a filter typo, not a green suite.
  if (opts.tag?.length && result.summary.total === 0) {
    return 1;
  }

  let baselineFailed = false;
  if (opts.baseline) {
    try {
      const comparison = compareToBaselineFile(result, {
        baselinePath: opts.baseline,
        cwd,
        maxPassRateDrop:
          opts.maxPassRateDrop ?? config.baseline?.maxPassRateDrop,
        maxCostIncrease:
          opts.maxCostIncrease ?? config.baseline?.maxCostIncrease,
      });
      printBaselineCompare(comparison, opts.baseline);
      if (!comparison.ok) baselineFailed = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Baseline gate error: ${msg}`);
      baselineFailed = true;
    }
  }

  const shouldUpload =
    opts.record === true ||
    config.cloud?.enabled === true ||
    Boolean(envValue("PROMPTRUN_CLOUD_TOKEN", "NOMBRE_CLOUD_TOKEN"));
  if (shouldUpload) {
    const upload = await uploadRunToCloud({
      result,
      config,
      force: opts.record === true,
    });
    if (upload.ok) {
      console.log(`Cloud: recorded run ${upload.id ?? "(ok)"}`);
    } else {
      console.warn(`Cloud upload skipped/failed: ${upload.error}`);
    }
  }

  if (baselineFailed) return 1;
  return result.status === "failed" || result.status === "error" ? 1 : 0;
}
