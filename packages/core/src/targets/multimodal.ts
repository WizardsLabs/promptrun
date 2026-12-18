import type { AskImage, ConversationTurn } from "../types/run-result.js";
import type { AskOptions } from "../types/target.js";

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

/** Build a user ConversationTurn from prompt + optional ask images. */
export function userTurn(
  prompt: string,
  options?: AskOptions,
): ConversationTurn {
  const turn: ConversationTurn = { role: "user", content: prompt };
  if (options?.images?.length) {
    turn.images = options.images;
  }
  return turn;
}
