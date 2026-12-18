import { createHash } from "node:crypto";

/** Stable test ID derived from suite + title (+ optional index for each). */
export function stableTestId(
  suite: string,
  title: string,
  index?: number,
): string {
  const raw = index === undefined ? `${suite}::${title}` : `${suite}::${title}::${index}`;
  const hash = createHash("sha256").update(raw).digest("hex").slice(0, 12);
  const slug = `${suite}/${title}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
  return `${slug}-${hash}`;
}

export function runId(): string {
  const ts = new Date().toISOString().replace(/[:.]/g, "-");
  const rand = createHash("sha256")
    .update(`${Date.now()}-${Math.random()}`)
    .digest("hex")
    .slice(0, 8);
  return `run-${ts}-${rand}`;
}
