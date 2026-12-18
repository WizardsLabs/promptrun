import { describe, expect, it } from "vitest";
import { parseSuitesReloadEvent, resolveEventsUrl } from "./suite-watch";

describe("parseSuitesReloadEvent", () => {
  it("accepts suites:reload payloads", () => {
    const info = parseSuitesReloadEvent({
      type: "suites:reload",
      message: "Reloaded 2 suite(s), 5 test(s)",
      data: {
        generation: 3,
        suiteCount: 2,
        testCount: 5,
        ok: true,
        reloadedAt: "2026-12-18T00:00:00.000Z",
      },
    });
    expect(info).toEqual({
      generation: 3,
      suiteCount: 2,
      testCount: 5,
      reloadedAt: "2026-12-18T00:00:00.000Z",
      ok: true,
      message: "Reloaded 2 suite(s), 5 test(s)",
      error: undefined,
    });
  });

  it("ignores unrelated SSE types", () => {
    expect(
      parseSuitesReloadEvent({ type: "log", message: "connected" }),
    ).toBeNull();
    expect(parseSuitesReloadEvent(null)).toBeNull();
  });
});

describe("resolveEventsUrl", () => {
  it("uses the UI proxy by default in the browser", () => {
    expect(resolveEventsUrl("http://127.0.0.1:4318", true)).toBe("/api/events");
  });

  it("can point straight at the engine", () => {
    expect(resolveEventsUrl("http://127.0.0.1:4318/", false)).toBe(
      "http://127.0.0.1:4318/api/events",
    );
  });
});
