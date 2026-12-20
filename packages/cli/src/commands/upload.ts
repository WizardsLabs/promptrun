import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, join, isAbsolute } from "node:path";
import {
  loadConfig,
  RunResultSchema,
  type PromptRunConfig,
  type RunResult,
} from "@promptrun/core";
import { DEFAULT_CLOUD_URL, uploadRunToCloud } from "../cloud-upload.js";
import { envValue, loadDotEnv } from "../dotenv.js";

export type UploadMode = "none" | "results-only" | "full";

export interface UploadCliOptions {
  /** Path to a RunResult JSON file, or a results directory containing latest.json */
  file: string;
  cwd?: string;
  endpoint?: string;
  token?: string;
  uploadMode?: UploadMode;
  projectId?: string;
}

export interface UploadCliResult {
  ok: boolean;
  id?: string;
  error?: string;
  filePath: string;
  endpoint: string;
}

function resolveResultsPath(file: string, cwd: string): string {
  const candidate = isAbsolute(file) ? file : resolve(cwd, file);
  if (!existsSync(candidate)) {
    throw new Error(`Results path not found: ${candidate}`);
  }
  const st = statSync(candidate);
  if (st.isDirectory()) {
    const latest = join(candidate, "latest.json");
    if (!existsSync(latest)) {
      throw new Error(
        `No latest.json in results directory: ${candidate} (pass a RunResult JSON file instead)`,
      );
    }
    return latest;
  }
  return candidate;
}

function loadRunResult(filePath: string): RunResult {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    throw new Error(
      `Failed to read/parse ${filePath}: ${
        err instanceof Error ? err.message : String(err)
      }`,
    );
  }
  const parsed = RunResultSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Invalid RunResult in ${filePath}: ${parsed.error.message}`,
    );
  }
  return parsed.data;
}

/**
 * Upload a saved RunResult JSON to PromptRun Cloud (or a local mock).
 * Prefer this over raw curl — same auth/URL env vars as `promptrun run --record`.
 */
export async function uploadCommand(
  opts: UploadCliOptions,
): Promise<UploadCliResult> {
  const cwd = opts.cwd ?? process.cwd();
  loadDotEnv(cwd);
  const filePath = resolveResultsPath(opts.file, cwd);
  const result = loadRunResult(filePath);
  const baseConfig = await loadConfig(cwd);

  // Explicit `upload` always intends to POST; map config `none` → results-only
  // unless the user passed --upload-mode.
  const configuredMode = baseConfig.cloud?.upload;
  const resolvedMode: UploadMode =
    opts.uploadMode ??
    (configuredMode && configuredMode !== "none"
      ? configuredMode
      : "results-only");

  const endpoint =
    opts.endpoint?.trim() ||
    envValue("PROMPTRUN_CLOUD_URL") ||
    baseConfig.cloud?.endpoint?.trim() ||
    DEFAULT_CLOUD_URL;
  const cloud: NonNullable<PromptRunConfig["cloud"]> = {
    ...baseConfig.cloud,
    enabled: true,
    endpoint,
    upload: resolvedMode,
    projectId:
      opts.projectId ?? baseConfig.cloud?.projectId ?? "default",
  };
  if (opts.token?.trim()) {
    cloud.apiKey = opts.token.trim();
  }

  const config: PromptRunConfig = {
    ...baseConfig,
    cloud,
  };

  // Explicit CLI upload always attempts the POST (even if config said "none").
  const upload = await uploadRunToCloud({
    result,
    config,
    force: true,
    token: opts.token,
    endpoint: opts.endpoint,
  });

  const reportedEndpoint = (cloud.endpoint ?? DEFAULT_CLOUD_URL).replace(
    /\/$/,
    "",
  );

  return {
    ok: upload.ok,
    id: upload.id,
    error: upload.error,
    filePath,
    endpoint: reportedEndpoint,
  };
}
