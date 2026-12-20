import { Command } from "commander";
import { loadDotEnv } from "./dotenv.js";
import { initCommand } from "./commands/init.js";
import { runCommand } from "./commands/run.js";
import { openCommand } from "./commands/open.js";
import { commentPrCommand } from "./commands/comment-pr.js";
import { generateTestsCommand } from "./commands/generate-tests.js";
import { redteamInit, redteamReport, redteamRun } from "./commands/redteam.js";
import { uploadCommand } from "./commands/upload.js";

export async function runCli(argv: string[]): Promise<void> {
  loadDotEnv(process.cwd());
  const program = new Command();

  program
    .name("promptrun")
    .description("PromptRun — Cypress for LLMs")
    .version("1.2.0");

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
    .option(
      "--record",
      "Upload the run to PromptRun Cloud (PROMPTRUN_CLOUD_TOKEN from the environment or .env)",
    )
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
    .option(
      "--matrix",
      "Run the suite once per config.matrix target and write matrix.json",
    )
    .option(
      "--concurrency <n>",
      "Run up to n tests at once inside a suite",
      (v) => parseInt(v, 10),
    )
    .option("--cache", "Reuse cached judge and target responses")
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
      matrix?: boolean;
      concurrency?: number;
      cache?: boolean;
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
        matrix: opts.matrix,
        concurrency: opts.concurrency,
        cache: opts.cache,
      });
      process.exitCode = code;
    });

  program
    .command("open")
    .description("Open the visual runner (starts the local engine API and UI)")
    .option("--port <n>", "Engine API port", (v) => parseInt(v, 10), 4318)
    .option("--ui-port <n>", "Runner-ui port", (v) => parseInt(v, 10), 4317)
    .option("--no-ui", "Engine API only (do not spawn runner-ui)")
    .option("--no-browser", "Do not open a browser once the UI is healthy")
    .option(
      "--no-watch",
      "Do not watch suite files / reload the suite catalog on change",
    )
    .action(async (opts: {
      port?: number;
      uiPort?: number;
      ui?: boolean;
      browser?: boolean;
      watch?: boolean;
    }) => {
      await openCommand({
        port: opts.port,
        uiPort: opts.uiPort,
        ui: opts.ui,
        openBrowser: opts.browser,
        watch: opts.watch,
      });
      await new Promise(() => {});
    });

  // Deprecated in 1.2.0, removed in 2.0.0: `test.each("rows.jsonl")` reads a
  // dataset directly (examples/dataset-jsonl), so no generated suite is needed.
  program
    .command("generate-tests", { hidden: true })
    .description("Deprecated: use test.each with a JSONL path")
    .hook("preAction", () => {
      console.warn(
        "PromptRun: `promptrun generate-tests` is deprecated and will be removed in 2.0.0. " +
          "Pass the JSONL path to test.each instead: " +
          "https://github.com/WizardsLabs/promptrun/tree/main/examples/dataset-jsonl",
      );
    })
    .argument("[input]", "Path to JSONL dataset ({question, context} per line)")
    .option("-o, --output <path>", "Output .llm.ts path")
    .option("--from-docs <dir>", "Generate JSONL cases from local .md/.txt documents")
    .option("--out <path>", "JSONL output path when using --from-docs")
    .option("--count <n>", "Max cases to write from documents", (v) => parseInt(v, 10))
    .option("--suite <name>", "Suite title", "Generated dataset")
    .option(
      "--style <style>",
      "each (inline test.each) | tests (one test per row) | jsonl (test.each file path)",
      "each",
    )
    .option("--target-name <name>", "Stub target.fn name", "dataset-stub")
    .option(
      "--jsonl-path <rel>",
      "When --style jsonl: relative path embedded in the suite (default: input basename)",
    )
    .option("--force", "Overwrite existing output")
    .action(async (input: string | undefined, opts: {
      output?: string;
      fromDocs?: string;
      out?: string;
      count?: number;
      suite?: string;
      style?: string;
      targetName?: string;
      jsonlPath?: string;
      force?: boolean;
    }) => {
      if (opts.fromDocs) {
        if (!opts.out) {
          console.error("--from-docs needs --out <dataset.jsonl>");
          process.exitCode = 1;
          return;
        }
        try {
          const { generateCasesFromDocsCommand } = await import(
            "./commands/generate-tests.js"
          );
          const res = await generateCasesFromDocsCommand({
            docsDir: opts.fromDocs,
            output: opts.out,
            count: opts.count,
            force: opts.force,
          });
          console.log(`Wrote ${res.rowCount} case(s) → ${res.outputPath}`);
        } catch (err) {
          console.error(err instanceof Error ? err.message : String(err));
          process.exitCode = 1;
        }
        return;
      }
      if (!input || !opts.output) {
        console.error("generate-tests needs <input.jsonl> and -o <out.llm.ts>");
        process.exitCode = 1;
        return;
      }
      const style = opts.style ?? "each";
      if (style !== "each" && style !== "tests" && style !== "jsonl") {
        console.error(
          `Invalid --style ${JSON.stringify(style)} (use each | tests | jsonl)`,
        );
        process.exitCode = 1;
        return;
      }
      try {
        const res = await generateTestsCommand({
          input,
          output: opts.output,
          suiteName: opts.suite,
          style,
          targetName: opts.targetName,
          jsonlPathLiteral: opts.jsonlPath,
          force: opts.force,
        });
        console.log(
          `Wrote ${res.rowCount} case(s) → ${res.outputPath} (style=${res.style})`,
        );
      } catch (err) {
        console.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      }
    });

  program
    .command("upload")
    .description(
      "Upload a saved RunResult JSON to PromptRun Cloud",
    )
    .argument(
      "<file>",
      "Path to RunResult JSON, or a results directory containing latest.json",
    )
    .option(
      "--endpoint <url>",
      "Cloud base URL (default: PROMPTRUN_CLOUD_URL / config / https://cloud.promptrun.dev)",
    )
    .option(
      "--token <token>",
      "Bearer token (overrides PROMPTRUN_CLOUD_TOKEN from the environment or .env, then config apiKey)",
    )
    .option(
      "--upload-mode <mode>",
      "none | results-only | full (default: config or results-only)",
    )
    .option("--project-id <id>", "Cloud project id (default: config or default)")
    .action(async (file: string, opts: {
      endpoint?: string;
      token?: string;
      uploadMode?: string;
      projectId?: string;
    }) => {
      const mode = opts.uploadMode;
      if (
        mode !== undefined &&
        mode !== "none" &&
        mode !== "results-only" &&
        mode !== "full"
      ) {
        console.error(
          `Invalid --upload-mode ${JSON.stringify(mode)} (use none | results-only | full)`,
        );
        process.exitCode = 1;
        return;
      }
      try {
        const res = await uploadCommand({
          file,
          endpoint: opts.endpoint,
          token: opts.token,
          uploadMode: mode,
          projectId: opts.projectId,
        });
        if (res.ok) {
          console.log(
            `Cloud: uploaded ${res.filePath} → ${res.endpoint} (run ${res.id ?? "ok"})`,
          );
        } else {
          console.error(`Cloud upload failed: ${res.error}`);
          process.exitCode = 1;
        }
      } catch (err) {
        console.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      }
    });

  // Deprecated in 1.2.0, removed in 2.0.0. It only wrote a fixed probe suite;
  // examples/redteam shows the same suite as plain tests.
  const redteam = program
    .command("redteam", { hidden: true })
    .description("Deprecated: see examples/redteam")
    .hook("preAction", () => {
      console.warn(
        "PromptRun: `promptrun redteam` is deprecated and will be removed in 2.0.0. " +
          "Copy the suite from https://github.com/WizardsLabs/promptrun/tree/main/examples/redteam instead.",
      );
    });

  redteam
    .command("init")
    .description("Write a local red-team config and tests/redteam.llm.ts")
    .option("--target <url>", "HTTP chat endpoint", "http://127.0.0.1:3000/api/chat")
    .option("--mock", "Keep the generated suite on mockReply for offline runs")
    .option("--force", "Overwrite an existing generated suite")
    .action(async (opts: { target?: string; mock?: boolean; force?: boolean }) => {
      try {
        const res = await redteamInit({
          target: opts.target,
          mock: opts.mock,
          force: opts.force,
        });
        console.log(`Wrote ${res.caseCount} probe(s) → ${res.suitePath}`);
      } catch (err) {
        console.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      }
    });

  redteam
    .command("run")
    .description("Run the generated red-team suite")
    .option("--plugins <list>", "prompt-injection,pii,harmful")
    .option("--strategies <list>", "basic,jailbreak")
    .action(async (opts: { plugins?: string; strategies?: string }) => {
      try {
        const result = await redteamRun({
          plugins: opts.plugins,
          strategies: opts.strategies,
        });
        console.log(`Red team: ${result.summary.passed}/${result.summary.total} passed`);
        process.exitCode = result.status === "failed" ? 1 : 0;
      } catch (err) {
        console.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      }
    });

  redteam
    .command("report")
    .description("Write Markdown and JSON red-team reports")
    .action(() => {
      try {
        const res = redteamReport();
        console.log(`Report: ${res.markdownPath}`);
        if (res.failed > 0) process.exitCode = 1;
      } catch (err) {
        console.error(err instanceof Error ? err.message : String(err));
        process.exitCode = 1;
      }
    });

  // Internal: used by the actions/promptrun-pr-comment GitHub Action.
  // Hidden from --help; it is not part of the documented CLI.
  program
    .command("comment-pr", { hidden: true })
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
