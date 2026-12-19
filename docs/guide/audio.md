# Audio turns

PromptRun can send **audio** with `ask()` on `target.provider` and `target.http`, then assert the spoken reply with `toHaveTranscriptContaining` and `toSatisfy`. Run results and the timeline store a transcript plus an audio summary. Raw clip bytes stay on the request and are not written into the default result upload.

Images are covered in [Multimodal inputs & asserts](./multimodal).

## `AskOptions.audio`

```ts
interface AskAudio {
  url?: string;       // https://… 
  base64?: string;    // raw base64 or full data: URI
  mimeType?: string;  // for base64; default audio/wav
}

interface AskOptions {
  // …
  audio?: AskAudio | AskAudio[];
}
```

Provide at least one of `url` or `base64` per clip. The gap shape uses a single clip:

```ts
const call = target.http({
  url: "http://localhost:3000/api/voice",
  mockReply,
});

const response = await call.ask("Where is my order?", {
  audio: { base64: fixtureWav, mimeType: "audio/wav" },
});

expect(response).toHaveTranscriptContaining("order");
await expect(response).toSatisfy("The order is on the way");
```

## Targets

### `target.http`

`input(prompt, options)` receives `options.audio`. Forward the clip into your voice API body. `output` may return a string or `{ text, transcript? }`. When `transcript` is omitted and the ask included audio, PromptRun uses the assistant `text` as the transcript.

`mockReply(prompt, options?)` can branch on `options.audio` when fetch fails, so CI stays offline.

### `target.provider`

OpenAI-compatible chat requests add an `input_audio` part (`data` + `format`) for base64 clips on the current ask. URL-only clips are summarized on the turn; send base64 when the live model must hear the audio. Without an API key, `mockReply` receives `options` (including `audio`).

`target.fn` and `target.agent` also keep audio summaries on the user turn when `ask` includes `audio`.

## What gets stored

| Field | Contents |
|-------|----------|
| `response.transcript` | Spoken-reply transcript |
| `turns[].transcript` | Same transcript on the assistant turn |
| `turns[].audio` | Summaries only: `{ kind, url?, mimeType?, byteLength? }` |
| Timeline `type: "ask"` | `data.audio` summaries, no raw base64 |

`toHaveTranscriptContaining(substring)` checks `response.transcript`, then the last assistant transcript, then `response.text`.

Judges see the transcript text. PromptRun does not send raw audio bytes to the judge.

## Example

Runnable offline suite: [`examples/audio-voice`](https://github.com/WizardsLabs/promptrun/tree/main/examples/audio-voice) (tiny fixture WAV + HTTP/provider mocks). CI runs `pnpm --filter audio-voice test`.

```bash
pnpm build
pnpm --filter audio-voice test
```

Use `judge.provider: "mock"`. See [Assertions](./assertions) for the catalog row and [Targets](./targets) for `AskOptions`.
