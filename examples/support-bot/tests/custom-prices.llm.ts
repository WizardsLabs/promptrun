/**
 * Offline demo: custom `prices` in promptrun.config.ts drive cost estimates
 * without republishing @promptrun/core. See https://promptrunlanding.wizardslabs.com/docs#api/define-config.
 */
import {
  suite,
  test,
  expect,
  target,
  registerAssertion,
} from "@promptrun/core";

registerAssertion("toCostAtLeast", (response, min: number) => {
  const actual = response.metrics.costUsd;
  const passed = actual >= min;
  return {
    name: "toCostAtLeast",
    passed,
    message: passed ? undefined : `Cost $${actual} < $${min}`,
    expected: min,
    actual,
  };
});

/** Priced via config.prices["acme-xl"] = { prompt: 10, completion: 30 } */
const acme = target.fn({
  name: "acme-xl-bot",
  model: "acme-xl",
  handler: () =>
    // ~1000 completion tokens at ~4 chars/token → ~$0.03 at $30 / 1M
    "ok ".repeat(1000).trim(),
});

suite("Custom prices", () => {
  test("uses defineConfig prices for cost metrics", async () => {
    const response = await acme.ask("ping");
    // Built-in default would be ~$0.003; acme-xl completion rate is 30× higher.
    await expect(response).custom("toCostAtLeast", 0.02);
    expect(response).toCostLessThan(0.05);
  });
});
