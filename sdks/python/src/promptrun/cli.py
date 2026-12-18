from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from . import __version__
from .runner import run_suite


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="promptrun", description="PromptRun Python companion SDK CLI")
    p.add_argument("--version", action="version", version=f"promptrun {__version__}")
    sub = p.add_subparsers(dest="command", required=True)

    run = sub.add_parser("run", help="Execute a test module and write results.json")
    run.add_argument("module", help="Path to a Python module with test_* cases")
    run.add_argument("-o", "--output", default="results.json", help="Output RunResult JSON path")
    run.add_argument("--name", default="python-suite")
    run.add_argument("--project-id", default="default")
    run.add_argument("--model", default=None)
    run.add_argument("--prompt-version", default=None)
    run.add_argument("--commit", default=None)
    run.add_argument("--branch", default=None)
    run.add_argument(
        "--upload-mode",
        default="results-only",
        choices=["results-only", "full", "none"],
    )
    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == "run":
        module = Path(args.module)
        if not module.exists():
            print(f"error: module not found: {module}", file=sys.stderr)
            return 2
        run = run_suite(
            module,
            name=args.name,
            project_id=args.project_id,
            model=args.model,
            prompt_version=args.prompt_version,
            commit=args.commit,
            branch=args.branch,
            upload_mode=args.upload_mode,
            output=args.output,
        )
        summary = run.summary
        print(
            json.dumps(
                {
                    "id": run.id,
                    "passed": run.passed,
                    "status": run.status,
                    "summary": summary,
                    "output": str(Path(args.output).resolve()),
                },
                indent=2,
            )
        )
        return 0 if run.passed else 1

    parser.error(f"unknown command {args.command}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
