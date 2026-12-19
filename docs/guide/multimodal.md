# Multimodal inputs & asserts

PromptRun can send **images** with `ask()` on `target.provider` and `target.http`, then assert captions with deterministic checks, `toSatisfy("describe the image…")`, and `not.toIgnoreImage()`. Judges see an `IMAGE_SUMMARY` block (no raw pixels). Audio clips use `AskOptions.audio` — see [Audio turns](./audio).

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
expect(response).not.toIgnoreImage();
await expect(response).toSatisfy(
  "Describe the image — mention color and shape if visible",
);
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

## Multimodal asserts

| Assertion | Sync / async | What it checks |
|-----------|--------------|----------------|
| `toSatisfy("describe the image…")` | async | Judge scores the reply; when turns have `images`, PromptRun appends `IMAGES_PRESENT` + `IMAGE_SUMMARY` (same shape as the timeline) |
| `not.toIgnoreImage()` | sync | Heuristic: fail if the reply claims it cannot see / ignores the attachment. Requires images on `response.turns` |
| `toBeHelpfulAboutImage()` | async | Judge: caption describes the attachment and does not ignore it. Requires images on `response.turns` |

```ts
const response = await vision.ask("Describe the image briefly.", {
  images: [{ base64: fixturePngBase64, mimeType: "image/png" }],
});

expect(response).not.toIgnoreImage();
await expect(response).toBeHelpfulAboutImage();
await expect(response).toSatisfy(
  "Describe the image — mentions red / square / geometric shape",
);
```

- **Offline CI:** set `judge.provider: "mock"`. The mock judge boosts visual captions when `IMAGE_SUMMARY` is present and caps scores for ignore-style replies.
- **Live judges:** still text-only (summary + caption) — PromptRun does **not** send image bytes to the judge.
- Helpers: `VISION_RUBRICS`, `looksLikeIgnoresImage`, `withImageSummaryForJudge` (exported from `promptrun`).

See [Assertions](./assertions) for the catalog row, [Bias, summarization, and image helpfulness](./bias-summarization) for the named image metric, and [Judge & embeddings](./judge-embeddings) for mock behavior.

## Example

Runnable offline suite: [`examples/multimodal-caption`](https://github.com/WizardsLabs/promptrun/tree/main/examples/multimodal-caption) (tiny fixture PNG + provider/http mocks + mock-judge asserts). CI runs `pnpm --filter multimodal-caption test`.

## Out of scope (for now)

- Audio / video inputs
- Sending raw image pixels to the judge model
