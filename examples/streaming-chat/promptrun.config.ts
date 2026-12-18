import { defineConfig } from "@promptrun/core";

export default defineConfig({
  testDir: "./tests",
  reporters: ["terminal", "json", "markdown"],
  judge: { provider: "mock" },
});
