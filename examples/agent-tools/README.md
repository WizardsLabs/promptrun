# agent-tools example

Offline PromptRun suite for **trajectory assertions** and **`mockTools`**:

- `toFollowToolOrder` — tool names appear in order (subsequence)
- `toCallToolsExactly` — exact tool name sequence
- `not.toCallToolsBeyond` — cap tool-call count
- Forbidden `delete_*` tools on a destructive prompt
- `mockTools({ name: () => fixed })` with `target.agent` / `target.http` (see `tests/mock-tools.llm.ts`)

```bash
pnpm install
pnpm --filter agent-tools test
```

Uses `target.fn` / `target.agent` + `mockTools` + mock judge so CI stays offline (no LLM network).
