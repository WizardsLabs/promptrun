# PromptRun GitHub Action

Composite action that runs `promptrun run`, uploads `.promptrun/results` artifacts, and fails the job when the suite fails.

## Usage

```yaml
- uses: WizardsLabs/promptrun/actions/promptrun@main
  with:
    working-directory: .
    args: --tag smoke
    reporters: json junit markdown html
```

See [CI guide](https://promptrunlanding.wizardslabs.com/docs#guide/ci) for full inputs, exit codes, and a consumer workflow example.
