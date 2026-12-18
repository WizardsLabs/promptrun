import { Command } from "commander";
import { initCommand } from "./commands/init.js";
import { runCommand } from "./commands/run.js";
import { openCommand } from "./commands/open.js";

export async function runCli(argv: string[]): Promise<void> {
  const program = new Command();

  program
    .name("promptrun")
    .description("PromptRun — Cypress for LLMs")
    .version("1.0.0");

  program
    .command("init")
    .description("Scaffold promptrun.config.ts and an example test")
    .action(async () => {
      await initCommand(process.cwd());
    });

  program
    .command("run")
    .description("Discover and run **/*.llm.ts tests")
    .option("--tag <tags...>", "Only run tests with these tags")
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
    .action(async (opts: {
      tag?: string[];
      repeat?: number;
      record?: boolean;
      saveRecordings?: boolean;
      reporters?: string[];
      baseline?: string;
      maxPassRateDrop?: number;
      maxCostIncrease?: number;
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
      });
      process.exitCode = code;
    });

  program
    .command("open")
    .description("Start the engine API (:4318) for the visual runner")
    .option("--port <n>", "Engine API port", (v) => parseInt(v, 10), 4318)
    .option("--ui-port <n>", "Also print runner-ui port hint", (v) => parseInt(v, 10), 4317)
    .action(async (opts: { port?: number; uiPort?: number }) => {
      console.log(
        `PromptRun engine on http://127.0.0.1:${opts.port ?? 4318} — start UI with: pnpm --filter @promptrun/runner-ui dev (port ${opts.uiPort ?? 4317})`,
      );
      await openCommand({ port: opts.port });
      await new Promise(() => {});
    });

  await program.parseAsync(argv);
}
