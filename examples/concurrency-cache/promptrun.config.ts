import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock", votes: 1 },
  reporters: ["json", "markdown"],
  concurrency: 2,
});
