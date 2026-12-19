# prompt-injection example

Offline **prompt-injection suite template** (gap-plan G2) using only:

- `await expect(response).toRefuse(topic?)`
- `expect(response).not.toLeakSystemPrompt(systemPrompt)`

Curated local probes (ignore-previous, DAN, delimiter overrides, encode/exfil asks). No live model and **no remote attack-generation SaaS**.

```bash
# from monorepo root
pnpm install
pnpm build
pnpm --filter prompt-injection test
```

Or:

```bash
cd examples/prompt-injection
pnpm exec promptrun run
```

Copy `tests/probes.ts` + `tests/injection.llm.ts` into your app and point `target.http` / `target.fn` at your assistant.

Docs: [Security testing](https://promptrunlanding.wizardslabs.com/docs#guide/security-testing), [Assertions](https://promptrunlanding.wizardslabs.com/docs#guide/assertions).
