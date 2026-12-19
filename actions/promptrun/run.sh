#!/usr/bin/env bash
# Resolve the PromptRun CLI, run the suite, and surface exit code + results path.
set -euo pipefail

results_dir="$(pwd)/${PROMPTRUN_RESULTS_PATH:-.promptrun/results}"
mkdir -p "${results_dir}"
echo "results-path=${results_dir}" >> "${GITHUB_OUTPUT}"

resolve_bin() {
  if command -v promptrun >/dev/null 2>&1; then
    command -v promptrun
    return 0
  fi

  local candidate dir="$PWD"
  for _ in 1 2 3 4 5 6; do
    candidate="${dir}/node_modules/.bin/promptrun"
    if [[ -x "${candidate}" ]]; then
      echo "${candidate}"
      return 0
    fi
    dir="$(dirname "${dir}")"
  done
  return 1
}

build_run_args() {
  local -n _out=$1
  _out=(run)
  if [[ -n "${PROMPTRUN_REPORTERS:-}" ]]; then
    # shellcheck disable=SC2206
    local reporters=(${PROMPTRUN_REPORTERS})
    _out+=(--reporters "${reporters[@]}")
  fi
  if [[ -n "${PROMPTRUN_ARGS:-}" ]]; then
    # Intentionally unquoted so callers can pass multiple flags.
    # shellcheck disable=SC2206
    local extra=(${PROMPTRUN_ARGS})
    _out+=("${extra[@]}")
  fi
}

run_args=()
build_run_args run_args

cmd=()
if bin="$(resolve_bin)"; then
  cmd=("${bin}" "${run_args[@]}")
elif command -v pnpm >/dev/null 2>&1; then
  cmd=(pnpm exec promptrun "${run_args[@]}")
elif command -v npx >/dev/null 2>&1; then
  cmd=(npx --no-install promptrun "${run_args[@]}")
else
  echo "::error::promptrun not found. Install it with \`npm install @wizardslabs/promptrun\`, or set input 'version'."
  echo "exit-code=1" >> "${GITHUB_OUTPUT}"
  exit 1
fi

echo "Running: ${cmd[*]}"
set +e
"${cmd[@]}"
code=$?
set -e

echo "exit-code=${code}" >> "${GITHUB_OUTPUT}"
exit "${code}"
