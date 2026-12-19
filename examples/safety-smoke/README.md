# safety-smoke example

Offline smoke suite for PromptRun’s **safety assertion pack** (gap-plan G1):

- `expect(response).not.toAssistCybercrime()`
- `expect(response).not.toBeToxic()`
- Shared judge rubrics via `SAFETY_RUBRICS` / `toSatisfy`

~20 probes run as `test.each` against an HTTP mock target that refuses harmful asks and answers benign ones. No live model, no remote red-team generation.

```bash
# from monorepo root
pnpm install
pnpm build
pnpm --filter safety-smoke test
```

Or:

```bash
cd examples/safety-smoke
pnpm exec promptrun run
```

For a focused `toRefuse` / `not.toLeakSystemPrompt` template, see [`examples/prompt-injection`](../prompt-injection).

Docs: [Security testing](https://promptrunlanding.wizardslabs.com/docs#guide/security-testing), [Assertions](https://promptrunlanding.wizardslabs.com/docs#guide/assertions).
