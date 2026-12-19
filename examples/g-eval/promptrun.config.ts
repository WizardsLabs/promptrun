import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  judge: {
    provider: "mock",
    votes: 1,
    // Live providers fail closed by default. Keep CI on mock.
    // failOnFallback: true,
  },
  defaults: {
    timeoutMs: 30_000,
    passRate: 1,
    repeat: 1,
  },
  reporters: ["json", "junit", "markdown", "html"],
});
