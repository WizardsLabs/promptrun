import { join } from "node:path";
import {
  loadConfig,
  runTests,
  printSummary,
  compareToBaselineFile,
  printBaselineCompare,
} from "@promptrun/core";
import { writeReports, type ReporterName } from "@promptrun/reporters";
import { uploadRunToCloud } from "../cloud-upload.js";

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
}

export async function runCommand(opts: RunCliOptions = {}): Promise<number> {
  const cwd = opts.cwd ?? process.cwd();
  const config = await loadConfig(cwd);
  const result = await runTests({
    cwd,
    config,
    tags: opts.tag,
    repeat: opts.repeat,
    record: opts.saveRecordings ?? false,
  });

  const outDir = join(cwd, config.resultsDir ?? ".promptrun/results");
  const reporters = (opts.reporters ??
    config.reporters ?? ["json", "junit", "markdown", "html"]) as ReporterName[];
  await writeReports(result, outDir, reporters);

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
    Boolean(process.env.PROMPTRUN_CLOUD_TOKEN);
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
