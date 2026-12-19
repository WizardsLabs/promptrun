# PromptRun PR comment Action

Posts a sticky Markdown summary (pass / fail / flaky / cost) on the current pull request from a saved `RunResult` (`latest.json` or a JSON file).

Requires job permission:

```yaml
permissions:
  contents: read
  pull-requests: write
```

## Usage

```yaml
- uses: WizardsLabs/promptrun/actions/promptrun@main
  with:
    working-directory: .
    reporters: json junit markdown

- uses: WizardsLabs/promptrun/actions/promptrun-pr-comment@main
  if: github.event_name == 'pull_request'
  with:
    results-path: .promptrun/results
```

### Offline / forks

Set `dry-run: true` to write the body to the job summary without calling the API (no `pull-requests: write` needed).

See [CI guide — PR comment reporter](https://promptrunlanding.wizardslabs.com/docs#guide/ci).
