import type { PromptRunConfig, RunResult } from "@promptrun/core";

export interface CloudUploadOptions {
  result: RunResult;
  config: PromptRunConfig;
  /** Force upload even if config.cloud.enabled is false */
  force?: boolean;
}

/**
 * Upload a run to PromptRun Cloud (self-hosted or hosted).
 * Uses PROMPTRUN_CLOUD_TOKEN / config.cloud.apiKey and PROMPTRUN_CLOUD_URL / config.cloud.endpoint.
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
    process.env.PROMPTRUN_CLOUD_TOKEN ??
    process.env.NOMBRE_CLOUD_TOKEN ??
    cloud.apiKey ??
    "promptrun_dev_token";
  const base = (
    process.env.PROMPTRUN_CLOUD_URL ??
    cloud.endpoint ??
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
