# target

Guides: [Targets](/guide/targets)

```ts
import { target, mockTools } from "@wizardslabs/promptrun";
// also: createHttpTarget, createFnTarget, createProviderTarget, createAgentTarget,
//       createMcpTarget, applyToolResults
```

## Factories

```ts
target.http(options: HttpTargetOptions): TargetHandle
target.fn(options: FnTargetOptions): TargetHandle
target.provider(options?: ProviderTargetOptions): TargetHandle
target.agent(options: AgentTargetOptions): TargetHandle
target.mcp(options: McpTargetOptions): TargetHandle
```

| Factory | `kind` | Use |
|---------|--------|-----|
| `http` | `"http"` | Your app’s HTTP API via `fetch` |
| `fn` | `"fn"` | In-process deterministic handler |
| `provider` | `"provider"` | OpenAI-compatible chat completions |
| `agent` | `"agent"` | Provider + local tool execution with full multi-turn / tool history |
| `mcp` | `"mcp"` | Stdio MCP server; tools run in the agent loop |

### `mockTools`

```ts
mockTools(defs: Record<string, MockToolDefinition>): MockTools
```

`MockToolDefinition` is either `(args) => fixed` or `{ description?, parameters?, execute }`.

Returns an `AgentTool[]` (plus `.specs`, `.apply(calls)`, `.get(name)`) for `target.agent` / `target.http`. Prefer this over ad-hoc `target.fn` stubs when you need real tool results offline.

