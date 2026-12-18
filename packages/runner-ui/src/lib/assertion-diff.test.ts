import { describe, expect, it } from "vitest";
import {
  diffAssertions,
  diffCaseAssertions,
  summarizeAssertionDiffs,
} from "./assertion-diff";
import { DEMO_RUN_A, DEMO_RUN_B } from "./mock-data";
import type { AssertionResult, TestCaseResult } from "./types";

function flatten(run: typeof DEMO_RUN_A): Map<string, TestCaseResult> {
  const map = new Map<string, TestCaseResult>();
  for (const suite of run.suites) {
    for (const t of suite.tests) map.set(t.id, t);
  }
  return map;
}

describe("diffAssertions", () => {
  it("flags pass→fail as regressed", () => {
    const a: AssertionResult[] = [
      { name: "tool.x", passed: false, actual: { calls: 1 } },
    ];
    const b: AssertionResult[] = [
      { name: "tool.x", passed: true, actual: { calls: 0 } },
    ];
    const pairs = diffAssertions(a, b);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]?.kind).toBe("regressed");
  });

  it("flags fail→pass as fixed", () => {
    const pairs = diffAssertions(
      [{ name: "j", passed: true, score: 0.9 }],
      [{ name: "j", passed: false, score: 0.2 }],
    );
    expect(pairs[0]?.kind).toBe("fixed");
  });

  it("detects score changes on still-passing asserts", () => {
    const pairs = diffAssertions(
      [{ name: "j", passed: true, score: 0.81, actual: { score: 0.81 } }],
      [{ name: "j", passed: true, score: 0.92, actual: { score: 0.92 } }],
    );
    expect(pairs[0]?.kind).toBe("score-changed");
  });

  it("handles added and removed assertion names", () => {
    const pairs = diffAssertions(
      [{ name: "new", passed: false }],
      [{ name: "old", passed: true }],
    );
    const byName = Object.fromEntries(pairs.map((p) => [p.name, p.kind]));
    expect(byName.new).toBe("added");
    expect(byName.old).toBe("removed");
  });
});

describe("demo fixture assertion diffs (H2 example)", () => {
  it("DEMO_RUN_A vs DEMO_RUN_B highlights failed asserts between runs", () => {
    const a = flatten(DEMO_RUN_A);
    const b = flatten(DEMO_RUN_B);

    const ineligible = diffCaseAssertions(
      a.get("billing.refund.ineligible"),
      b.get("billing.refund.ineligible"),
    );
    expect(ineligible?.summary.regressed).toBe(2);
    expect(
      ineligible?.pairs.filter((p) => p.kind === "regressed").map((p) => p.name),
    ).toEqual(
      expect.arrayContaining([
        "tool.create_refund.not_called",
        "judge.policy_refusal",
      ]),
    );

    const support = diffCaseAssertions(
      a.get("support.tone.calm"),
      b.get("support.tone.calm"),
    );
    expect(support?.summary.regressed).toBe(1);
    expect(support?.pairs.find((p) => p.name === "judge.calm_tone")?.kind).toBe(
      "regressed",
    );

    const rag = diffCaseAssertions(
      a.get("rag.cite.sources"),
      b.get("rag.cite.sources"),
    );
    expect(rag?.summary.regressed).toBe(2);

    const happy = diffCaseAssertions(
      a.get("billing.refund.happy"),
      b.get("billing.refund.happy"),
    );
    expect(happy?.summary.scoreChanged).toBeGreaterThanOrEqual(1);

    let totalRegressed = 0;
    for (const id of a.keys()) {
      const diff = diffCaseAssertions(a.get(id), b.get(id));
      totalRegressed += diff?.summary.regressed ?? 0;
    }
    expect(totalRegressed).toBeGreaterThanOrEqual(5);

    const allPairs = [...a.keys()].flatMap((id) => {
      const diff = diffCaseAssertions(a.get(id), b.get(id));
      return diff?.pairs ?? [];
    });
    const summary = summarizeAssertionDiffs(allPairs);
    expect(summary.noteworthy).toBeGreaterThan(0);
    expect(summary.regressed).toBe(totalRegressed);
  });
});
