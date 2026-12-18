# Introduction

PromptRun is an open-source testing framework for LLM applications and agents. Think of it as **Cypress for LLMs**: you write suites against a real target, assert on behavior, and inspect results in a local visual runner.

## The problem

LLM apps fail differently from classic web apps:

- Outputs are non-deterministic — the same prompt can produce different wording.
- “Correct” is often semantic, not string-equal.
- Agents call tools, hold multi-turn state, and spend tokens and money.
- Leaks (PII, system prompts) and refusals need first-class checks.

Unit tests and Playwright alone don’t cover this surface well. PromptRun does.

## Who it’s for

Primarily **QA engineers** and developers who own quality for chatbots, RAG apps, support agents, and tool-using agents. If you already write Cypress or Playwright specs, PromptRun’s `suite` / `test` / `expect` style should feel familiar.

## How it differs

| Concern | PromptRun |
|---------|-----------|
| Where it runs | Local process in **your** network |
| What you target | HTTP APIs, in-process functions, OpenAI-compatible providers, tool agents |
| Assertions | Deterministic, embedding similarity, LLM judge |
| Debugging | Visual runner with timeline, metrics, and repeat cards |
| CI | Reporters + optional cloud upload (`--record`) |
| Telemetry | **None** — no analytics SDK, no opt-out phone-home |

PromptRun does **not** require a hosted service to run tests. The optional [cloud](https://github.com/WizardsLabs/promptrun-cloud) product adds history, dashboards, and release gates when you need them.

Network traffic only happens for targets, judges, and optional `--record` you configure. See [Privacy & telemetry](./privacy).

## Layout & roles

| Role | Where | Meaning |
|------|-------|---------|
| **Primary** | `packages/*` (TypeScript) | Full framework — suites, targets, asserts, CLI, visual runner |
| **Companion** | `sdks/python` | Thin Python SDK / RunResult emitter — **not** full parity |

### Primary packages (TypeScript)

| Package | Role | Consumer install |
|---------|------|------------------|
| `@promptrun/core` | Engine: `suite`, `test`, `expect`, `target`, judges, metrics | **Required** (runtime dep: `zod` only) |
| `@promptrun/cli` | `promptrun init \| run \| open \| upload` | **Required** for CLI |
| `@promptrun/reporters` | JUnit, JSON, Markdown, HTML | **Required** for reports |
| `@promptrun/runner-ui` | Local visual runner (Next.js) | **Optional** — skip in CI |

Provider SDKs are **not** PromptRun dependencies — see [Lean install](./getting-started#lean-install--optional-packages). Companion details: [Python companion SDK](./python-sdk).

## Next steps

- [How it works](./how-it-works) — architecture at a glance
- [Getting started](./getting-started) — install and first test
- [Privacy & telemetry](./privacy) — zero silent egress, airgap CI
