import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { createProviderTarget, toOpenAiMessages } from "./provider.js";
import { createHttpTarget } from "./http.js";
import { askImageToUrl } from "./multimodal.js";
import {
  setCurrentContext,
  getCurrentContext,
  summarizeAskAudio,
  summarizeAskImages,
  type TestContext,
} from "../engine/context.js";
import type { JudgeConfig } from "../types/config.js";

const tinyPngBase64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function emptyCtx(): TestContext {
  return {
    suite: "multimodal",
    title: "ask with image",
    testId: "multimodal:ask-with-image",
    tags: [],
    assertions: [],
    judgeConfig: { provider: "mock" } satisfies JudgeConfig,
    judgeCostUsd: 0,
    timeline: [],
    steps: [],
  };
}

describe("multimodal ask images", () => {
  beforeEach(() => {
    setCurrentContext(emptyCtx());
  });
  afterEach(() => {
    setCurrentContext(null);
  });

  it("askImageToUrl builds data URIs and passes through urls", () => {
    expect(askImageToUrl({ url: "https://example.com/a.png" })).toBe(
      "https://example.com/a.png",
    );
    expect(askImageToUrl({ base64: tinyPngBase64, mimeType: "image/png" })).toBe(
      `data:image/png;base64,${tinyPngBase64}`,
    );
    expect(
      askImageToUrl({ base64: `data:image/jpeg;base64,${tinyPngBase64}` }),
    ).toBe(`data:image/jpeg;base64,${tinyPngBase64}`);
  });

  it("toOpenAiMessages emits image_url content parts", () => {
    const msgs = toOpenAiMessages([
      {
        role: "user",
        content: "Caption this",
        images: [{ base64: tinyPngBase64, mimeType: "image/png" }],
      },
    ]);
    expect(msgs).toEqual([
      {
        role: "user",
        content: [
          { type: "text", text: "Caption this" },
          {
            type: "image_url",
            image_url: { url: `data:image/png;base64,${tinyPngBase64}` },
          },
        ],
      },
    ]);
  });

  it("provider ask records timeline ask event and mock sees images", async () => {
    const provider = createProviderTarget({
      name: "vision-mock",
      mockReply: (prompt, _history, options) => {
        if (options?.images?.length) {
          return `Saw ${options.images.length} image(s) for: ${prompt}`;
        }
        return "no image";
      },
    });

    const response = await provider.ask("Describe this.", {
      images: [{ base64: tinyPngBase64 }],
    });
    expect(response.text).toContain("Saw 1 image");
    expect(response.turns[0]?.images?.length).toBe(1);

    const ctx = getCurrentContext();
    const askEvents = ctx?.timeline.filter((e) => e.type === "ask") ?? [];
    expect(askEvents).toHaveLength(1);
    expect(askEvents[0]?.data).toEqual({
      images: summarizeAskImages([{ base64: tinyPngBase64 }]),
    });
  });

  it("http ask passes images into input and records timeline", async () => {
    let seenImages: unknown;
    const http = createHttpTarget({
      url: "http://127.0.0.1:9/caption",
      input: (prompt, options) => {
        seenImages = options?.images;
        return { prompt, images: options?.images };
      },
      output: (res) => String(res.caption ?? ""),
      mockReply: (_prompt, options) =>
        options?.images?.length
          ? "Offline caption for uploaded image"
          : "no image",
    });

    const response = await http.ask("What is in the picture?", {
      images: [{ url: "https://cdn.example/fixture.png" }],
    });
    expect(response.text).toContain("Offline caption");
    expect(seenImages).toEqual([{ url: "https://cdn.example/fixture.png" }]);
    expect(response.turns.some((t) => t.images?.length)).toBe(true);

    const askEvents =
      getCurrentContext()?.timeline.filter((e) => e.type === "ask") ?? [];
    expect(askEvents).toHaveLength(1);
    expect(askEvents[0]?.data).toEqual({
      images: [{ kind: "url", url: "https://cdn.example/fixture.png" }],
    });
  });

  it("http ask stores an audio summary and transcript, not raw bytes", async () => {
    const wav = Buffer.from("RIFF").toString("base64");
    const http = createHttpTarget({
      url: "http://127.0.0.1:9/voice",
      input: (prompt, options) => ({ prompt, audio: options?.audio }),
      output: (res) => String(res.reply ?? ""),
      mockReply: (_prompt, options) =>
        options?.audio
          ? "Your order ORD-42 is on the way."
          : "no audio",
    });

    const response = await http.ask("Where is my order?", {
      audio: { base64: wav, mimeType: "audio/wav" },
    });
    expect(response.transcript).toContain("order");
    expect(response.turns[0]?.audio).toEqual(
      summarizeAskAudio({ base64: wav, mimeType: "audio/wav" }),
    );
    expect(JSON.stringify(response.turns)).not.toContain(wav);

    const askEvents =
      getCurrentContext()?.timeline.filter((e) => e.type === "ask") ?? [];
    expect(askEvents).toHaveLength(1);
    expect(askEvents[0]?.data).toEqual({
      audio: summarizeAskAudio({ base64: wav, mimeType: "audio/wav" }),
    });
    expect(JSON.stringify(askEvents[0]?.data)).not.toContain(wav);
  });

  it("provider ask sends input_audio and records an audio summary", async () => {
    const wav = Buffer.from("RIFF").toString("base64");
    const { toOpenAiMessages } = await import("./provider.js");
    const msgs = toOpenAiMessages(
      [
        {
          role: "user",
          content: "Where is my order?",
          audio: summarizeAskAudio({ base64: wav, mimeType: "audio/wav" }),
        },
      ],
      { audio: { base64: wav, mimeType: "audio/wav" } },
    );
    expect(msgs[0]).toEqual({
      role: "user",
      content: [
        { type: "text", text: "Where is my order?" },
        { type: "input_audio", input_audio: { data: wav, format: "wav" } },
      ],
    });

    const provider = createProviderTarget({
      mockReply: (prompt, _history, options) =>
        options?.audio ? `Heard audio for: ${prompt}` : "no audio",
    });
    const response = await provider.ask("Where is my order?", {
      audio: { base64: wav, mimeType: "audio/wav" },
    });
    expect(response.text).toContain("Heard audio");
    expect(response.transcript).toContain("order");
    expect(response.turns[0]?.audio?.[0]?.kind).toBe("base64");
    expect(JSON.stringify(response.turns[0]?.audio)).not.toContain(wav);
  });

  it("provider ask without images does not record ask timeline", async () => {
    const provider = createProviderTarget({
      mockReply: () => "plain",
    });
    await provider.ask("hello");
    expect(getCurrentContext()?.timeline.filter((e) => e.type === "ask")).toEqual(
      [],
    );
  });
});
