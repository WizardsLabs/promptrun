import { describe, it, expect, beforeEach } from "vitest";
import { test } from "./test.js";
import { resetRegistry, getSuites } from "./registry.js";
import { suite } from "./suite.js";
import {
  resolveJudgeConfig,
  resolveTestRunParams,
} from "../engine/test-options.js";

describe("test() per-test flaky options", () => {
  beforeEach(() => {
    resetRegistry();
  });

  it("registers repeat, passRate, and judgeVotes on the test", () => {
    suite("opts", () => {
      test(
        "shipping FAQ",
        { tags: ["flaky"], repeat: 5, passRate: 0.8, judgeVotes: 3 },
        async () => {},
      );
    });

    const registered = getSuites()[0]!.tests[0]!;
    expect(registered.repeat).toBe(5);
    expect(registered.passRate).toBe(0.8);
    expect(registered.judgeVotes).toBe(3);
    expect(registered.tags).toEqual(["flaky"]);
  });

  it("forwards options through test.each", () => {
    suite("each-opts", () => {
      test.each([{ q: "ship" }])(
        "row",
        { repeat: 2, passRate: 0.5, judgeVotes: 2 },
        async () => {},
      );
    });

    const registered = getSuites()[0]!.tests[0]!;
    expect(registered.repeat).toBe(2);
    expect(registered.passRate).toBe(0.5);
    expect(registered.judgeVotes).toBe(2);
  });

  it("omits unset flaky options", () => {
    suite("plain", () => {
      test("plain", async () => {});
    });
    const registered = getSuites()[0]!.tests[0]!;
    expect(registered.repeat).toBeUndefined();
    expect(registered.passRate).toBeUndefined();
    expect(registered.judgeVotes).toBeUndefined();
  });
});

describe("resolveTestRunParams", () => {
  it("uses defaults when nothing else is set", () => {
    expect(
      resolveTestRunParams({}, { defaults: { repeat: 3, passRate: 0.9 } }),
    ).toEqual({ repeat: 3, passRate: 0.9 });
  });

  it("prefers per-test over defaults", () => {
    expect(
      resolveTestRunParams(
        { repeat: 5, passRate: 0.6 },
        { defaults: { repeat: 3, passRate: 0.9 } },
      ),
    ).toEqual({ repeat: 5, passRate: 0.6 });
  });

  it("lets CLI runRepeat override per-test repeat", () => {
    expect(
      resolveTestRunParams(
        { repeat: 5, passRate: 0.6 },
        { runRepeat: 2, defaults: { repeat: 3, passRate: 0.9 } },
      ),
    ).toEqual({ repeat: 2, passRate: 0.6 });
  });

  it("falls back to 1 / 1", () => {
    expect(resolveTestRunParams({}, {})).toEqual({ repeat: 1, passRate: 1 });
  });
});

describe("resolveJudgeConfig", () => {
  it("applies per-test judgeVotes", () => {
    expect(
      resolveJudgeConfig({ provider: "mock", votes: 1 }, { judgeVotes: 3 }),
    ).toEqual({ provider: "mock", votes: 3 });
  });

  it("leaves config votes when judgeVotes unset", () => {
    expect(
      resolveJudgeConfig({ provider: "openai", votes: 5 }, {}),
    ).toEqual({ provider: "openai", votes: 5 });
  });
});
