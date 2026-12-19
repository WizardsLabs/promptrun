# multimodal-caption example

Offline multimodal suite: `ask` with `images` (base64 fixture + URL) on `target.provider` and `target.http`. Mocks return captions; no live vision API required.

Also covers **D4 multimodal asserts** with `judge.provider: "mock"`:

- `await expect(response).toSatisfy("Describe the image…")`
- `expect(response).not.toIgnoreImage()`
- `await expect(response).toBeHelpfulAboutImage()`
- Negative path: blind mock that ignores attachments

```bash
# from repo root
pnpm install
pnpm build
pnpm --filter multimodal-caption test
```

Or:

```bash
cd examples/multimodal-caption
pnpm exec promptrun run
```

Fixture: `fixtures/red-square.png` (tiny PNG). Docs: [Multimodal inputs & asserts](../../docs/guide/multimodal.md).
