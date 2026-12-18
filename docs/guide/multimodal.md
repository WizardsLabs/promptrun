# Multimodal inputs

PromptRun can send **images** with `ask()` on `target.provider` and `target.http`. Audio and vision-judge rubrics are deferred.

## `AskOptions.images`

```ts
interface AskImage {
  url?: string;       // https://… or data: URI
  base64?: string;    // raw base64 or full data: URI
  mimeType?: string;  // for base64; default image/png
}

interface AskOptions {
  // …
  images?: AskImage[];
}
```

Provide at least one of `url` or `base64` per entry.

```ts
const vision = target.provider({
  model: "gpt-4o-mini",
  mockReply: (prompt, _history, options) =>
    options?.images?.length
      ? "A tiny red square on a transparent background."
      : "No image provided.",
});

const response = await vision.ask("Describe this image.", {
  images: [{ base64: fixturePngBase64, mimeType: "image/png" }],
});

expect(response).toMention("red");
```

## Provider

OpenAI-compatible `/chat/completions`: user content becomes a multimodal array (`text` + `image_url` parts). Without an API key, `mockReply` receives `options` (including `images`) so offline suites stay deterministic.

## HTTP

`input(prompt, options)` already receives ask options — forward `options?.images` into your API body. `mockReply(prompt, options?)` can branch on images when fetch fails.

```ts
const captionApi = target.http({
  url: "http://localhost:3000/api/caption",
  input: (prompt, options) => ({
    prompt,
    images: options?.images,
  }),
  output: (res) => res.caption as string,
  mockReply: (_prompt, options) =>
    options?.images?.length
      ? "Offline caption for uploaded image"
      : "no image",
});
```

## Timeline

When a test is running and `ask` includes `images`, the engine records a timeline event:

| Field | Value |
|-------|--------|
| `type` | `"ask"` |
| `message` | Prompt (truncated) |
| `data.images` | Summaries only — `url` kept; base64 becomes `{ kind: "base64", mimeType, byteLength }` (no raw payload) |

Reporters and the visual runner can surface these events without bloating RunResult JSON.

## Example

Runnable offline suite: [`examples/multimodal-caption`](https://github.com/WizardsLabs/promptrun/tree/main/examples/multimodal-caption) (tiny fixture PNG + provider/http mocks).

## Out of scope (for now)

- Audio / video inputs
- Vision-specific judge helpers (`not.toIgnoreImage`, etc.) — see gap plan **D4**
