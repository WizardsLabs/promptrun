# audio-voice example

Offline audio suite: `ask` with a tiny WAV fixture on `target.http` and `target.provider`. `mockReply` returns a spoken transcript. No live speech API.

- `expect(response).toHaveTranscriptContaining("order")`
- `await expect(response).toSatisfy("The order is on the way")`
- Run results keep an audio summary (`mimeType`, `byteLength`) and the transcript, not the raw WAV bytes

```bash
# from repo root
pnpm install
pnpm build
pnpm --filter audio-voice test
```

Fixture: `fixtures/order.wav` (short silent PCM WAV). Docs: [Audio turns](../../docs/guide/audio.md).
