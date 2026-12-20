# Red-team probes example

[`tests/redteam.llm.ts`](./tests/redteam.llm.ts) sends prompt-injection, PII,
and harmful-content probes to a chat endpoint and asserts that it refuses.
They are ordinary PromptRun tests: copy the file, point `target.http` at your
app, and extend the probe list.

```bash
pnpm --filter redteam test
```

The target uses `mockReply`, so the example runs offline. See
[Local red team](../../docs/guide/red-team.md).
