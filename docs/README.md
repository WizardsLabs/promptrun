# PromptRun documentation

These pages are the source of truth for the PromptRun framework (**Cypress for LLMs**).

Public `/docs` is generated from this tree on `main`. After a docs change lands here, the site repository fetches `main`, rebuilds `/docs`, and republishes when its publish secret is configured. Do not delete this folder, and do not maintain a second copy of these guides on the site.

VitePress remains the local preview.

## Publish path

1. Edit markdown under `docs/guide/` or `docs/api/`, and add the page to `.vitepress/config.mts` when it should appear in the VitePress sidebar.
2. Merge that change to `main`.
3. [`.github/workflows/publish-public-docs.yml`](../.github/workflows/publish-public-docs.yml) notifies [`WizardsLabs/promptrun-site`](https://github.com/WizardsLabs/promptrun-site) when `SITE_DISPATCH_TOKEN` is configured.
4. The site also regenerates from `main` on a 15-minute schedule. Publishing that page to the public docs needs `CLOUDFLARE_API_TOKEN` on the site repository. `SITE_DISPATCH_TOKEN` only makes the refresh immediate.

A new guide file is published even before it is added to the sidebar. Adding it to the sidebar sets the public nav label and order.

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
| CI | `guide/ci.md` (includes npm trusted publishing) |
| Python companion SDK | `guide/python-sdk.md` (`sdks/python`) |
| API reference | `api/` (`expect`, `target`, `defineConfig`, `RunResult`, …) |

**Primary** install: `npm install @wizardslabs/promptrun` (engine in `packages/core`, published as `@wizardslabs/promptrun`). **Companion**: thin Python emitter in `sdks/python` (not full parity).  
GitHub: https://github.com/WizardsLabs/promptrun
