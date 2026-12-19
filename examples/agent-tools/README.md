# agent-tools example

Offline PromptRun suite for **agent tool-calling assertions** and **`mockTools`**:

**Trajectory (B1)**

- `toFollowToolOrder` — tool names appear in order (subsequence)
- `toCallToolsExactly` — exact tool name sequence
- `toMatchTrajectory` — reference match (`strict` / `unordered` / `subset` / `superset`)
- `toHaveToolCallF1` and `toCallToolWithSchema`
- `not.toCallToolsBeyond` — cap tool-call count
- Forbidden `delete_*` tools on a destructive prompt

**Tool results (B2)**

- `toHaveToolResult` — match `toolCalls[].result` with partial objects, predicates, or RegExp
- `matchPartial` / `partialDeepMatch` helpers
- Nested partial args via `toCallToolWith`

**Tool mocks (B3)**

- `mockTools({ name: () => fixed })` with `target.agent` / `target.http` (see `tests/mock-tools.llm.ts`)

**Conversation expects (B4)**

- `expect(convo).toSatisfy(...)` over the full multi-turn transcript
- `toMentionInTurn(i, ...)` per-turn keywords (refund persona suite in `tests/conversation-expects.llm.ts`)
- Named multi-turn metrics: `toRetainKnowledge`, `toAdhereToRole`, `toStayOnTopic`, `toCompleteConversation`, `turns.toBeRelevant`

**Goal success (B5)**

- `toAchieveGoal(goal)` — mock judge over the conversation transcript
- `simulateUser({ goal, persona })` case in `tests/goal-success.llm.ts`

**Timeline completeness (E5)**

- `tool:call` / `tool:result` first-class timeline events for runner-ui (`tests/tool-timeline.llm.ts`)

```bash
pnpm install
pnpm --filter agent-tools test
```

Uses `target.fn` / `target.agent` / `target.http` + `mockTools` + mock judge so CI stays offline (no LLM network).
