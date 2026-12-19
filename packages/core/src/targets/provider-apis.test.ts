import { afterEach, describe, expect, it, vi } from "vitest";
import { createProviderTarget } from "./provider.js";
import { completeNativeChat } from "./provider-apis.js";

describe("native provider APIs", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps a Google generateContent response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: "Refunds in 30 days." }] } }],
          usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 5 },
        }),
      })),
    );
    const result = await completeNativeChat({
      api: "google",
      model: "gemini-2.0-flash",
      apiKey: "test-key",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      messages: [{ role: "user", content: "Can I return this?" }],
    });
    expect(result.text).toContain("Refunds");
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("gemini-2.0-flash");
  });

  it("uses mockReply when a Google key is absent", async () => {
    const previous = process.env.GOOGLE_API_KEY;
    const previousGemini = process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const target = createProviderTarget({
        api: "google",
        mockReply: () => "offline google mock",
      });
      const response = await target.ask("hello");
      expect(response.text).toBe("offline google mock");
    } finally {
      if (previous) process.env.GOOGLE_API_KEY = previous;
      if (previousGemini) process.env.GEMINI_API_KEY = previousGemini;
    }
  });
});
