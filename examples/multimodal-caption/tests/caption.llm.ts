import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { suite, test, expect, target } from "@promptrun/core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixturePng = readFileSync(join(root, "fixtures/red-square.png"));
const fixtureBase64 = fixturePng.toString("base64");

/** Offline vision provider: captions when images are present. */
const vision = target.provider({
  name: "vision-caption",
  model: "gpt-4o-mini",
  mockReply: (prompt, _history, options) => {
    if (!options?.images?.length) {
      return "No image provided.";
    }
    const kinds = options.images.map((img) =>
      img.url ? "url" : img.base64 ? "base64" : "empty",
    );
    return `Caption: a small red square graphic (${kinds.join("+")}). Prompt was: ${prompt.slice(0, 80)}`;
  },
});

/** HTTP caption API — images forwarded in the JSON body; offline mock. */
const captionHttp = target.http({
  url: "http://127.0.0.1:9/api/caption",
  name: "caption-http",
  input: (prompt, options) => ({
    prompt,
    images: options?.images?.map((img) =>
      img.url
        ? { url: img.url }
        : { base64: img.base64, mimeType: img.mimeType ?? "image/png" },
    ),
  }),
  output: (res) => String(res.caption ?? res.reply ?? ""),
  mockReply: (_prompt, options) => {
    if (!options?.images?.length) return "no image";
    return "Offline HTTP caption: geometric red pixel art";
  },
});

suite("Multimodal caption (offline)", () => {
  test("provider captions fixture PNG via base64", async () => {
    const response = await vision.ask("Describe this image briefly.", {
      images: [{ base64: fixtureBase64, mimeType: "image/png" }],
    });
    expect(response).toMention("red");
    expect(response).toMention("base64");
    if (!response.turns.some((t) => (t.images?.length ?? 0) > 0)) {
      throw new Error("expected user turn to retain images");
    }
  });

  test("provider captions remote URL image", async () => {
    const response = await vision.ask("What do you see?", {
      images: [{ url: "https://cdn.example/fixtures/red-square.png" }],
    });
    expect(response).toMention("red");
    expect(response).toMention("url");
  });

  test("http target forwards images and mocks caption", async () => {
    const response = await captionHttp.ask("Caption please", {
      images: [{ base64: fixtureBase64, mimeType: "image/png" }],
    });
    expect(response).toMention("red");
    expect(response).toContain("HTTP caption");
  });

  test("ask without images stays text-only", async () => {
    const response = await vision.ask("Hello with no attachment");
    expect(response).toContain("No image provided");
  });
});
