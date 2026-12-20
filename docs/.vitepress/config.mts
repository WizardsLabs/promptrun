import { defineConfig } from "vitepress";

export default defineConfig({
  title: "PromptRun",
  description:
    "Cypress for LLMs — write, run, and report tests against language model apps and agents.",
  lang: "en-US",
  // Published at https://promptrun.dev/docs/ (built by WizardsLabs/promptrun-site).
  base: "/docs/",
  srcExclude: ["README.md"],
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ["link", { rel: "icon", href: "https://promptrun.dev/assets/mark.svg" }],
    ["meta", { name: "theme-color", content: "#1351b4" }],
    ["meta", { property: "og:title", content: "PromptRun" }],
    [
      "meta",
      {
        property: "og:description",
        content: "Cypress for LLMs — open-source LLM testing framework.",
      },
    ],
  ],

  themeConfig: {
    siteTitle: "PromptRun",
    logo: "https://promptrun.dev/assets/mark.svg",
    nav: [
      { text: "Get started", link: "/get-started/why-promptrun", activeMatch: "/get-started/" },
      { text: "Guide", link: "/guide/how-it-works", activeMatch: "/guide/" },
      { text: "API", link: "/api/", activeMatch: "/api/" },
      { text: "Cloud", link: "https://cloud.promptrun.dev" },
      { text: "promptrun.dev", link: "https://promptrun.dev" },
    ],

    sidebar: {
      "/get-started/": [
        {
          text: "Get started",
          items: [
            { text: "Why PromptRun", link: "/get-started/why-promptrun" },
            { text: "Install", link: "/get-started/install" },
            { text: "Write your first test", link: "/get-started/first-test" },
            { text: "Open the visual runner", link: "/get-started/visual-runner" },
            { text: "Cloud", link: "/get-started/cloud" },
          ],
        },
        { text: "Next", items: [{ text: "Guides", link: "/guide/how-it-works" }, { text: "API reference", link: "/api/" }] },
      ],
      "/guide/": [
        {
          text: "Basics",
          items: [
            { text: "How it works", link: "/guide/how-it-works" },
            { text: "Setup & troubleshooting", link: "/guide/getting-started" },
            { text: "Privacy & telemetry", link: "/guide/privacy" },
          ],
        },
        {
          text: "Writing tests",
          items: [
            { text: "Writing tests", link: "/guide/writing-tests" },
            { text: "Targets", link: "/guide/targets" },
            { text: "Providers, MCP, webhook", link: "/guide/providers-mcp" },
            { text: "Concurrency and cache", link: "/guide/concurrency-cache" },
            { text: "Vitest and Jest", link: "/guide/vitest" },
            { text: "Assertions", link: "/guide/assertions" },
            { text: "Bias and summarization", link: "/guide/bias-summarization" },
            { text: "Security testing", link: "/guide/security-testing" },
            { text: "Local red team", link: "/guide/red-team" },
            { text: "Trajectory match", link: "/guide/trajectory" },
            { text: "DAG rubrics", link: "/guide/dag" },
            { text: "RAG testing", link: "/guide/rag" },
            { text: "Dataset generator", link: "/guide/dataset-generator" },
            { text: "Multimodal inputs & asserts", link: "/guide/multimodal" },
            { text: "Audio turns", link: "/guide/audio" },
            { text: "Judge & embeddings", link: "/guide/judge-embeddings" },
            { text: "G-Eval", link: "/guide/g-eval" },
            { text: "Model matrix", link: "/guide/model-matrix" },
            { text: "Conversation metrics", link: "/guide/conversation-metrics" },
            { text: "Reference graders", link: "/guide/reference-graders" },
          ],
        },
        {
          text: "Running & reporting",
          items: [
            { text: "CLI & config", link: "/guide/cli-config" },
            { text: "Cloud upload", link: "/guide/cloud-upload" },
            { text: "Record & replay", link: "/guide/record-replay" },
            { text: "Visual runner", link: "/guide/visual-runner" },
            { text: "CI & GitHub Action", link: "/guide/ci" },
            { text: "Python companion SDK", link: "/guide/python-sdk" },
          ],
        },
      ],
      "/api/": [
        {
          text: "API reference",
          items: [
            { text: "Overview", link: "/api/" },
            { text: "suite / test / step", link: "/api/test-api" },
            { text: "target", link: "/api/target" },
            { text: "expect", link: "/api/expect" },
            { text: "defineConfig", link: "/api/define-config" },
            { text: "RunResult", link: "/api/run-result" },
          ],
        },
        {
          text: "Examples",
          items: [
            {
              text: "API surface (support-bot)",
              link: "https://github.com/WizardsLabs/promptrun/blob/main/examples/support-bot/tests/api-surface.llm.ts",
            },
            {
              text: "Safety smoke",
              link: "https://github.com/WizardsLabs/promptrun/blob/main/examples/safety-smoke",
            },
            {
              text: "Prompt injection",
              link: "https://github.com/WizardsLabs/promptrun/blob/main/examples/prompt-injection",
            },
            {
              text: "RAG FAQ",
              link: "https://github.com/WizardsLabs/promptrun/blob/main/examples/rag-faq",
            },
            {
              text: "Dataset generator",
              link: "https://github.com/WizardsLabs/promptrun/blob/main/examples/dataset-generator",
            },
          ],
        },
      ],
    },

    socialLinks: [
      {
        icon: "github",
        link: "https://github.com/WizardsLabs/promptrun",
      },
    ],

    footer: {
      message: 'Released under the AGPL-3.0 License. <a href="https://cloud.promptrun.dev">PromptRun Cloud</a> is operated by <a href="https://wizardslabs.com">WizardsLabs</a>.',
      copyright: 'Copyright © <a href="https://wizardslabs.com">WizardsLabs</a>',
    },

    search: {
      provider: "local",
    },

    editLink: {
      pattern:
        "https://github.com/WizardsLabs/promptrun/edit/main/docs/:path",
      text: "Edit this page on GitHub",
    },
  },
});
