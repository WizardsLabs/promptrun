# PromptRun documentation

These pages are the source of truth for the PromptRun docs. They are a
[VitePress](https://vitepress.dev) site, published at
**https://promptrun.dev/docs/**.

## Layout

| Path | Contents |
|------|----------|
| `index.md` | Docs home |
| `get-started/` | Why PromptRun, install, first test, visual runner, Cloud |
| `guide/` | Feature guides |
| `api/` | API reference |
| `.vitepress/config.mts` | Nav, sidebar, `base: "/docs/"` |
| `.vitepress/theme/` | Default theme with the PromptRun brand colors |

A new page needs a sidebar entry in `.vitepress/config.mts` to be reachable
from the nav. Link to repository files (examples, workflows) with full
`https://github.com/WizardsLabs/promptrun/...` URLs: the build fails on links
that leave `docs/`.

## Run locally

From the monorepo root:

```bash
pnpm install
pnpm docs:dev      # http://127.0.0.1:4321/docs/
pnpm docs:build    # static build → docs/.vitepress/dist (CI runs this)
pnpm docs:preview
```

## How it is published

There is one generator: VitePress, from this folder.

1. A change under `docs/` lands on `main`. CI has already run `pnpm docs:build`, so dead links fail the pull request.
2. [`publish-public-docs.yml`](../.github/workflows/publish-public-docs.yml) asks [`WizardsLabs/promptrun-site`](https://github.com/WizardsLabs/promptrun-site) to update the framework commit it publishes (`framework-docs.lock`). It does this right away when `SITE_DISPATCH_TOKEN` is set. Without that secret, the site checks `main` on a schedule.
3. The site's Cloudflare Pages build checks out that commit, runs `vitepress build` with this config, and serves the output at `/docs/`.

The site repository holds no docs content and no renderer of its own.
