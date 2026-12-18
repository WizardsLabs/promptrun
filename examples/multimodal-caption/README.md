# multimodal-caption example

Offline multimodal suite: `ask` with `images` (base64 fixture + URL) on `target.provider` and `target.http`. Mocks return captions; no live vision API required.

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

Fixture: `fixtures/red-square.png` (tiny PNG). Docs: [Multimodal inputs](../../docs/guide/multimodal.md).
