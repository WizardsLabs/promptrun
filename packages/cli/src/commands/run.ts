import { join } from "node:path";
import {
  loadConfig,
  runTests,
  printSummary,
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

  return result.status === "failed" || result.status === "error" ? 1 : 0;
}
