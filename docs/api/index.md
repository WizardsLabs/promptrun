# API reference

Public surface of the `@wizardslabs/promptrun` package (`npm install @wizardslabs/promptrun`). Guides cover workflows; these pages are the typed contract for what you import in `.llm.ts` files and reporters.

| Page | Exports |
|------|---------|
| [suite / test / step](./test-api) | `suite`, `test`, `test.each`, `step` |
| [target](./target) | `target.http` / `.fn` / `.provider` / `.agent`, `mockTools`, conversation handles |
| [expect](./expect) | `expect`, `AssertionError`, `registerAssertion` |
| [defineConfig](./define-config) | `defineConfig`, `loadConfig`, `DEFAULT_CONFIG` |
| [RunResult](./run-result) | `RunResult`, `RunResultSchema`, reporters |

Runnable coverage of every `expect` family (offline, mock judge): [`examples/support-bot/tests/api-surface.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/tests/api-surface.llm.ts).

## Package entry

```ts
import {
  suite,
  test,
  step,
  expect,
  AssertionError,
  target,
  mockTools,
  applyToolResults,
  defineConfig,
  loadConfig,
  DEFAULT_CONFIG,
  runTests,
  discoverTests,
  loadTestFiles,
  printSummary,
  matrixTarget,
  runMatrix,
  judge,
  gEval,
  mockGEvalScore,
  mockJudgeScore,
  mockJudgePass,
  embed,
  similarity,
  cosineSimilarity,
  mockEmbed,
  registerAssertion,
  registerReporter,
  getAssertion,
  getReporter,
  plugins,
  createRecorder,
  setActiveRecorder,
  getActiveRecorder,
  recordingKey,
  containsPII,
  findPII,
  maskPII,
  emptyMetrics,
  mergeMetrics,
  buildMetrics,
  estimateCostUsd,
  estimateTokens,
  PRICE_TABLE,
  mergePriceTable,
  setActivePriceTable,
  getActivePriceTable,
  RunResultSchema,
  RUN_RESULT_SCHEMA_VERSION,
  createHttpTarget,
  createFnTarget,
  createProviderTarget,
  createAgentTarget,
} from "@wizardslabs/promptrun";

import type {
  RunResult,
  RunStatus,
  TestResult,
  SuiteResult,
  AssertionResult,
  Metrics,
  TimelineEvent,
  ToolCall,
  ConversationTurn,
  PromptRunConfig,
  JudgeConfig,
  BudgetConfig,
  DefaultsConfig,
  CloudConfig,
  MatrixConfig,
  MatrixTargetConfig,
  BaselineConfig,
  ModelPriceConfig,
  ModelPrice,
  PriceTable,
  TargetHandle,
  TargetResponse,
  AskOptions,
  ConversationHandle,
  SimulateUserOptions,
  RunOptions,
} from "@wizardslabs/promptrun";
```

Schema-only import (Zod schema + types):

```ts
import { RunResultSchema, RUN_RESULT_SCHEMA_VERSION } from "@wizardslabs/promptrun/schema";
import type { RunResult } from "@wizardslabs/promptrun/schema";
```

## Related

- CLI: [CLI & config](/guide/cli-config)
- Python companion (thin RunResult emitter): [Python companion SDK](/guide/python-sdk)
- Engine overview: [How it works](/guide/how-it-works)
