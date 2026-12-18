import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { RunResult } from "@promptrun/core";
import {
  formatCostBreakdownLine,
  formatUsd,
  summaryAppCostUsd,
  summaryCombinedCostUsd,
  summaryJudgeCostUsd,
} from "./cost.js";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function reportHtml(result: RunResult, outDir: string): void {
  mkdirSync(outDir, { recursive: true });
  const app = summaryAppCostUsd(result);
  const judge = summaryJudgeCostUsd(result);
  const total = summaryCombinedCostUsd(result);

  const rows = result.suites
    .flatMap((suite) =>
      suite.tests.map((t) => {
        const color =
          t.status === "passed"
            ? "#16a34a"
            : t.status === "flaky"
              ? "#ca8a04"
              : "#dc2626";
        return `<tr>
  <td>${esc(suite.title)}</td>
  <td>${esc(t.title)}</td>
  <td style="color:${color};font-weight:600">${esc(t.status)}</td>
  <td>${t.durationMs}ms</td>
  <td>${t.assertions.filter((a) => a.passed).length}/${t.assertions.length}</td>
  <td class="num">${formatUsd(t.metrics.costUsd)}</td>
  <td class="num">${formatUsd(t.metrics.judgeCostUsd)}</td>
</tr>`;
      }),
    )
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>PromptRun Report — ${esc(result.id)}</title>
  <style>
    :root { color-scheme: light; }
    body { font-family: ui-sans-serif, system-ui, sans-serif; margin: 2rem; background: #f8fafc; color: #0f172a; }
    h1 { margin-bottom: 0.25rem; }
    .meta { color: #475569; margin-bottom: 1rem; }
    .costs { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-bottom: 1.5rem; }
    .cost-card { background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 0.75rem 1rem; min-width: 9rem; box-shadow: 0 1px 2px rgb(0 0 0 / 0.04); }
    .cost-card dt { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; margin: 0; }
    .cost-card dd { margin: 0.25rem 0 0; font-variant-numeric: tabular-nums; font-weight: 600; }
    .cost-card.total dd { color: #0f172a; }
    .cost-card.judge dd { color: #a16207; }
    .cost-card.app dd { color: #0f766e; }
    table { border-collapse: collapse; width: 100%; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgb(0 0 0 / 0.08); }
    th, td { text-align: left; padding: 0.75rem 1rem; border-bottom: 1px solid #e2e8f0; }
    th { background: #0f172a; color: white; font-size: 0.85rem; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  </style>
</head>
<body>
  <h1>PromptRun</h1>
  <p class="meta">Status <strong>${esc(result.status)}</strong> · ${result.summary.passed}/${result.summary.total} passed · ${result.durationMs}ms</p>
  <dl class="costs" aria-label="Cost breakdown">
    <div class="cost-card app"><dt>App cost</dt><dd>${formatUsd(app)}</dd></div>
    <div class="cost-card judge"><dt>Judge cost</dt><dd>${formatUsd(judge)}</dd></div>
    <div class="cost-card total"><dt>Total</dt><dd>${formatUsd(total)}</dd></div>
  </dl>
  <p class="meta">${esc(formatCostBreakdownLine(result))}</p>
  <table>
    <thead><tr>
      <th>Suite</th><th>Test</th><th>Status</th><th>Duration</th><th>Assertions</th>
      <th class="num">App $</th><th class="num">Judge $</th>
    </tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
</body>
</html>`;

  writeFileSync(join(outDir, "report.html"), html);
}
