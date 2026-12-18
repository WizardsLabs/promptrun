# API reference

Stub pages for the public `@promptrun/core` surface. Prefer the guides for tutorials; use these pages as a quick index into concepts.

| Page | Concepts |
|------|----------|
| [suite / test / step](./test-api) | Suites, tests, steps, tags, `test.each`, repeat / flaky |
| [target](./target) | `http`, `fn`, `provider`, `agent`, conversations |
| [expect](./expect) | Assertion catalog |
| [defineConfig](./define-config) | Config, budget, cloud, judge |
| [RunResult](./run-result) | Result schema, reporters, timeline |

Package entry:

```ts
import {
  suite,
  test,
  step,
  expect,
  target,
  defineConfig,
  loadConfig,
  runTests,
  judge,
  embed,
  similarity,
  registerAssertion,
  registerReporter,
  RunResultSchema,
} from "@promptrun/core";
```

CLI: see [CLI & config](/guide/cli-config).  
Python: see [Python SDK](/guide/python-sdk).
