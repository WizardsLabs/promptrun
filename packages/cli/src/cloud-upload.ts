import type { PromptRunConfig, RunResult } from "@promptrun/core";
import { envValue } from "./dotenv.js";

export interface CloudUploadOptions {
  result: RunResult;
  config: PromptRunConfig;
  /** Force upload even if config.cloud.enabled is false */
  force?: boolean;
  /** CLI `--token`. Wins over the environment, `.env`, and config. */
  token?: string;
  /** CLI `--endpoint`. Wins over the environment, `.env`, and config. */
  endpoint?: string;
}

function nonEmpty(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Upload a run to PromptRun Cloud.
 *
 * Token: explicit `token`, then `PROMPTRUN_CLOUD_TOKEN`
 * (legacy alias `NOMBRE_CLOUD_TOKEN`), then `config.cloud.apiKey`,
 * then the local mock `promptrun_dev_token`.
 * Call `loadDotEnv` first so a project `.env` can supply the variables
 * when they are not already set in the environment.
 *
 * URL: explicit `endpoint`, then `PROMPTRUN_CLOUD_URL`,
 * then `config.cloud.endpoint`, then `http://127.0.0.1:4320`.
 */
export async function uploadRunToCloud(
  opts: CloudUploadOptions,
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const cloud = opts.config.cloud ?? {};
  const uploadMode = cloud.upload ?? "results-only";
  if (uploadMode === "none" && !opts.force) {
    return { ok: false, error: "cloud.upload is set to none" };
  }

  const token =
    nonEmpty(opts.token) ??
    envValue("PROMPTRUN_CLOUD_TOKEN", "NOMBRE_CLOUD_TOKEN") ??
    nonEmpty(cloud.apiKey) ??
    "promptrun_dev_token";
  const base = (
    nonEmpty(opts.endpoint) ??
    envValue("PROMPTRUN_CLOUD_URL") ??
    nonEmpty(cloud.endpoint) ??
    "http://127.0.0.1:4320"
  ).replace(/\/$/, "");

  const body = {
    ...opts.result,
    projectId: cloud.projectId ?? "default",
    metadata: {
      ...(typeof (opts.result as { metadata?: unknown }).metadata === "object"
        ? ((opts.result as { metadata?: Record<string, unknown> }).metadata ?? {})
        : {}),
      uploadMode,
      commit: process.env.GITHUB_SHA ?? process.env.CI_COMMIT_SHA,
      branch: process.env.GITHUB_REF_NAME ?? process.env.CI_COMMIT_REF_NAME,
    },
  };

  try {
    const res = await fetch(`${base}/api/v1/runs?uploadMode=${uploadMode}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "none",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, error: `HTTP ${res.status}: ${text}` };
    }
    const data = (await res.json()) as { id?: string; runId?: string };
    return { ok: true, id: data.id ?? data.runId };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
