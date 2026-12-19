import type {
  AskAudio,
  AskImage,
  ConversationTurn,
} from "../types/run-result.js";
import type { AskOptions, TargetResponse } from "../types/target.js";
import {
  normalizeAskAudio,
  summarizeAskAudio,
} from "../engine/context.js";

/** Resolve an AskImage to an OpenAI-compatible image URL (http(s) or data URI). */
export function askImageToUrl(image: AskImage): string | undefined {
  if (image.url) return image.url;
  if (!image.base64) return undefined;
  if (image.base64.startsWith("data:")) return image.base64;
  const mime = image.mimeType ?? "image/png";
  return `data:${mime};base64,${image.base64}`;
}

/**
 * Attach `options.images` to the last user turn (or leave messages unchanged).
 * Used when `ask` is called with both `messages` and `images`.
 */
export function withAskImages(
  messages: ConversationTurn[],
  images?: AskImage[],
): ConversationTurn[] {
  if (!images?.length) return messages;
  const out = messages.map((m) => ({ ...m }));
  for (let i = out.length - 1; i >= 0; i--) {
    const turn = out[i];
    if (turn?.role === "user") {
      out[i] = {
        ...turn,
        images: [...(turn.images ?? []), ...images],
      };
      return out;
    }
  }
  return out;
}

/** Attach audio summaries to the last user turn. Raw bytes are not copied. */
export function withAskAudio(
  messages: ConversationTurn[],
  audio?: AskAudio | AskAudio[],
): ConversationTurn[] {
  const clips = normalizeAskAudio(audio);
  if (!clips.length) return messages;
  const out = messages.map((m) => ({ ...m }));
  for (let i = out.length - 1; i >= 0; i--) {
    const turn = out[i];
    if (turn?.role === "user") {
      out[i] = {
        ...turn,
        audio: [...(turn.audio ?? []), ...summarizeAskAudio(clips)],
      };
      return out;
    }
  }
  return out;
}

/**
 * When the ask included audio, store a transcript and keep only audio summaries
 * on the turns. `transcript` defaults to the assistant text.
 */
export function attachAudioTranscript(
  response: TargetResponse,
  options?: AskOptions,
  transcript?: string,
): TargetResponse {
  const clips = normalizeAskAudio(options?.audio);
  const spoken = transcript ?? response.transcript;
  if (!clips.length && !spoken) return response;
  const text = spoken ?? response.text;
  const turns = response.turns.map((turn, index, all) => {
    const isLastAssistant =
      turn.role === "assistant" &&
      all.slice(index + 1).every((later) => later.role !== "assistant");
    if (!isLastAssistant) return turn;
    return { ...turn, transcript: text };
  });
  return { ...response, transcript: text, turns };
}

/** Build a user ConversationTurn from prompt + optional ask images / audio. */
export function userTurn(
  prompt: string,
  options?: AskOptions,
): ConversationTurn {
  const turn: ConversationTurn = { role: "user", content: prompt };
  if (options?.images?.length) {
    turn.images = options.images;
  }
  const clips = normalizeAskAudio(options?.audio);
  if (clips.length) {
    turn.audio = summarizeAskAudio(clips);
  }
  return turn;
}
