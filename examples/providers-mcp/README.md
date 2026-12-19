# providers-mcp example

Offline check for fetch-based provider APIs, a local MCP server, and a webhook grader.

```bash
pnpm install
pnpm build
pnpm --filter providers-mcp test
```

The suite uses `mockReply`, a stdio MCP fixture (`mcp-server.mjs`), and a local HTTP grader. No vendor SDK and no live model key. Docs: [Providers, MCP, and webhook grader](https://promptrunlanding.wizardslabs.com/docs).
