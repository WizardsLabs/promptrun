/**
 * Writes commit-friendly VCR fixtures for the record-replay example.
 *
 * Keys must match packages/core recordingKey({ ... }) shapes used by
 * target.http / target.provider. Re-run after changing prompts or models:
 *
 *   pnpm fixtures:generate
 */
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

function recordingKey(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = join(root, "fixtures", "recordings", "run.json");

const httpUrl = "http://127.0.0.1:9/api/chat";
const model = "gpt-4o-mini";
const system = "You are a concise support assistant.";

const entries: Record<
  string,
  { key: string; request: unknown; response: unknown; recordedAt: string }
> = {};

function put(key: string, request: unknown, response: unknown): void {
  entries[key] = {
    key,
    request,
    response,
    recordedAt: "2026-01-01T00:00:00.000Z",
  };
}

// --- HTTP fixtures (history always [] for bare ask) ---
{
  const prompt = "Can I get a refund on my order?";
  const body = { message: prompt };
  const key = recordingKey({ url: httpUrl, body, history: [] });
  put(key, body, {
    reply:
      "Yes — you can request a refund within 30 days with your order number.",
    mock: true,
  });
}
{
  const prompt = "Where is my package?";
  const body = { message: prompt };
  const key = recordingKey({ url: httpUrl, body, history: [] });
  put(key, body, {
    reply: "Your package is in transit. Tracking updates every few hours.",
    mock: true,
  });
}

// --- Provider fixture (system + user messages, no AskOptions) ---
{
  const messages = [
    { role: "system", content: system },
    { role: "user", content: "What are your store hours?" },
  ];
  const key = recordingKey({ model, messages, options: undefined });
  put(key, messages, {
    text: "We are open Monday–Friday, 9am–6pm Eastern.",
    toolCalls: [],
    mock: true,
  });
}

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(entries, null, 2)}\n`);
console.log(`Wrote ${Object.keys(entries).length} fixtures → ${outFile}`);
