import { defineConfig } from "vitepress";

export default defineConfig({
  title: "PromptRun",
  description:
    "Cypress for LLMs — write, run, and report tests against language model apps and agents.",
  lang: "en-US",
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ["meta", { name: "theme-color", content: "#0f766e" }],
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
    logo: undefined,
    nav: [
      { text: "Guide", link: "/guide/introduction", activeMatch: "/guide/" },
      { text: "API", link: "/api/", activeMatch: "/api/" },
      {
        text: "GitHub",
        link: "https://github.com/WizardsLabs/promptrun",
      },
    ],

    sidebar: {
      "/guide/": [
        {
          text: "Getting started",
          items: [
            { text: "Introduction", link: "/guide/introduction" },
            { text: "How it works", link: "/guide/how-it-works" },
            { text: "Getting started", link: "/guide/getting-started" },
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
            { text: "Privacy & telemetry", link: "/guide/privacy" },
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
      message: "Released under the AGPL-3.0 License.",
      copyright: "Copyright © WizardsLabs",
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
