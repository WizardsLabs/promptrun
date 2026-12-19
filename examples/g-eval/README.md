# G-Eval example

Offline suite for `toGEval` and a criterion judge that sees `input` and `expected`.

```bash
pnpm --filter g-eval test
```

The mock judge needs no API key. A live judge (`provider: "openai"` and similar) fails the assertion when the key is missing or the HTTP call fails, unless you set `judge.failOnFallback: false`.

See [G-Eval](https://promptrunlanding.wizardslabs.com/docs) and [Judge & embeddings](https://promptrunlanding.wizardslabs.com/docs#guide/judge-embeddings).
