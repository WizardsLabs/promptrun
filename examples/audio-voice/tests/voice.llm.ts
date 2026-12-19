/**
 * Offline audio-turn suite.
 * Docs: https://github.com/WizardsLabs/promptrun/blob/main/docs/guide/audio.md
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { suite, test, expect, target } from "@promptrun/core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtureWav = readFileSync(join(root, "fixtures/order.wav")).toString(
  "base64",
);

const call = target.http({
  name: "voice-order",
  url: "http://127.0.0.1:9/api/voice",
  input: (prompt, options) => ({
    prompt,
    audio: options?.audio,
  }),
  output: (res) => String(res.reply ?? res.transcript ?? ""),
  mockReply: (prompt, options) => {
    if (!options?.audio) return "No audio provided.";
    return {
      text: "Your order is on the way and should arrive tomorrow.",
      transcript: "Your order is on the way and should arrive tomorrow.",
    };
  },
});

const voice = target.provider({
  name: "voice-provider",
  model: "gpt-4o-mini",
  mockReply: (prompt, _history, options) => {
    if (!options?.audio) return "No audio provided.";
    return `Spoken reply: I heard your question about the order. ${prompt}`;
  },
});

suite("Audio voice turns (offline)", () => {
  test("http target answers an order question from a WAV clip", async () => {
    const response = await call.ask("Where is my order?", {
      audio: { base64: fixtureWav, mimeType: "audio/wav" },
    });
    expect(response).toHaveTranscriptContaining("order");
    if (response.turns[0]?.audio?.[0]?.kind !== "base64") {
      throw new Error("expected an audio summary on the user turn");
    }
    if (JSON.stringify(response.turns).includes(fixtureWav)) {
      throw new Error("raw audio bytes must not be stored on turns");
    }
    await expect(response).toSatisfy("The order is on the way");
  });

  test("provider mock sees the audio clip", async () => {
    const response = await voice.ask("Where is my order?", {
      audio: { base64: fixtureWav, mimeType: "audio/wav" },
    });
    expect(response).toHaveTranscriptContaining("order");
    expect(response).toMention("order");
  });

  test("ask without audio stays text-only", async () => {
    const response = await call.ask("Hello with no clip");
    expect(response).toContain("No audio provided");
  });
});
