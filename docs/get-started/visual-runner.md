---
title: Open the visual runner
description: promptrun open starts the engine on port 4318 and the visual runner on port 4317 so you can inspect a case timeline.
---

# Open the visual runner

The visual runner is the local UI for a run: suite tree, timeline, assertions, metrics, and a single-case rerun. It is optional. Headless CI is `npm install @wizardslabs/promptrun` and does not include this Next.js app.

## Start it

One command starts the engine API and the UI:

```bash
npx promptrun open
```

| Process | URL |
| --- | --- |
| Engine API | `http://127.0.0.1:4318/health` |
| Visual runner | `http://127.0.0.1:4317` |
| Health deep-link | `http://127.0.0.1:4317/api/health` |

When the UI is healthy, PromptRun prints that health URL and opens the runner in your browser.

| Flag | Effect |
| --- | --- |
| `--port <n>` | Engine API port. Default `4318`. |
| `--ui-port <n>` | Runner port. Default `4317`. |
| `--no-ui` | Engine only. Do not spawn `@promptrun/runner-ui`. |
| `--no-browser` | Do not open a browser after the UI is healthy. |
| `--no-watch` | Do not watch suite files. Watch is on by default. |

`PROMPTRUN_ENGINE_URL` points the UI at the engine. `promptrun open` sets it. If the UI package cannot be resolved, the CLI prints the command to start it (`pnpm --filter @promptrun/runner-ui serve` or `dev`). The engine still listens on `:4318`.

Cross-site state-changing requests are refused unless `Sec-Fetch-Site` is `same-origin` or `none`.

## What you see

- **Header.** Run status, passed / failed / flaky / pending, app cost, judge cost, combined total, and latency. A banner shows demo mode versus a live engine.
- **Suite tree.** Search, status filters, and tag filters. Jump to a failing or flaky case.
- **Case timeline.** The engine `RunResult.timeline` as a rail: input, call, stream, tool, response, assertion, metric. Assertion detail includes score, expected, actual, and the criterion.
- **Rerun.** Re-executes the selected case with `POST /api/run/:testId`, and streams progress on `GET /api/events`.

Watch mode rediscovers `*.llm.ts` and `*.llm.js` when files change, then emits `suites:reload`. Pass `--no-watch` for a frozen catalog.

If the engine is unreachable, the UI can fall back to demo mode (`NEXT_PUBLIC_DEMO` or `PROMPTRUN_DEMO`) with mock data. Rerun is disabled in demo mode.

The rest of the surface (save as test, the compare page, route tables, and the support-bot smoke) is in the [visual runner guide](/guide/visual-runner).

## Try it on the example

```bash
cd examples/support-bot
pnpm exec promptrun open --no-browser
```

Then open `http://127.0.0.1:4317`. Engine health is `http://127.0.0.1:4318/health`.
