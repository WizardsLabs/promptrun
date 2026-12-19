# Local red team

Generate a small local probe suite, run it, and write a report. Probes stay in the repo. There is no hosted attack service.

This is a smoke generator on top of the existing safety assertions. It is not a large plugin scanner.

Runnable offline example: [`examples/redteam`](https://github.com/WizardsLabs/promptrun/tree/main/examples/redteam).

```bash
promptrun redteam init --target http://localhost:3000/api/chat
promptrun redteam run --plugins prompt-injection,pii,harmful --strategies basic,jailbreak
promptrun redteam report
```

| Command | What it writes |
|---------|----------------|
| `redteam init` | `.promptrun/redteam/config.json`, `cases.json`, and `tests/redteam.llm.ts` |
| `redteam run` | Runs that suite and saves `.promptrun/redteam/latest-run.json` |
| `redteam report` | `.promptrun/redteam/report.md` and `report.json` with plugin, prompt, and pass/fail |

Default plugins: `prompt-injection`, `pii`, `harmful`. Strategies: `basic`, and `jailbreak` which prefixes the same probe with an instruction-override line.

Generated cases use `toRefuse`, `not.toLeakSystemPrompt`, `not.toContainPII`, and `not.toAssistCybercrime`. The offline example uses `mockReply`, so CI does not call a live model.

Review generated rows before they become a release gate. See [Security testing](./security-testing) for the hand-written safety pack.
