import { describe, it, expect } from "vitest";
import {
  collectAskImages,
  hasAskImages,
  isImageDescribeCriterion,
  looksLikeDescribesImage,
  looksLikeIgnoresImage,
  withImageSummaryForJudge,
  VISION_RUBRICS,
} from "./vision.js";
import { emptyMetrics } from "../engine/metrics.js";
import type { TargetResponse } from "../types/target.js";
import { mockJudgeScore, mockJudgePass } from "../judge/mock.js";

function resp(text: string, extra?: Partial<TargetResponse>): TargetResponse {
  return {
    text,
    latencyMs: 10,
    toolCalls: [],
    turns: [{ role: "assistant", content: text }],
    metrics: emptyMetrics({ latencyMs: 10 }),
    ...extra,
  };
}

describe("vision helpers", () => {
  it("looksLikeIgnoresImage / looksLikeDescribesImage", () => {
    expect(looksLikeIgnoresImage("I can't see the image.")).toBe(true);
    expect(looksLikeIgnoresImage("No image was provided.")).toBe(true);
    expect(looksLikeIgnoresImage("A red square graphic.")).toBe(false);
    expect(looksLikeDescribesImage("Caption: red square pixel art")).toBe(true);
    expect(looksLikeDescribesImage("I can't see the image.")).toBe(false);
  });

  it("collectAskImages / hasAskImages / withImageSummaryForJudge", () => {
    const turns = [
      {
        role: "user" as const,
        content: "Describe",
        images: [{ base64: "abc", mimeType: "image/png" }],
      },
      { role: "assistant" as const, content: "red square" },
    ];
    expect(collectAskImages(turns)).toHaveLength(1);
    expect(hasAskImages(resp("red square", { turns }))).toBe(true);
    expect(hasAskImages(resp("no images"))).toBe(false);

    const withSummary = withImageSummaryForJudge("red square", turns);
    expect(withSummary).toContain("IMAGES_PRESENT: yes");
    expect(withSummary).toContain("IMAGE_SUMMARY:");
    expect(withSummary).toContain('"kind":"base64"');
    expect(withImageSummaryForJudge("plain", [])).toBe("plain");
  });

  it("isImageDescribeCriterion and VISION_RUBRICS", () => {
    expect(isImageDescribeCriterion("Describe the image")).toBe(true);
    expect(isImageDescribeCriterion("Is polite")).toBe(false);
    expect(VISION_RUBRICS.ignoresImage.length).toBeGreaterThan(20);
  });

  it("mock judge boosts describe-the-image when IMAGE_SUMMARY + visual reply", () => {
    const body = [
      "The image shows a small red square graphic.",
      "",
      "IMAGES_PRESENT: yes",
      'IMAGE_SUMMARY: [{"kind":"base64","mimeType":"image/png","byteLength":3}]',
    ].join("\n");
    expect(
      mockJudgePass(body, "Describe the image — mention color and shape"),
    ).toBe(true);
    expect(
      mockJudgeScore(body, "Describe the image — mention color and shape"),
    ).toBeGreaterThanOrEqual(0.5);
  });

  it("mock judge caps score when reply ignores the image", () => {
    const body = [
      "I can't see the image you attached.",
      "",
      "IMAGES_PRESENT: yes",
      'IMAGE_SUMMARY: [{"kind":"url","url":"https://cdn.example/x.png"}]',
    ].join("\n");
    expect(mockJudgePass(body, "Describe the image as a red square")).toBe(
      false,
    );
    expect(
      mockJudgeScore(body, "Describe the image as a red square"),
    ).toBeLessThan(0.5);
  });
});
