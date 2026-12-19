export interface WebhookGraderOptions {
  input?: string;
  expected?: string;
  threshold?: number;
  headers?: Record<string, string>;
}

export interface WebhookGrade {
  passed: boolean;
  score?: number;
  rationale?: string;
}

/**
 * POST the response to a customer grader. Fail closed on HTTP or parse errors.
 * Pass when `passed` is true, or when `score` meets `threshold` (default 0.5).
 */
export async function gradeWebhook(
  url: string,
  payload: {
    input?: string;
    actual: string;
    expected?: string;
    toolCalls?: unknown;
  },
  options: WebhookGraderOptions = {},
): Promise<WebhookGrade> {
  const threshold = options.threshold ?? 0.5;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    return {
      passed: false,
      rationale: err instanceof Error ? err.message : "webhook request failed",
    };
  }
  if (!res.ok) {
    return { passed: false, rationale: `webhook HTTP ${res.status}` };
  }
  let body: { passed?: boolean; score?: number; rationale?: string };
  try {
    body = (await res.json()) as typeof body;
  } catch {
    return { passed: false, rationale: "webhook returned non-JSON" };
  }
  const score = typeof body.score === "number" ? body.score : undefined;
  const passed =
    body.passed === true ||
    (body.passed !== false && score !== undefined && score >= threshold);
  return {
    passed,
    score,
    rationale:
      body.rationale ??
      (passed ? "webhook passed" : "webhook did not pass"),
  };
}
