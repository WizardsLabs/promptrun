# Providers, MCP, and webhook grader

Call a non-OpenAI chat API, an MCP tool server, or your own HTTP grader. Adapters use `fetch` and stdio. The published package does not add a vendor SDK.

## Provider APIs

`target.provider` still defaults to OpenAI-compatible chat. Set `api` for another shape:

```ts
const gemini = target.provider({
  api: "google",
  model: "gemini-2.0-flash",
  apiKey: process.env.GOOGLE_API_KEY,
});

const claude = target.provider({
  api: "anthropic",
  model: "claude-3-5-haiku-latest",
  apiKey: process.env.ANTHROPIC_API_KEY,
});
```

| `api` | Protocol | Key env |
|-------|----------|---------|
| `openai` (default) | `/chat/completions` | `OPENAI_API_KEY` |
| `groq` | OpenAI-compatible chat | `GROQ_API_KEY` |
| `azure` | Chat completions; pass `baseUrl` for the deployment | `AZURE_OPENAI_API_KEY` |
| `anthropic` | Messages API | `ANTHROPIC_API_KEY` |
| `google` | `generateContent` | `GOOGLE_API_KEY` or `GEMINI_API_KEY` |

Without a key, the target uses `mockReply` so CI stays offline. An HTTP error also falls back to the mock reply, matching the existing provider target.

## MCP target

`target.mcp` starts a stdio MCP server, lists its tools, and runs the same tool loop as `target.agent`.

```ts
const agent = target.mcp({
  command: "npx",
  args: ["-y", "@modelcontextprotocol/server-memory"],
  model: { provider: "openai", model: "gpt-4o-mini" },
  mockReply: (prompt) => ({
    text: "Looking that up.",
    toolCalls: [{ name: "lookup_order", arguments: { orderId: "42" } }],
  }),
});

const response = await agent.ask("Where is order 42?");
expect(response).toCallTool("lookup_order");
```

The offline example does not call `npx`. It starts `examples/providers-mcp/mcp-server.mjs`.

## Webhook grader

Send the response to a grader you already run:

```ts
await expect(response).toPassWebhook("https://grader.internal/score", {
  input: "Can I return this?",
  expected: "Refunds within 30 days with a receipt.",
});
```

PromptRun POSTs JSON `{ input, actual, expected, toolCalls }`. The grader returns `{ passed?, score?, rationale? }`. The assertion passes when `passed` is true, or when `score` is at least `threshold` (default `0.5`). A network error, non-2xx status, or non-JSON body fails the test.

## Runnable example

[`examples/providers-mcp`](https://github.com/WizardsLabs/promptrun/tree/main/examples/providers-mcp) covers a Google-shaped provider with `mockReply`, a local MCP server, and a local webhook.

```bash
pnpm --filter providers-mcp test
```
