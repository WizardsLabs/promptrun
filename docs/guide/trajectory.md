# Trajectory match and tool schema

Match an agent run against a reference trajectory, score tool-call F1, and check that tool arguments satisfy a JSON schema.

Runnable offline example: [`examples/agent-tools/tests/trajectory.llm.ts`](https://github.com/WizardsLabs/promptrun/blob/main/examples/agent-tools/tests/trajectory.llm.ts).

```ts
expect(response).toMatchTrajectory(
  [
    { role: "assistant", toolCalls: [{ name: "lookup_order", arguments: { id: "4471" } }] },
    { role: "assistant", content: "Your refund is approved." },
  ],
  { mode: "strict" }, // "unordered" | "subset" | "superset"
);

expect(response).toHaveToolCallF1(["lookup_order", "issue_refund"], 1);
expect(response).toCallToolWithSchema("lookup_order", {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string" } },
});
```

| Mode | Match |
|------|--------|
| `strict` | Same events, same order |
| `unordered` | Same events, any order |
| `subset` | Every reference event appears in the run |
| `superset` | Every run event appears in the reference |

A tool event matches on name and, when given, partial arguments. A message event matches when the response text contains the reference content.

`toHaveToolCallF1` compares tool names as a multiset. `toCallToolWithSchema` validates the named call's arguments with the same JSON Schema subset as `toMatchSchema`. These checks are deterministic and need no judge.
