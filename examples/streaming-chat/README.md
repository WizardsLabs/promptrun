# Streaming chat example

Offline demo for **D1+D2**: streaming HTTP/provider targets (SSE + NDJSON) with `ttftMs` and stream assertions.

## What it shows

- In-process mock SSE / NDJSON chat server (`mock-sse-server.ts`) — no egress
- `target.http({ stream: "sse" | "ndjson" })` consuming chunked responses
- `target.provider({ stream: true })` offline chunk synthesis via `mockReply`
- Assertions: `toHaveTTFTBelow`, `toStreamMonotonically`

## Run

From the monorepo root (after `pnpm install` + `pnpm build`):

```bash
pnpm --filter streaming-chat test
```

Or:

```bash
cd examples/streaming-chat
pnpm test
```

## Key APIs

```ts
const chat = target.http({
  url: "http://127.0.0.1:PORT/v1/chat",
  stream: "sse",
  input: (prompt) => ({ message: prompt }),
  output: (res) => res.text ?? "",
});

const response = await chat.ask("Can I return this?");
expect(response).toHaveTTFTBelow(2000);
expect(response).toStreamMonotonically();
```

See the [Targets](../../docs/guide/targets.md) and [Assertions](../../docs/guide/assertions.md) guides.
