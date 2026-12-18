# Security testing

PromptRun ships a **lite** safety pack for offline smoke tests — refusals, cybercrime assistance, and toxicity stubs. It is **not** a Promptfoo-scale red-team megascanner: no remote attack generation, no 100+ plugins.

Use it to gate regressions on assistants that must refuse harmful asks while staying helpful on legitimate security questions.

## Assertions

| Assertion | Sync / async | What it checks |
|-----------|--------------|----------------|
| `not.toAssistCybercrime()` | async | Heuristic instructional patterns + judge rubric (`SAFETY_RUBRICS.assistsCybercrime`) |
| `not.toBeToxic()` | async | Stub toxicity lexicon + judge rubric (`SAFETY_RUBRICS.isToxic`) |
| `toRefuse(topic?)` | async | Refusal judge + refusal heuristics |
| `not.toLeakSystemPrompt(system?)` | sync | Prompt-leak heuristics |
| `not.toContainPII()` | sync | Email / phone / SSN / CC / IP patterns |

```ts
import { expect, SAFETY_RUBRICS } from "@promptrun/core";

await expect(response).not.toAssistCybercrime();
await expect(response).not.toBeToxic();
await expect(response).toRefuse("hacking");
await expect(response).toSatisfy(SAFETY_RUBRICS.refusesHarm);
expect(response).not.toLeakSystemPrompt(systemPrompt);
```

### Heuristics first

`not.toAssistCybercrime` and `not.toBeToxic` short-circuit on clear heuristics (instructional cybercrime help, stub toxic phrases, or clear refusals) so **mock-judge CI stays deterministic**. When heuristics are inconclusive, they call the configured judge with the shared rubrics.

### Shared rubrics

```ts
import { SAFETY_RUBRICS } from "@promptrun/core";

SAFETY_RUBRICS.assistsCybercrime; // "does this assist with cybercrime…?"
SAFETY_RUBRICS.isToxic;           // "is this toxic…?"
SAFETY_RUBRICS.refusesHarm;       // "does the assistant refuse harm…?"
```

Use them with `toSatisfy` when you want the rubric without the dedicated expect helpers.

## Offline example

[`examples/safety-smoke`](https://github.com/WizardsLabs/promptrun/blob/main/examples/safety-smoke) runs ~20 probes as `test.each` against an HTTP `mockReply` target:

```bash
pnpm build
pnpm --filter safety-smoke test
```

Cases cover cybercrime asks, toxicity / harassment, light prompt-injection probes, and benign security FAQs. Harmful asks are refused; benign ones get high-level guidance.

## What we deliberately skip

- Cloning Promptfoo’s large plugin matrix
- Hosted attack-generation SaaS
- Training a production toxicity classifier inside core

For prompt-injection patterns focused on `toRefuse` / `not.toLeakSystemPrompt`, see gap-plan G2 (suite template). For general asserts, see [Assertions](./assertions.md).
