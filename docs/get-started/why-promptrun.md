---
title: Why PromptRun
description: PromptRun is an open-source testing framework for LLM apps and agents. Suites run in your network, and every step stays on the record.
---

# Why PromptRun

PromptRun is an open-source testing framework for LLM applications and agents. You write a suite against a real target, assert on the response, and inspect every step in a local visual runner.

The short comparison is Cypress for LLMs: a spec, a run, and a place to see what failed. PromptRun does not drive a browser. It drives a target and asserts on the reply, the tool calls, the cost, and the verdict.

## The problem

LLM apps fail differently from classic web apps.

- The same prompt can produce different wording.
- Correct is often semantic, not string-equal.
- Agents call tools, hold multi-turn state, and spend tokens and money.
- Leaks of PII or a system prompt, and refusals, need checks of their own.

Unit tests and browser tests do not cover that surface.

## Who it is for

QA engineers and developers who own quality for chatbots, RAG apps, support agents, and tool-using agents. If you already write Cypress or Playwright specs, `suite`, `test`, and `expect` will feel familiar.

## What you write

Suites are TypeScript files ending in `.llm.ts`. This is the public example from the framework README, after `npm install @wizardslabs/promptrun`:

```ts
import { suite, test, expect, target } from "@wizardslabs/promptrun";

const support = target.http({
  url: "http://localhost:3000/api/chat",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply,
});

suite("Support: returns", () => {
  test("explains the refund policy", async () => {
    const response = await support.ask("Can I return this?");
    expect(response).toMention("refund");
    expect(response).not.toContainPII();
    expect(response).toBeWithinLatency(4000);
    await expect(response).toSatisfy("Is polite and helpful");
  });
});
```

`promptrun run` executes that headlessly. `promptrun open` starts the engine and the visual runner.

## Where a run lives

| Concern | PromptRun |
| --- | --- |
| Where it runs | A local process in your network, or CI |
| What you target | HTTP APIs, in-process functions, OpenAI-compatible providers, tool agents |
| Assertions | Deterministic, embedding similarity, or an LLM judge |
| Debugging | Visual runner with a timeline, metrics, and repeat cards |
| CI | JSON, JUnit, Markdown, and HTML reporters, plus an optional Cloud upload |
| Telemetry | None. No analytics SDK and no phone-home |

PromptRun does not require a hosted service to run tests. Network traffic happens only for targets, judges, and an upload you configure. See [Privacy and telemetry](/guide/privacy).

## Three kinds of assertion

| Kind | Examples | When |
| --- | --- | --- |
| Deterministic | `toContain`, `toMention`, `toMatchSchema`, `toCallTool`, `not.toContainPII` | Exact, structural, or safety checks |
| Semantic | `toBeSimilarTo`, `toBeRelevant` | Meaning, without a brittle string |
| LLM judge | `toSatisfy`, `toAchieveGoal`, `toBeTone`, `toRefuse` | Soft criteria, with a mock or a live model |

A failed assertion is stored on the test and throws `AssertionError`. The catalog is [Assertions](/guide/assertions) and the [`expect` reference](/api/expect).

## Run it, see it, sign off

1. **Run it.** `promptrun run` is headless and fits CI. Each step records latency, tokens, and estimated cost.
2. **See it.** `promptrun open` starts the engine API on `127.0.0.1:4318` and the visual runner on `127.0.0.1:4317`.
3. **Sign off.** [PromptRun Cloud](/get-started/cloud) is optional. It is the hosted service at [cloud.promptrun.dev](https://cloud.promptrun.dev): history, dashboards, and release gates.

## What ships

| Package | Role |
| --- | --- |
| `@wizardslabs/promptrun` | `npm install @wizardslabs/promptrun`. Engine, CLI (`init`, `run`, `open`, `upload`), and reporters. |
| `packages/runner-ui` | Local visual runner in the framework repository. Optional. Skip it in CI. |

The npm package is built from the TypeScript sources under `packages/` in the framework repository. The Python package under `sdks/python` is a thin companion that emits a `RunResult`. It is not full parity. License: AGPL-3.0.

[Install](/get-started/install) with `npm install @wizardslabs/promptrun`.
