# target

Guides: [Targets](/guide/targets)

```ts
import { target } from "@promptrun/core";

target.http(options: HttpTargetOptions): TargetHandle
target.fn(options: FnTargetOptions): TargetHandle
target.provider(options: ProviderTargetOptions): TargetHandle
target.agent(options: AgentTargetOptions): TargetHandle
```

```ts
handle.ask(prompt, options?): Promise<TargetResponse>
handle.startConversation(options?): ConversationHandle

conversation.ask(prompt, options?)
conversation.simulateUser({ goal, persona?, maxTurns? })
conversation.getTurns()
```

| Factory | Use |
|---------|-----|
| `http` | Your app’s HTTP API |
| `fn` | In-process deterministic handler |
| `provider` | OpenAI-compatible chat completions |
| `agent` | Provider + local tool execution with full multi-turn / tool history |

## `target.agent`

```ts
target.agent({
  name?: string
  model?: string
  apiKey?: string
  baseUrl?: string
  system?: string
  tools: Array<{
    name: string
    description?: string
    parameters?: Record<string, unknown>
    execute: (args) => unknown | Promise<unknown>
  }>
  maxToolRounds?: number // default 3
  mockReply?: (
    prompt: string,
    history: ConversationTurn[],
  ) => string | { text: string; toolCalls?: ToolCall[] }
}): TargetHandle
```

Behavior:

- Each completion is sent with the **full transcript** (`system` / `user` / `assistant` / `tool` turns), including prior conversation asks and tool results from earlier rounds.
- When the model returns tool calls, matching `tools[].execute` runs locally; results are appended as `tool` turns and the next round sees them.
- `startConversation().ask` and `simulateUser` reuse the same growing history.
- Without an API key (or on HTTP errors), `mockReply` drives the loop offline — return `{ text, toolCalls }` to exercise tools in CI.

## `AskOptions.messages`

Advanced: pass a full `ConversationTurn[]` transcript on `ask` so the provider uses that list as the chat `messages` body instead of building a one-shot `[system?, user(prompt)]` request. `target.agent` sets this internally each round.
