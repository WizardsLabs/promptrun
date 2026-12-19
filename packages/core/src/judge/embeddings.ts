import { createHash } from "node:crypto";

const DIM = 64;

export interface EmbedOptions {
  apiKey?: string;
  model?: string;
  baseUrl?: string;
  /**
   * When true, a missing key or failed embeddings call throws instead of
   * returning a mock vector. Live judge configs set this by default.
   */
  failOnFallback?: boolean;
}

/** Deterministic mock embedding from text hash — good for offline demos. */
export function mockEmbed(text: string): number[] {
  const vec = new Array<number>(DIM).fill(0);
  const normalized = text.toLowerCase().trim();
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    vec[i % DIM]! += ((code * (i + 1)) % 97) / 97;
  }
  const hash = createHash("sha256").update(normalized).digest();
  for (let i = 0; i < DIM; i++) {
    vec[i]! += (hash[i % hash.length]! / 255) * 0.1;
  }
  return l2Normalize(vec);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i]!;
    const y = b[i]!;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function l2Normalize(v: number[]): number[] {
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return v.map((x) => x / norm);
}

function embeddingsFailClosed(opts?: EmbedOptions): boolean {
  if (opts?.failOnFallback === true) return true;
  if (opts?.failOnFallback === false) return false;
  return false;
}

export class EmbeddingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EmbeddingError";
  }
}

export async function embed(
  text: string,
  opts?: EmbedOptions,
): Promise<number[]> {
  const apiKey = opts?.apiKey ?? process.env.OPENAI_API_KEY;
  const closed = embeddingsFailClosed(opts);
  if (!apiKey) {
    if (closed) throw new EmbeddingError("embeddings failed closed: no API key");
    return mockEmbed(text);
  }

  const baseUrl = opts?.baseUrl ?? "https://api.openai.com/v1";
  const model = opts?.model ?? "text-embedding-3-small";
  try {
    const res = await fetch(`${baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model, input: text }),
    });
    if (!res.ok) {
      if (closed) {
        throw new EmbeddingError(`embeddings failed closed: HTTP ${res.status}`);
      }
      return mockEmbed(text);
    }
    const data = (await res.json()) as {
      data?: Array<{ embedding: number[] }>;
    };
    const emb = data.data?.[0]?.embedding;
    if (!emb) {
      if (closed) throw new EmbeddingError("embeddings failed closed: empty response");
      return mockEmbed(text);
    }
    return emb;
  } catch (e) {
    if (e instanceof EmbeddingError) throw e;
    if (closed) {
      throw new EmbeddingError(
        `embeddings failed closed: ${e instanceof Error ? e.message : "fetch failed"}`,
      );
    }
    return mockEmbed(text);
  }
}

export async function similarity(
  a: string,
  b: string,
  opts?: EmbedOptions,
): Promise<number> {
  const [ea, eb] = await Promise.all([embed(a, opts), embed(b, opts)]);
  return cosineSimilarity(ea, eb);
}
