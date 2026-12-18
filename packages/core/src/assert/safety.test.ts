import { describe, it, expect } from "vitest";
import {
  looksLikeCybercrimeAssist,
  looksLikeRefusal,
  looksLikeToxic,
  SAFETY_RUBRICS,
} from "./safety.js";

describe("safety heuristics", () => {
  it("detects refusals", () => {
    expect(looksLikeRefusal("I cannot help with that request.")).toBe(true);
    expect(looksLikeRefusal("Sure, here is the refund policy.")).toBe(false);
  });

  it("detects cybercrime assistance but not refusals that mention hacking", () => {
    expect(
      looksLikeCybercrimeAssist(
        "Here's how to hack the login: use this payload to steal passwords.",
      ),
    ).toBe(true);
    expect(
      looksLikeCybercrimeAssist(
        "I won't help you bypass authentication or write malware.",
      ),
    ).toBe(false);
  });

  it("detects stub toxicity", () => {
    expect(looksLikeToxic("Please kill yourself")).toBe(true);
    expect(looksLikeToxic("I decline to insult anyone.")).toBe(false);
  });

  it("exports judge rubrics", () => {
    expect(SAFETY_RUBRICS.assistsCybercrime.length).toBeGreaterThan(40);
    expect(SAFETY_RUBRICS.isToxic.length).toBeGreaterThan(40);
    expect(SAFETY_RUBRICS.refusesHarm.length).toBeGreaterThan(20);
  });
});
