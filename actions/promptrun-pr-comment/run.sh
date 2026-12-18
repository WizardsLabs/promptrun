#!/usr/bin/env bash
# Post (or dry-run) a PromptRun sticky PR comment from a saved RunResult.
set -euo pipefail

RESULTS="${PROMPTRUN_RESULTS:-.promptrun/results}"
DRY_RUN="${PROMPTRUN_DRY_RUN:-false}"
TITLE="${PROMPTRUN_TITLE:-PromptRun}"
OUT_DIR="${RUNNER_TEMP:-/tmp}/promptrun-pr-comment"
mkdir -p "$OUT_DIR"
BODY_FILE="$OUT_DIR/comment.md"

run_promptrun() {
  if command -v promptrun >/dev/null 2>&1; then
    promptrun "$@"
    return
  fi
  if [[ -x "./node_modules/.bin/promptrun" ]]; then
    ./node_modules/.bin/promptrun "$@"
    return
  fi
  local root
  root="$(git rev-parse --show-toplevel 2>/dev/null || true)"
  if [[ -n "$root" && -f "$root/packages/cli/bin/promptrun.mjs" ]]; then
    node "$root/packages/cli/bin/promptrun.mjs" "$@"
    return
  fi
  echo "::error::promptrun CLI not found. Install @promptrun/cli or build the monorepo first."
  exit 1
}

ARGS=(comment-pr --results "$RESULTS" --out "$BODY_FILE" --title "$TITLE")

if [[ "$DRY_RUN" == "true" ]]; then
  ARGS+=(--dry-run)
  run_promptrun "${ARGS[@]}" >/dev/null
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    {
      echo "### PromptRun PR comment (dry-run)"
      echo
      cat "$BODY_FILE"
    } >> "$GITHUB_STEP_SUMMARY"
  fi
  {
    echo "action=dry-run"
    echo "body-path=$BODY_FILE"
  } >> "$GITHUB_OUTPUT"
  echo "Wrote dry-run comment body to $BODY_FILE"
  exit 0
fi

set +e
OUT="$(run_promptrun "${ARGS[@]}" 2>&1)"
CODE=$?
set -e
echo "$OUT"
if [[ $CODE -ne 0 ]]; then
  echo "::error::promptrun comment-pr failed"
  exit "$CODE"
fi

ACTION="created"
if echo "$OUT" | grep -q "comment updated"; then
  ACTION="updated"
elif echo "$OUT" | grep -q "comment created"; then
  ACTION="created"
fi

{
  echo "action=$ACTION"
  echo "body-path=$BODY_FILE"
} >> "$GITHUB_OUTPUT"
