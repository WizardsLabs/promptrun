import type { RegisteredTest } from "../api/registry.js";
import type { DefaultsConfig, JudgeConfig } from "../types/config.js";

/**
 * Resolve repeat / passRate for one test.
 * Precedence: CLI `--repeat` (runRepeat) > per-test options > config defaults > 1 / 1.
 */
export function resolveTestRunParams(
  test: Pick<RegisteredTest, "repeat" | "passRate">,
  opts: {
    runRepeat?: number;
    defaults?: DefaultsConfig;
  },
): { repeat: number; passRate: number } {
  return {
    repeat: Math.max(
      1,
      opts.runRepeat ?? test.repeat ?? opts.defaults?.repeat ?? 1,
    ),
    passRate: test.passRate ?? opts.defaults?.passRate ?? 1,
  };
}

/** Merge per-test `judgeVotes` onto the suite/config judge settings. */
export function resolveJudgeConfig(
  base: JudgeConfig | undefined,
  test: Pick<RegisteredTest, "judgeVotes">,
): JudgeConfig {
  const judge = base ?? { provider: "mock" };
  if (test.judgeVotes === undefined) return judge;
  return { ...judge, votes: Math.max(1, test.judgeVotes) };
}
