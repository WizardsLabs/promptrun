import type { RunResult } from "@promptrun/core";
import { reportJUnit } from "./junit.js";
import { reportJson } from "./json.js";
import { reportMarkdown } from "./markdown.js";
import { reportHtml } from "./html.js";

export { reportJUnit, reportJson, reportMarkdown, reportHtml };
export {
  appCostUsd,
  judgeCostUsd,
  totalCostUsd,
  formatUsd,
  formatCostBreakdownLine,
  formatCaseCostBreakdown,
  summaryAppCostUsd,
  summaryJudgeCostUsd,
  summaryCombinedCostUsd,
} from "./cost.js";
export {
  formatPrComment,
  PR_COMMENT_MARKER,
  type FormatPrCommentOptions,
} from "./pr-comment.js";

export type ReporterName = "junit" | "json" | "markdown" | "html";

export async function writeReports(
  result: RunResult,
  outDir: string,
  names: ReporterName[] = ["json", "junit", "markdown", "html"],
): Promise<void> {
  for (const name of names) {
    switch (name) {
      case "junit":
        reportJUnit(result, outDir);
        break;
      case "json":
        reportJson(result, outDir);
        break;
      case "markdown":
        reportMarkdown(result, outDir);
        break;
      case "html":
        reportHtml(result, outDir);
        break;
    }
  }
}
