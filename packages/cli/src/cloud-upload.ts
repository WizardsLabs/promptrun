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

export const DEFAULT_CLOUD_URL = "https://cloud.promptrun.dev";

let warnedLegacyToken = false;

/**
 * `PROMPTRUN_CLOUD_TOKEN`, or the deprecated `NOMBRE_CLOUD_TOKEN` with a
 * one-time warning. The alias is removed in 2.0.0.
 */
export function cloudTokenFromEnv(): string | undefined {
  const token = envValue("PROMPTRUN_CLOUD_TOKEN");
  if (token) return token;
  const legacy = envValue("NOMBRE_CLOUD_TOKEN");
  if (legacy && !warnedLegacyToken) {
    warnedLegacyToken = true;
    console.warn(
      "PromptRun: NOMBRE_CLOUD_TOKEN is deprecated and will be removed in 2.0.0. Rename it to PROMPTRUN_CLOUD_TOKEN.",
    );
  }
  return legacy;
}

/**
 * Upload a run to PromptRun Cloud.
 *
 * Token: explicit `token`, then `PROMPTRUN_CLOUD_TOKEN`
 * (deprecated alias `NOMBRE_CLOUD_TOKEN`), then `config.cloud.apiKey`.
 * Without a token nothing is sent.
 * Call `loadDotEnv` first so a project `.env` can supply the variables
 * when they are not already set in the environment.
 *
 * URL: explicit `endpoint`, then `PROMPTRUN_CLOUD_URL`,
 * then `config.cloud.endpoint`, then https://cloud.promptrun.dev.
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
    cloudTokenFromEnv() ??
    nonEmpty(cloud.apiKey);
  if (!token) {
    return {
      ok: false,
      error:
        "No Cloud token. Set PROMPTRUN_CLOUD_TOKEN (environment or .env), cloud.apiKey, or pass --token.",
    };
  }
  const base = (
    nonEmpty(opts.endpoint) ??
    envValue("PROMPTRUN_CLOUD_URL") ??
    nonEmpty(cloud.endpoint) ??
    DEFAULT_CLOUD_URL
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