Example: [`examples/agent-tools/tests/mock-tools.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/agent-tools/tests/mock-tools.llm.ts).

### `HttpTargetOptions`

| Field | Type | Notes |
|-------|------|-------|
| `url` | `string` | Required endpoint |
| `input` | `(prompt, options?) => unknown` | Map prompt → JSON body |
| `output` | `(res) => string \| { text, contexts?, retrieved?, toolCalls?, transcript? }` | Map JSON → assistant text (+ optional RAG / tools / transcript) |
| `method` | `string` | Default `"POST"` |
| `headers` | `Record<string, string>` | Optional |
| `name` | `string` | Default `` `http:${url}` `` |
| `mockReply` | `(prompt, options?) => string \| { text, contexts?, retrieved?, toolCalls?, transcript? }` | Used when fetch fails / offline; `options.images` and `options.audio` available |
| `tools` | `AgentTool[]` | Prefer `mockTools({…})`; fills `toolCalls[].result` when mapped output includes calls |
| `stream` | `true \| "sse" \| "ndjson"` | Consume SSE/NDJSON; fills `ttftMs` + `streamChunks` |
| `streamOutput` | `(event) => string \| null` | Optional delta extractor (OpenAI-style default) |

### `FnTargetOptions`

| Field | Type | Notes |
|-------|------|-------|
| `handler` | `(prompt, options?) => string \| { text, toolCalls?, raw?, contexts?, retrieved? }` | Sync or async |
| `name` | `string` | Default `"fn"` |

`options` may include `history` when called from a conversation.

### `ProviderTargetOptions`

| Field | Type | Notes |
|-------|------|-------|
| `name` | `string` | Default `"provider"` |
| `api` | `"openai" \| "anthropic" \| "google" \| "groq" \| "azure"` | Default `"openai"` |
| `model` | `string` | Default depends on `api` |
| `apiKey` / `baseUrl` | `string` | Key and base URL for that API |
| `system` | `string` | Default system message |
| `mockReply` | `(prompt, history, options?) => string \| { text, toolCalls? }` | Offline / error fallback; object form drives tool loops; `options.images` for vision mocks |
| `stream` | `boolean` | OpenAI-compatible SSE; offline mock synthesizes chunks |

### `AgentTargetOptions`

Extends `ProviderTargetOptions` with:

| Field | Type | Notes |
|-------|------|-------|
| `tools` | `AgentTool[]` | Required; prefer `mockTools({ name: () => fixed })` |
| `maxToolRounds` | `number` | Default `3` |

Behavior:

- Each completion is sent with the **full transcript** (`system` / `user` / `assistant` / `tool` turns), including prior conversation asks and tool results from earlier rounds.
- When the model returns tool calls, matching `tools[].execute` runs locally; results are appended as `tool` turns and the next round sees them.
- `startConversation().ask` and `simulateUser` reuse the same growing history.
- Without an API key (or on HTTP errors), `mockReply` drives the loop offline — return `{ text, toolCalls }` to exercise tools in CI.

### `McpTargetOptions`

| Field | Type | Notes |
|-------|------|-------|
| `command` / `args` | `string` / `string[]` | Stdio MCP server process |
| `model` | `{ provider?, model?, apiKey?, baseUrl? }` | Chat model used for the tool loop |
| `mockReply` | same as provider | Offline tool loop |
| `maxToolRounds` | `number` | Default `3` |

## Shared handle

```ts
interface TargetHandle {
  ask(prompt: string, options?: AskOptions): Promise<TargetResponse>;
  startConversation(options?: AskOptions): ConversationHandle;
  readonly name: string;
  readonly kind: "http" | "fn" | "provider" | "agent" | "mcp";
}

interface AskImage {
  url?: string;
  base64?: string;
  mimeType?: string; // default image/png for base64
}

interface AskAudio {
  url?: string;
  base64?: string;
  mimeType?: string; // default audio/wav for base64
}

interface AskOptions {
  system?: string;
  tools?: Array<{ name: string; description?: string; parameters?: Record<string, unknown> }>;
  temperature?: number;
  maxTokens?: number;
  metadata?: Record<string, unknown>;
  /** Full chat transcript; when set, used as the provider `messages` body. */
  messages?: ConversationTurn[];
  /** Multimodal images (provider / http). */
  images?: AskImage[];
  /** Audio clip or clips (provider / http). Results store summaries, not raw bytes. */
  audio?: AskAudio | AskAudio[];
}

interface TargetResponse {
  text: string;
  raw?: unknown;
  metrics: Metrics;
  toolCalls: ToolCall[];
  turns: ConversationTurn[];
  latencyMs: number;
  /** Streaming targets only */
  ttftMs?: number;
  streamChunks?: StreamChunk[];
  /** RAG passages (optional) */
  contexts?: string[];
  /** RAG chunks with ids (optional) */
  retrieved?: Array<{ id: string; text: string }>;
  /** Spoken-reply transcript when the ask included audio */
  transcript?: string;
}
```

`AskOptions.messages` is advanced: pass a full `ConversationTurn[]` so the provider uses that list instead of building a one-shot `[system?, user(prompt)]` request. `target.agent` sets this internally each round.

Streaming responses also emit `stream:chunk` timeline events. Example: [`examples/streaming-chat`](https://github.com/WizardsLabs/promptrun/tree/main/examples/streaming-chat).

See [RAG testing](/guide/rag) for attaching contexts from `fn` / `http` mappers. See [Multimodal inputs](/guide/multimodal) for `images` on `ask` (timeline `type: "ask"`). See [Audio turns](/guide/audio) for `audio` on `ask`.

Example: [`examples/multimodal-caption`](https://github.com/WizardsLabs/promptrun/tree/main/examples/multimodal-caption).

## Conversations

```ts
const convo = handle.startConversation(options?);

await convo.ask(prompt, options?)
await convo.simulateUser({ goal, persona?, maxTurns? })
convo.getTurns()

// Conversation-level expects (full transcript)
expect(convo).toMentionInTurn(0, "refund")
await expect(convo).toSatisfy("Stays polite while resolving the refund")
```

| Method | Role |
|--------|------|
| `ask` | User turn; keeps history |
| `simulateUser` | Mock “user” loop toward `goal` (capped by `maxTurns`) |
| `getTurns` | Full `ConversationTurn[]` so far |

Pass `convo` to `expect` to judge the whole transcript (`formatTranscript`). See [expect](./expect) and [`examples/agent-tools/tests/conversation-expects.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/agent-tools/tests/conversation-expects.llm.ts).
