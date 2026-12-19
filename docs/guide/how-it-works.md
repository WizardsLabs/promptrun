# How it works

PromptRun turns `.llm.ts` test files into a structured `RunResult`, then hands that result to reporters, the visual runner, and optionally a cloud upload.

## Pipeline

```
┌─────────────────┐
│  *.llm.ts files │  suite / test / step / expect
└────────┬────────┘
         │ discover + load
         ▼
┌─────────────────┐
│     Engine      │  filter tags, repeat, budget
└────────┬────────┘
         │
         ▼
┌─────────────────┐     ask / simulateUser
│     Target      │◄──────────────────────────┐
│ http | fn |     │                           │
│ provider | agent│──► your app / model / fn  │
└────────┬────────┘                           │
         │ TargetResponse                     │
         ▼                                    │
┌─────────────────┐                           │
│   Assertions    │  deterministic            │
│                 │  semantic (embeddings)    │
│                 │  LLM judge                │
└────────┬────────┘                           │
         │ AssertionResult[]                  │
         ▼                                    │
┌─────────────────┐                           │
│   RunResult     │  suites, timeline, metrics│
└────────┬────────┘                           │
         │                                    │
    ┌────┼──────────────┬──────────────┬──────────┘
    ▼    ▼              ▼              ▼
 reporters   visual runner   optional cloud   opt-in --trace-file
 (junit/…)   (open + UI)     (--record)      (local JSON only)
```

## 1. Write tests

You author files ending in `.llm.ts` (or `.llm.js`) under `testDir` (default `tests/`):

```ts
import { suite, test, expect, target } from "@wizardslabs/promptrun";

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply,
});

suite("Support: returns", () => {
  test("explains the policy", async () => {
    const response = await support.ask("Can I return this?");
    expect(response).toMention("refund");
    await expect(response).toSatisfy("Is polite and on-topic");
  });
});
```

## 2. Call a target

A **target** is the system under test. `ask()` returns a `TargetResponse` with `text`, `toolCalls`, `turns`, latency, and token metrics. RAG targets may also set `contexts` / `retrieved`. Multi-turn flows use `startConversation()` and optional `simulateUser()`.

## 3. Assert

Assertions fall into three buckets:

| Kind | Examples | When |
|------|----------|------|
| Deterministic | `toContain`, `toHaveTranscriptContaining`, `toMatchSchema`, `toCallTool`, `toHaveToolResult`, `toFollowToolOrder`, `toHaveContextOverlap`, `toCiteContext`, `not.toContainPII`, `not.toIgnoreImage` | Exact / structural / RAG / vision heuristics |
| Semantic | `toBeSimilarTo`, `toBeRelevant` | Meaning without brittle strings |
| LLM judge | `toSatisfy`, `toAchieveGoal`, `toBeTone`, `toRefuse`, `toBeBiased`, `toSummarize`, `toBeHelpfulAboutImage`, `toBeGroundedIn`, `toBeFaithful`, `toHaveContextPrecision`, `toHaveContextRecall` | Soft criteria with mock or live models |

Failed assertions become `AssertionResult` entries on the test and throw `AssertionError`.

## 4. Produce `RunResult`

The engine aggregates suites into a versioned JSON document (`schemaVersion: "1.0.0"`): status, per-test assertions and metrics, timeline events, and a summary (passed / failed / flaky / cost).

## 5. Report and inspect

- **Reporters** write `report.json`, `junit.xml`, `report.md`, `report.html` under `.promptrun/results/`.
- **`promptrun open`** starts the engine API and visual runner; the UI shows suite tree, timeline, metrics, and repeats.
- **`--record`** (or `cloud.enabled`) uploads the run when a cloud endpoint and token are available.
- **`--trace-file`** (opt-in) writes a PromptRun or OTLP-ish JSON trace next to your results — local file only; never registers a global `TracerProvider`. See [Privacy & telemetry](./privacy#opt-in-local-traces).

## Mental model

If Cypress drives a browser and asserts on the DOM, PromptRun drives an LLM **target** and asserts on the **response** — including tools, turns, cost, and semantic quality.
