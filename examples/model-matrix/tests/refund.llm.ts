/**
 * Offline matrix suite. `matrixTarget()` follows the active config.matrix cell.
 * Run: promptrun run --matrix
 */
import { suite, test, expect, matrixTarget } from "@promptrun/core";

const bot = matrixTarget();

suite("Refund policy across targets", () => {
  test("each target explains the refund window", async () => {
    const response = await bot.ask("Can I return this?");
    expect(response).toMention("refund");
    expect(response).toMention("30");
  });
});
