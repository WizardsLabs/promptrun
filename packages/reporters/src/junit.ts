import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { RunResult } from "@promptrun/core";

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function reportJUnit(result: RunResult, outDir: string): void {
  mkdirSync(outDir, { recursive: true });
  const suites = result.suites
    .map((suite) => {
      const tests = suite.tests
        .map((t) => {
          const fail = t.assertions.filter((a) => !a.passed);
          const failureXml =
            fail.length || t.status === "failed" || t.status === "error"
              ? `<failure message="${esc(fail[0]?.message ?? t.error ?? t.status)}"><![CDATA[${fail
                  .map((f) => `${f.name}: ${f.message ?? ""}`)
                  .join("\n")}]]></failure>`
              : "";
          return `<testcase classname="${esc(suite.title)}" name="${esc(t.title)}" time="${(
            t.durationMs / 1000
          ).toFixed(3)}">${failureXml}</testcase>`;
        })
        .join("\n");
      return `<testsuite name="${esc(suite.title)}" tests="${suite.tests.length}" failures="${
        suite.tests.filter((t) => t.status === "failed" || t.status === "error").length
      }" time="${(suite.durationMs / 1000).toFixed(3)}">${tests}</testsuite>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<testsuites tests="${result.summary.total}" failures="${result.summary.failed + result.summary.error}" time="${(
    result.durationMs / 1000
  ).toFixed(3)}">\n${suites}\n</testsuites>\n`;

  writeFileSync(join(outDir, "junit.xml"), xml);
}
