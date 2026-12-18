import { Command } from "commander";
import { initCommand } from "./commands/init.js";
import { runCommand } from "./commands/run.js";
import { openCommand } from "./commands/open.js";
import { commentPrCommand } from "./commands/comment-pr.js";

export async function runCli(argv: string[]): Promise<void> {
  const program = new Command();

  program
    .name("promptrun")
    .description("PromptRun — Cypress for LLMs")
    .version("1.0.0");

  program
    .command("init")
    .description(
      "Scaffold promptrun.config.ts and smoke/rag/agent test skeletons",
    )
    .action(async () => {
      await initCommand(process.cwd());
    });

  program
    .command("run")
    .description("Discover and run **/*.llm.ts tests")
    .option(
      "--tag <tags...>",
      "Only run tests whose tags include any of these (OR). Suite+test tags are unioned.",
    )
    .option("--repeat <n>", "Repeat each test n times", (v) => parseInt(v, 10))
    .option("--record", "Upload the run to PromptRun Cloud (requires token)")
    .option(
      "--save-recordings",
      "Enable local VCR: load existing fixtures from recordDir and save new provider/HTTP/agent responses",
    )
    .option(
      "--reporters <names...>",
      "Reporters to write (json junit markdown html)",
    )
    .option(
      "--baseline <path>",
      "Compare this run to a saved RunResult JSON; fail on pass-rate or cost regression",
    )
    .option(
      "--max-pass-rate-drop <n>",
      "Allowed absolute pass-rate drop vs baseline (0–1, default 0)",
      (v) => parseFloat(v),
    )
    .option(
      "--max-cost-increase <n>",
      "Allowed relative cost increase vs baseline (e.g. 0.1 = +10%, default 0)",
      (v) => parseFloat(v),
    )
    .option(
      "--trace-file <path>",
      "Opt-in: write a local PromptRun / OTLP-ish JSON trace file (no network, no global TracerProvider)",
    )
    .option(
      "--trace-format <format>",
      "Trace file format: promptrun | otlp-json (default promptrun)",
    )
    .action(async (opts: {
      tag?: string[];
      repeat?: number;
      record?: boolean;
      saveRecordings?: boolean;
      reporters?: string[];
      baseline?: string;
      maxPassRateDrop?: number;
      maxCostIncrease?: number;
      traceFile?: string;
      traceFormat?: string;
    }) => {
      const code = await runCommand({
        tag: opts.tag,
        repeat: opts.repeat,
        record: opts.record,
        saveRecordings: opts.saveRecordings,
        reporters: opts.reporters,
        baseline: opts.baseline,
        maxPassRateDrop: opts.maxPassRateDrop,
        maxCostIncrease: opts.maxCostIncrease,
        traceFile: opts.traceFile,
        traceFormat: opts.traceFormat,
      });
      process.exitCode = code;
    });

  program
    .command("open")
    .description("Start the engine API and visual runner (Cypress-open parity)")
    .option("--port <n>", "Engine API port", (v) => parseInt(v, 10), 4318)
    .option("--ui-port <n>", "Runner-ui port", (v) => parseInt(v, 10), 4317)
    .option("--no-ui", "Engine API only (do not spawn runner-ui)")
    .option("--no-browser", "Do not open a browser once the UI is healthy")
    .action(async (opts: { port?: number; uiPort?: number; ui?: boolean; browser?: boolean }) => {
      await openCommand({
        port: opts.port,
        uiPort: opts.uiPort,
        ui: opts.ui,
        openBrowser: opts.browser,
      });
      await new Promise(() => {});
    });

  program
    .command("comment-pr")
    .description(
      "Post a Markdown pass/fail/flaky/cost summary as a sticky GitHub PR comment (via gh)",
    )
    .option(
      "--results <path>",
      "RunResult JSON file or results directory (uses latest.json)",
      ".promptrun/results",
    )
    .option("--dry-run", "Print the comment body; do not call GitHub")
    .option("--out <path>", "Also write the Markdown body to a file")
    .option("--pr <n>", "Pull request number", (v) => parseInt(v, 10))
    .option("--repo <owner/name>", "GitHub repository (default: current / GITHUB_REPOSITORY)")
    .option("--title <text>", "Comment heading (default: PromptRun)")
    .option("--no-update", "Always create a new comment (skip sticky upsert)")
    .action(async (opts: {
      results?: string;
      dryRun?: boolean;
      out?: string;
      pr?: number;
      repo?: string;
      title?: string;
      update?: boolean;
    }) => {
      try {
        const res = await commentPrCommand({
          results: opts.results,
          dryRun: opts.dryRun,
          out: opts.out,
          pr: opts.pr,
          repo: opts.repo,
          title: opts.title,
          noUpdate: opts.update === false,
        });
        if (!opts.dryRun) {
          console.error(
            `PromptRun: PR #${res.pr} comment ${res.action}` +
              (res.commentId ? ` (${res.commentId})` : ""),
          );
        }
      } catch (err) {
        console.error(
          err instanceof Error ? err.message : String(err),
        );
        process.exitCode = 1;
      }
    });

  await program.parseAsync(argv);
}
