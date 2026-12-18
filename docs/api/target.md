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
| `agent` | Provider + local tool execution |
