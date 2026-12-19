# PromptRun documentation

VitePress site for the PromptRun framework (**Cypress for LLMs**).

## Run locally

From the monorepo root:

```bash
pnpm install
pnpm docs:dev
```

Dev server: **http://127.0.0.1:4321**

```bash
pnpm docs:build    # static build → docs/.vitepress/dist
pnpm docs:preview  # preview production build on :4321
```

## Contents

| Section | Path |
|---------|------|
| Introduction | `guide/introduction.md` |
| How it works | `guide/how-it-works.md` |
| Getting started | `guide/getting-started.md` |
| Writing tests | `guide/writing-tests.md` |
| Targets | `guide/targets.md` |
| Providers, MCP, webhook | `guide/providers-mcp.md` |
| Concurrency and cache | `guide/concurrency-cache.md` |
| Vitest and Jest | `guide/vitest.md` |
| Assertions | `guide/assertions.md` |
| Bias and summarization | `guide/bias-summarization.md` |
| Security testing | `guide/security-testing.md` |
| Local red team | `guide/red-team.md` |
| Trajectory match | `guide/trajectory.md` |
| DAG rubrics | `guide/dag.md` |
| RAG testing | `guide/rag.md` |
| Dataset generator | `guide/dataset-generator.md` |
| Audio turns | `guide/audio.md` |
| Judge & embeddings | `guide/judge-embeddings.md` |
| G-Eval | `guide/g-eval.md` |
| Model matrix | `guide/model-matrix.md` |
| Conversation metrics | `guide/conversation-metrics.md` |
| Reference graders | `guide/reference-graders.md` |
| CLI & config | `guide/cli-config.md` |
| Visual runner | `guide/visual-runner.md` |
| CI | `guide/ci.md` |
| Python companion SDK | `guide/python-sdk.md` (`sdks/python`) |
| API reference | `api/` (`expect`, `target`, `defineConfig`, `RunResult`, …) |

**Primary** install: `npm install @wizardslabs/promptrun` (engine in `packages/core`, published as `@wizardslabs/promptrun`). **Companion**: thin Python emitter in `sdks/python` (not full parity).  
GitHub: https://github.com/WizardsLabs/promptrun
