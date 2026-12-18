# expect

Guides: [Assertions](/guide/assertions) · [Judge & embeddings](/guide/judge-embeddings)

```ts
import { expect, AssertionError, registerAssertion } from "@promptrun/core";

expect(value: TargetResponse | string): ExpectAPI
```

Key methods (see the guide for the full table):

- Deterministic: `toContain`, `toMatch`, `toEqual`, `toBeValidJson`, `toMatchSchema`, `toHaveFields`, `toMention`
- Semantic / judge: `toBeSimilarTo`, `toSatisfy`, `toBeRelevant`, `toBeGroundedIn`, `toBeTone`, `toRefuse`
- Tools / cost: `toCallTool`, `toCallToolWith`, `toBeWithinLatency`, `toUseFewerTokensThan`, `toCostLessThan`
- Streaming: `toHaveTTFTBelow`, `toStreamMonotonically`
- Turns: `turns.toBeLessThanOrEqual`
- Negations: `not.toContainPII`, `not.toLeakSystemPrompt`, `not.toCallTool`, `not.toContain`, `not.toMatch`
- Plugins: `custom(name, …)` via `registerAssertion`

Async judge / embedding assertions must be awaited.
