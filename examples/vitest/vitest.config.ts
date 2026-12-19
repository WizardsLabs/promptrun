import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["@promptrun/core/vitest/setup"],
    include: ["tests/**/*.eval.ts"],
  },
});
