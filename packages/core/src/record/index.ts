import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { maskPII } from "../engine/pii.js";

export interface RecordingEntry {
  key: string;
  request: unknown;
  response: unknown;
  recordedAt: string;
}

export interface Recorder {
  enabled: boolean;
  get(key: string): RecordingEntry | undefined;
  put(key: string, request: unknown, response: unknown): void;
  flush(): void;
}

function hashKey(input: unknown): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export function createRecorder(opts: {
  enabled: boolean;
  dir: string;
  suite?: string;
  mask?: boolean;
}): Recorder {
  const file = join(opts.dir, `${opts.suite ?? "default"}.json`);
  let store: Record<string, RecordingEntry> = {};

  if (opts.enabled && existsSync(file)) {
    try {
      store = JSON.parse(readFileSync(file, "utf8")) as Record<string, RecordingEntry>;
    } catch {
      store = {};
    }
  }

  return {
    enabled: opts.enabled,
    get(key: string) {
      return store[key];
    },
    put(key: string, request: unknown, response: unknown) {
      if (!opts.enabled) return;
      const sanitized =
        opts.mask !== false && typeof response === "object" && response !== null
          ? JSON.parse(maskPII(JSON.stringify(response)))
          : typeof response === "string" && opts.mask !== false
            ? maskPII(response)
            : response;
      store[key] = {
        key,
        request,
        response: sanitized,
        recordedAt: new Date().toISOString(),
      };
    },
    flush() {
      if (!opts.enabled) return;
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(store, null, 2));
    },
  };
}

export function recordingKey(parts: unknown): string {
  return hashKey(parts);
}

/** Global recorder used by targets when recording is active. */
let activeRecorder: Recorder | null = null;

export function setActiveRecorder(r: Recorder | null): void {
  activeRecorder = r;
}

export function getActiveRecorder(): Recorder | null {
  return activeRecorder;
}
