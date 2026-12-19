import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface CacheConfig {
  /** Directory for cache entries. Default `.promptrun/cache`. */
  dir?: string;
  /** Cache judge results. Default true when cache is enabled. */
  judge?: boolean;
  /** Cache target responses. Default true when cache is enabled. */
  target?: boolean;
}

interface ActiveCache {
  dir: string;
  judge: boolean;
  target: boolean;
}

let active: ActiveCache | null = null;

export function setActiveCache(config: CacheConfig | null, cwd = process.cwd()): void {
  if (!config) {
    active = null;
    return;
  }
  const dir = config.dir ?? ".promptrun/cache";
  active = {
    dir: dir.startsWith("/") ? dir : join(cwd, dir),
    judge: config.judge !== false,
    target: config.target !== false,
  };
  mkdirSync(active.dir, { recursive: true });
}

export function getActiveCache(): ActiveCache | null {
  return active;
}

export function cacheKey(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function pathFor(key: string): string | null {
  if (!active) return null;
  return join(active.dir, `${key}.json`);
}

export function readCache<T>(kind: "judge" | "target", parts: unknown): T | undefined {
  if (!active) return undefined;
  if (kind === "judge" && !active.judge) return undefined;
  if (kind === "target" && !active.target) return undefined;
  const file = pathFor(cacheKey({ kind, parts }));
  if (!file || !existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

export function writeCache(kind: "judge" | "target", parts: unknown, value: unknown): void {
  if (!active) return;
  if (kind === "judge" && !active.judge) return;
  if (kind === "target" && !active.target) return;
  const file = pathFor(cacheKey({ kind, parts }));
  if (!file) return;
  mkdirSync(active.dir, { recursive: true });
  writeFileSync(file, JSON.stringify(value), "utf8");
}
