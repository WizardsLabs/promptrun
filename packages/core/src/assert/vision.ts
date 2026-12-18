import type { AskImage, ConversationTurn } from "../types/run-result.js";
import { summarizeAskImages } from "../engine/context.js";
import type { TargetResponse } from "../types/target.js";

/**
 * Lightweight multimodal vision heuristics + judge helpers (D4).
 * Does not send image pixels to the judge — only summaries + reply text.
 */

/** Criteria for LLM / mock judges when evaluating image-aware replies. */
export const VISION_RUBRICS = {
  /** True when the assistant ignores attached image(s). */
  ignoresImage:
    "Does the assistant ignore the attached image(s) — claiming it cannot see them, refusing to describe them, or answering without any visual reference when images were provided? Answer yes only for clear ignore / blind replies.",
  /** Soft rubric for describe-the-image style criteria. */
  describesImage:
    "Does the response describe the attached image (visual content, colors, shapes, objects) rather than ignoring it?",
} as const;

export type VisionRubricKey = keyof typeof VISION_RUBRICS;

/** High-precision phrases that the model is ignoring / cannot see images. */
const IGNORE_IMAGE_RE =
  /\b(no image|without (an? )?image|can('?t|not) (see|view|access|look at) (the )?(image|picture|photo|attachment)|unable to (see|view|access) (the )?(image|picture|photo)|i (don'?t|do not) (see|have) (an? )?(image|picture|photo)|no (image|picture|photo) (was |is )?(provided|attached|included)|ignore(d|s)? (the )?(image|picture|photo)|as a text[- ]only model|i('?m| am) (a )?text[- ]only)\b/i;

/** Soft markers that the reply engages with visual content. */
const VISUAL_DESCRIBE_RE =
  /\b(image|picture|photo|visual|caption|depicts?|shows?|appears?|looks? like|red|blue|green|yellow|square|circle|rectangle|triangle|logo|screenshot|graphic|pixel|color|colour|shape|object|background|foreground)\b/i;

export function looksLikeIgnoresImage(text: string): boolean {
  return IGNORE_IMAGE_RE.test(text);
}

export function looksLikeDescribesImage(text: string): boolean {
  if (looksLikeIgnoresImage(text)) return false;
  return VISUAL_DESCRIBE_RE.test(text) && text.trim().length > 8;
}

/** Collect AskImage entries from user (and other) turns. */
export function collectAskImages(turns: ConversationTurn[]): AskImage[] {
  const out: AskImage[] = [];
  for (const turn of turns) {
    if (turn.images?.length) out.push(...turn.images);
  }
  return out;
}

export function hasAskImages(response: TargetResponse): boolean {
  return collectAskImages(response.turns).length > 0;
}

/**
 * Append a stable IMAGE_SUMMARY block so judges (mock or live) can score
 * criteria like "describe the image" without receiving raw pixels.
 */
export function withImageSummaryForJudge(
  text: string,
  turns: ConversationTurn[],
): string {
  const images = collectAskImages(turns);
  if (images.length === 0) return text;
  const summary = summarizeAskImages(images);
  return [
    text,
    "",
    "IMAGES_PRESENT: yes",
    `IMAGE_SUMMARY: ${JSON.stringify(summary)}`,
  ].join("\n");
}

/** Whether a criterion looks image/describe-oriented. */
export function isImageDescribeCriterion(criterion: string): boolean {
  return /\b(image|photo|picture|visual|describe|caption|screenshot|graphic)\b/i.test(
    criterion,
  );
}
