# Targets

A **target** is the system under test. Create one with `target.http`, `target.fn`, `target.provider`, `target.agent`, or `target.mcp`, then call `ask()` or start a conversation.

## Shared surface

```ts
interface TargetHandle {
  ask(prompt: string, options?: AskOptions): Promise<TargetResponse>;
  startConversation(options?: AskOptions): ConversationHandle;
  readonly name: string;
  readonly kind: "http" | "fn" | "provider" | "agent" | "mcp";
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
  /** Multimodal images for provider/http — see Multimodal inputs */
  images?: Array<{ url?: string; base64?: string; mimeType?: string }>;
  /** Audio clip(s) for provider/http — see Audio turns */
  audio?:
    | { url?: string; base64?: string; mimeType?: string }
    | Array<{ url?: string; base64?: string; mimeType?: string }>;
}
```

`TargetResponse` includes `text`, `toolCalls`, `turns`, `latencyMs`, and `metrics` (tokens, cost). Streaming targets also set `ttftMs` (time to first token) and `streamChunks` (ordered deltas). For RAG apps, attach optional `contexts: string[]` and/or `retrieved: { id, text }[]` — see [RAG testing](./rag). For images on `ask`, see [Multimodal inputs](./multimodal). For audio clips, see [Audio turns](./audio).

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
    images: options?.images,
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
| `output` | Map response JSON → assistant text, or `{ text, contexts?, retrieved?, toolCalls? }` |
| `mockReply` | Used when fetch fails or for offline runs (same return shape as `output`) |
| `tools` | Local mocks (`mockTools({…})`); fills `toolCalls[].result` when the mapped body includes calls |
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

Each chunk also emits a `stream:chunk` timeline event for the visual runner. Tool execution (agent / `mockTools` / HTTP tools) emits `tool:call` then `tool:result`. See [`examples/streaming-chat`](https://github.com/WizardsLabs/promptrun/tree/main/examples/streaming-chat/) and [`examples/agent-tools`](https://github.com/WizardsLabs/promptrun/tree/main/examples/agent-tools/) for offline CI coverage.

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
        // RAG: also allowed — contexts / retrieved on the same object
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

OpenAI-compatible `/chat/completions` by default. Set `api` to `anthropic`, `google`, `groq`, or `azure`. See [Providers, MCP, and webhook grader](./providers-mcp).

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

Pass `images` on `ask` for vision models; content is sent as OpenAI multimodal parts. See [Multimodal inputs](./multimodal). Pass `audio` for voice turns; the provider sends `input_audio` parts for base64 clips. See [Audio turns](./audio).

## Tool mocks — `mockTools`

First-class deterministic tools for agent and HTTP targets. Prefer this over ad-hoc `target.fn` stubs when you need real tool execution (results on `toolCalls[].result` and, for agents, tool turns in history).

```ts
import { mockTools, target } from "@wizardslabs/promptrun";

const tools = mockTools({
  // Bare form: name → (args) => fixed
  lookup_order: ({ orderId }) => ({ orderId, status: "shipped" }),
  // Rich form: description + JSON-schema parameters
  create_refund: {
    description: "Open a refund",
    parameters: {
      type: "object",
      properties: { orderId: { type: "string" } },
      required: ["orderId"],
    },
    execute: ({ orderId }) => ({ ok: true, orderId }),
  },
});

// Drop-in AgentTool[] for target.agent / target.http
tools.specs; // name/description/parameters only
await tools.apply([{ name: "lookup_order", arguments: { orderId: "42" } }]);
```

| Target | Behavior |
|--------|----------|
| `target.agent({ tools })` | Model tool rounds call `execute`; results become `tool` turns |
| `target.http({ tools })` | When `output` / `mockReply` returns `{ text, toolCalls }`, each call gets a local `result` |

See [`examples/agent-tools/tests/mock-tools.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/agent-tools/tests/mock-tools.llm.ts) for an offline agent + HTTP suite.

## MCP — `target.mcp`

Spawn a stdio MCP server and run its tools through the agent loop. Offline suites pass `mockReply` and a local server. See [Providers, MCP, and webhook grader](./providers-mcp).

## Agent — `target.agent`

Provider chat with **local tool execution** (up to `maxToolRounds`, default `3`).

Each model round receives the **full conversation transcript** — prior user/assistant turns and tool results — so multi-turn and tool loops stay faithful offline and against a live provider.

```ts
const tools = mockTools({
  lookup_order: ({ orderId }) => ({ status: "shipped", orderId }),
});

const agent = target.agent({
  name: "ops-agent",
  model: "gpt-4o-mini",
  tools,
  maxToolRounds: 3,
  // Offline: return tool calls, then a final answer after tool results exist
  mockReply: (prompt, history) => {
    const hasTool = history.some((t) => t.role === "tool");
    if (!hasTool && /order/i.test(prompt)) {
      return {
        text: "",
        toolCalls: [{ name: "lookup_order", arguments: { orderId: "42" } }],
      };
    }
    return "Order 42 is shipped.";
  },
});

const response = await agent.ask("Where is order 42?");
expect(response).toCallTool("lookup_order");
expect(response).toMention("shipped");
// turns: system → user → assistant(tool_calls) → tool → assistant
```

`mockReply` may return a string **or** `{ text, toolCalls }` so CI can exercise the tool loop without an API key.

## Multi-turn conversations

```ts
const convo = support.startConversation();

const first = await convo.ask("I need a refund");
expect(first).toMention("refund");

const second = await convo.ask("It arrived late");
expect(second).turns.toBeLessThanOrEqual(8);

// Conversation-level expects: full transcript + per-turn mentions
expect(convo).toMentionInTurn(0, "refund");
await expect(convo).toSatisfy("Stays polite while helping with the refund");

console.log(convo.getTurns());
```

With `target.agent`, later `convo.ask` / tool rounds see every earlier turn (including tool results). `getTurns()` returns the accumulated transcript. Prefer `expect(convo)` when the quality criterion spans the whole dialog (not just the last reply).

### `simulateUser`

Synthesizes user turns toward a goal (optional persona). Default `maxTurns` is `4`. On HTTP targets, the loop may stop early if a reply contains `"done"` or `"resolved"`. On agent targets, each synthesized user message continues the same history.

```ts
const convo = support.startConversation();

const last = await convo.simulateUser({
  goal: "Get a refund for a late package",
  persona: "impatient customer",
  maxTurns: 2,
});

expect(last).turns.toBeLessThanOrEqual(8);
await expect(last).toAchieveGoal("Get a refund for a late package");
await expect(convo).toSatisfy("Helps resolve the refund request");
expect(convo).toMentionInTurn(1, "refund");
```

## Choosing a target

| Situation | Prefer |
|-----------|--------|
| Black-box against your staging API | `target.http` |
| Deterministic / offline tool asserts | `target.fn` or `mockTools` + agent/http |
| Hit a real model (or OpenAI-compatible proxy) | `target.provider` |
| Model + local tool execution | `target.agent` + `mockTools` |
| Dialog quality / recovery | `startConversation` + `simulateUser` |
