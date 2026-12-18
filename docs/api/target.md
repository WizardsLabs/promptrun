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
| `http` | Your app’s HTTP API (`stream?: true \| "sse" \| "ndjson"`) |
| `fn` | In-process deterministic handler |
| `provider` | OpenAI-compatible chat completions (`stream?: boolean`) |
| `agent` | Provider + local tool execution |

Streaming responses set `ttftMs` and `streamChunks` on `TargetResponse`, and emit `stream:chunk` timeline events.
