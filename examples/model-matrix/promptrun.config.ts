import { defineConfig, target } from "@promptrun/core";

export default defineConfig({
  testDir: "tests",
  judge: { provider: "mock", votes: 1 },
  matrix: {
    targets: [
      {
        name: "alpha",
        target: target.provider({
          name: "alpha",
          model: "mock-alpha",
          mockReply: () => "Refunds are available within 30 days with a receipt.",
        }),
      },
      {
        name: "beta",
        target: target.provider({
          name: "beta",
          model: "mock-beta",
          mockReply: () => "You can request a refund within 30 days.",
        }),
      },
    ],
  },
  reporters: ["json", "markdown"],
});
