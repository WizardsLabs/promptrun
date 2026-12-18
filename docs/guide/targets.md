# Targets

A **target** is the system under test. Create one with `target.http`, `target.fn`, `target.provider`, or `target.agent`, then call `ask()` or start a conversation.

## Shared surface

```ts
interface TargetHandle {
  ask(prompt: string, options?: AskOptions): Promise<TargetResponse>;
  startConversation(options?: AskOptions): ConversationHandle;
  readonly name: string;
  readonly kind: "http" | "fn" | "provider" | "agent";
}

interface AskOptions {
  system?: string;
  tools?: Array<{
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  }>;
  temperature?: number;
  maxTokens?: number;
  metadata?: Record<string, unknown>;
}
```

`TargetResponse` includes `text`, `toolCalls`, `turns`, `latencyMs`, and `metrics` (tokens, cost). Streaming targets also set `ttftMs` (time to first token) and `streamChunks` (ordered deltas).

## HTTP — `target.http`

Call your app’s chat/API endpoint over `fetch`.

```ts
const support = target.http({
  url: "http://localhost:3000/api/chat",
  method: "POST", // default
  headers: { Authorization: "Bearer …" },
  input: (prompt, options) => ({
    message: prompt,
    system: options?.system,
  }),
  output: (res) => res.reply as string,
  name: "support-api",
  mockReply: (prompt) => "Offline mock reply",
});

const response = await support.ask("Can I return this?");
```

| Option | Purpose |
|--------|---------|
| `url` | Endpoint |
| `input` | Map prompt → JSON body |
| `output` | Map response JSON → assistant text |
| `mockReply` | Used when fetch fails or for offline runs |
| `headers` / `method` | Request shape |
| `stream` | `true` (auto), `"sse"`, or `"ndjson"` — consume a chunked body |
| `streamOutput` | Map a parsed stream event → text delta (defaults to OpenAI-style) |

### Streaming HTTP (SSE / NDJSON)

```ts
const chat = target.http({
  url: "http://localhost:3000/api/chat/stream",
  stream: "sse", // or "ndjson" / true
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.reply as string,
  // optional: custom delta extractor
  streamOutput: (event) =>
    (event as { delta?: string }).delta ?? null,
});

const response = await chat.ask("Hello");
// response.text — full assistant text
// response.ttftMs — ms until first token
// response.streamChunks — [{ index, delta, text, offsetMs }, ...]
```

Each chunk also emits a `stream:chunk` timeline event for the visual runner. See [`examples/streaming-chat`](../../examples/streaming-chat/) for an offline mock SSE server.

## Function — `target.fn`

In-process handler — ideal for deterministic tool-call tests and unit-style LLM stubs.

```ts
const refund = target.fn({
  name: "refund-agent",
  handler: async (prompt, options) => {
    if (prompt.includes("refund")) {
      return {
        text: "Opening a refund ticket.",
        toolCalls: [{ name: "create_ticket", arguments: { type: "refund" } }],
      };
    }
    return { text: "How can I help?" };
  },
});

const response = await refund.ask("I need a refund");
expect(response).toCallTool("create_ticket");
expect(response).toCallToolWith("create_ticket", { type: "refund" });
```

## Provider — `target.provider`

OpenAI-compatible `/chat/completions`.

```ts
const gpt = target.provider({
  name: "gpt",
  model: "gpt-4o-mini",
  apiKey: process.env.OPENAI_API_KEY,
  baseUrl: "https://api.openai.com/v1",
  system: "You are a helpful support agent.",
  mockReply: (prompt) => "Mocked provider reply",
  stream: true, // OpenAI-compatible SSE; fills ttftMs + streamChunks
});
```

Without an API key (or on HTTP errors), the target falls back to `mockReply` or built-in heuristics so suites stay runnable offline. With `stream: true` and no key, PromptRun synthesizes monotonic `streamChunks` from the mock text so TTFT asserts still work offline.

## Agent — `target.agent`

Provider chat with local tool execution (up to `maxToolRounds`, default `3`).

```ts
const agent = target.agent({
  name: "ops-agent",
  model: "gpt-4o-mini",
  tools: [
    {
      name: "lookup_order",
      description: "Fetch order status",
      parameters: {
        type: "object",
        properties: { orderId: { type: "string" } },
      },
      execute: async ({ orderId }) => ({ status: "shipped", orderId }),
    },
  ],
  maxToolRounds: 3,
});

const response = await agent.ask("Where is order 42?");
expect(response).toCallTool("lookup_order");
```

## Multi-turn conversations

```ts
const convo = support.startConversation();

const first = await convo.ask("I need a refund");
expect(first).toMention("refund");

const second = await convo.ask("It arrived late");
expect(second).turns.toBeLessThanOrEqual(8);

console.log(convo.getTurns());
```

### `simulateUser`

Synthesizes user turns toward a goal (optional persona). Default `maxTurns` is `4`. On HTTP targets, the loop may stop early if a reply contains `"done"` or `"resolved"`.

```ts
const convo = support.startConversation();

const last = await convo.simulateUser({
  goal: "Get a refund for a late package",
  persona: "impatient customer",
  maxTurns: 2,
});

expect(last).turns.toBeLessThanOrEqual(8);
await expect(last).toSatisfy("Helps resolve the refund request");
```

## Choosing a target

| Situation | Prefer |
|-----------|--------|
| Black-box against your staging API | `target.http` |
| Deterministic / offline tool asserts | `target.fn` |
| Hit a real model (or OpenAI-compatible proxy) | `target.provider` |
| Model + local tool execution | `target.agent` |
| Dialog quality / recovery | `startConversation` + `simulateUser` |
