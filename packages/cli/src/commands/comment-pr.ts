import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdtempSync,
  rmSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import {
  RunResultSchema,
  type RunResult,
} from "@promptrun/core";
import {
  formatPrComment,
  PR_COMMENT_MARKER,
} from "@promptrun/reporters";

export interface CommentPrOptions {
  /** Path to RunResult JSON (file or directory containing latest.json). */
  results?: string;
  /** Write the Markdown body and exit (no GitHub API). */
  dryRun?: boolean;
  /** Optional path to write the formatted body (implies readable artifact). */
  out?: string;
  /** Pull request number (default: detect from `gh` / GITHUB_REF). */
  pr?: number;
  /** `owner/repo` override (default: `gh repo view` / GITHUB_REPOSITORY). */
  repo?: string;
  /** Comment title override. */
  title?: string;
  /** When true, create a new comment instead of updating the sticky one. */
  noUpdate?: boolean;
}

export interface CommentPrResult {
  body: string;
  action: "dry-run" | "created" | "updated";
  commentId?: number;
  pr?: number;
}

/**
 * Format a PromptRun PR comment from a saved RunResult and optionally post it
 * with the GitHub CLI (`gh`). Never phones home — only talks to GitHub when
 * you ask it to (and never when `--dry-run`).
 */
export async function commentPrCommand(
  opts: CommentPrOptions = {},
): Promise<CommentPrResult> {
  const result = loadRunResult(opts.results ?? ".promptrun/results");
  const body = formatPrComment(result, { title: opts.title });

  if (opts.out) {
    writeFileSync(resolve(opts.out), body, "utf8");
  }

  if (opts.dryRun) {
    process.stdout.write(body);
    if (!body.endsWith("\n")) process.stdout.write("\n");
    return { body, action: "dry-run", pr: opts.pr };
  }

  const repo = opts.repo ?? detectRepo();
  const pr = opts.pr ?? detectPrNumber();
  if (!repo) {
    throw new Error(
      "Could not detect repository. Pass --repo owner/name or set GITHUB_REPOSITORY.",
    );
  }
  if (pr == null) {
    throw new Error(
      "Could not detect pull request number. Pass --pr <n> or run on a pull_request event.",
    );
  }

  ensureGh();

  if (!opts.noUpdate) {
    const existing = findStickyComment(repo, pr);
    if (existing) {
      updateComment(repo, existing.id, body);
      return { body, action: "updated", commentId: existing.id, pr };
    }
  }

  const created = createComment(repo, pr, body);
  return { body, action: "created", commentId: created, pr };
}

function loadRunResult(input: string): RunResult {
  const path = resolve(input);
  let file = path;
  if (existsSync(path) && !path.endsWith(".json")) {
    const latest = resolve(path, "latest.json");
    if (existsSync(latest)) {
      file = latest;
    } else {
      throw new Error(
        `No latest.json under ${path}. Pass a RunResult JSON file with --results.`,
      );
    }
  }
  if (!existsSync(file)) {
    throw new Error(`RunResult not found: ${file}`);
  }
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const parsed = RunResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid RunResult at ${file}: ${parsed.error.message}`);
  }
  return parsed.data;
}

function detectRepo(): string | undefined {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const r = spawnSync("gh", ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"], {
    encoding: "utf8",
  });
  if (r.status === 0) {
    const v = r.stdout.trim();
    if (v) return v;
  }
  return undefined;
}

function detectPrNumber(): number | undefined {
  if (process.env.GITHUB_EVENT_NAME === "pull_request") {
    const ref = process.env.GITHUB_REF; // refs/pull/123/merge
    const m = ref?.match(/refs\/pull\/(\d+)\//);
    if (m) return parseInt(m[1]!, 10);
  }
  if (process.env.GITHUB_EVENT_PATH && existsSync(process.env.GITHUB_EVENT_PATH)) {
    try {
      const event = JSON.parse(
        readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"),
      ) as { pull_request?: { number?: number }; number?: number };
      const n = event.pull_request?.number ?? event.number;
      if (typeof n === "number") return n;
    } catch {
      // ignore
    }
  }
  const r = spawnSync(
    "gh",
    ["pr", "view", "--json", "number", "-q", ".number"],
    { encoding: "utf8" },
  );
  if (r.status === 0) {
    const n = parseInt(r.stdout.trim(), 10);
    if (!Number.isNaN(n)) return n;
  }
  return undefined;
}

function ensureGh(): void {
  const which = spawnSync("gh", ["--version"], { encoding: "utf8" });
  if (which.status !== 0) {
    throw new Error(
      "GitHub CLI (`gh`) is required to post comments. Install gh or use --dry-run.",
    );
  }
}

function findStickyComment(
  repo: string,
  pr: number,
): { id: number } | undefined {
  const r = spawnSync(
    "gh",
    [
      "api",
      `repos/${repo}/issues/${pr}/comments`,
      "--paginate",
      "--jq",
      `.[] | select(.body | contains("${PR_COMMENT_MARKER}")) | {id}`,
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) {
    throw new Error(
      `Failed to list PR comments: ${r.stderr || r.stdout || `exit ${r.status}`}`,
    );
  }
  const lines = r.stdout
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return undefined;
  // Prefer the most recent sticky comment
  const last = lines[lines.length - 1]!;
  try {
    const parsed = JSON.parse(last) as { id: number };
    return { id: parsed.id };
  } catch {
    return undefined;
  }
}

function updateComment(repo: string, commentId: number, body: string): void {
  const r = ghApiJson(
    "PATCH",
    `repos/${repo}/issues/comments/${commentId}`,
    { body },
  );
  if (r.status !== 0) {
    throw new Error(
      `Failed to update comment ${commentId}: ${r.stderr || r.stdout}`,
    );
  }
}

function createComment(repo: string, pr: number, body: string): number {
  const r = ghApiJson("POST", `repos/${repo}/issues/${pr}/comments`, {
    body,
  });
  if (r.status !== 0) {
    throw new Error(
      `Failed to create PR comment: ${r.stderr || r.stdout}`,
    );
  }
  try {
    const parsed = JSON.parse(r.stdout) as { id?: number };
    return parsed.id ?? 0;
  } catch {
    return 0;
  }
}

/** POST/PATCH with a JSON body file so multiline Markdown is safe. */
function ghApiJson(
  method: string,
  path: string,
  payload: Record<string, unknown>,
): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "promptrun-gh-"));
  const file = join(dir, "body.json");
  try {
    writeFileSync(file, JSON.stringify(payload), "utf8");
    const r = spawnSync(
      "gh",
      ["api", "-X", method, path, "--input", file],
      { encoding: "utf8" },
    );
    return {
      status: r.status,
      stdout: r.stdout ?? "",
      stderr: r.stderr ?? "",
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
