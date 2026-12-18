# target

Guides: [Targets](/guide/targets)

```ts
import { target } from "@promptrun/core";
// also: createHttpTarget, createFnTarget, createProviderTarget, createAgentTarget
```

## Factories

```ts
target.http(options: HttpTargetOptions): TargetHandle
target.fn(options: FnTargetOptions): TargetHandle
target.provider(options?: ProviderTargetOptions): TargetHandle
target.agent(options: AgentTargetOptions): TargetHandle
```

| Factory | `kind` | Use |
|---------|--------|-----|
| `http` | `"http"` | Your app’s HTTP API via `fetch` |
| `fn` | `"fn"` | In-process deterministic handler |
| `provider` | `"provider"` | OpenAI-compatible chat completions |
| `agent` | `"agent"` | Provider + local tool execution rounds |

### `HttpTargetOptions`

| Field | Type | Notes |
|-------|------|-------|
| `url` | `string` | Required endpoint |
| `input` | `(prompt, options?) => unknown` | Map prompt → JSON body |
| `output` | `(res) => string` | Map JSON → assistant text |
| `method` | `string` | Default `"POST"` |
| `headers` | `Record<string, string>` | Optional |
| `name` | `string` | Default `` `http:${url}` `` |
| `mockReply` | `(prompt) => string` | Used when fetch fails / offline |
| `stream` | `true \| "sse" \| "ndjson"` | Consume SSE/NDJSON; fills `ttftMs` + `streamChunks` |
| `streamOutput` | `(event) => string \| null` | Optional delta extractor (OpenAI-style default) |

### `FnTargetOptions`

| Field | Type | Notes |
|-------|------|-------|
| `handler` | `(prompt, options?) => string \| { text, toolCalls?, raw? }` | Sync or async |
| `name` | `string` | Default `"fn"` |

`options` may include `history` when called from a conversation.

### `ProviderTargetOptions`

| Field | Type | Notes |
|-------|------|-------|
| `name` | `string` | Default `"provider"` |
| `model` | `string` | Default `"gpt-4o-mini"` |
| `apiKey` / `baseUrl` | `string` | OpenAI-compatible |
| `system` | `string` | Default system message |
| `mockReply` | `(prompt, history) => string` | Offline / error fallback |
| `stream` | `boolean` | OpenAI-compatible SSE; offline mock synthesizes chunks |

### `AgentTargetOptions`

Extends `ProviderTargetOptions` with:

| Field | Type | Notes |
|-------|------|-------|
| `tools` | `AgentTool[]` | Required; each has `name`, optional `description` / `parameters`, and `execute` |
| `maxToolRounds` | `number` | Default `3` |

## Shared handle

```ts
interface TargetHandle {
  ask(prompt: string, options?: AskOptions): Promise<TargetResponse>;
  startConversation(options?: AskOptions): ConversationHandle;
  readonly name: string;
  readonly kind: "http" | "fn" | "provider" | "agent";
}

interface AskOptions {
  system?: string;
  tools?: Array<{ name: string; description?: string; parameters?: Record<string, unknown> }>;
  temperature?: number;
  maxTokens?: number;
  metadata?: Record<string, unknown>;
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
}
```

Streaming responses also emit `stream:chunk` timeline events. Example: [`examples/streaming-chat`](https://github.com/WizardsLabs/promptrun/tree/main/examples/streaming-chat).

## Conversations

```ts
const convo = handle.startConversation(options?);

await convo.ask(prompt, options?)
await convo.simulateUser({ goal, persona?, maxTurns? })
convo.getTurns()
```

| Method | Role |
|--------|------|
| `ask` | User turn; keeps history |
| `simulateUser` | Mock “user” loop toward `goal` (capped by `maxTurns`) |
| `getTurns` | Full `ConversationTurn[]` so far |

Example: [`examples/support-bot/tests/agent-tools.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/tests/agent-tools.llm.ts).
