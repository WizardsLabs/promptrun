import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * First non-empty trimmed value among these environment variables.
 * Blank strings are treated as unset.
 */
export function envValue(...names: string[]): string | undefined {
  for (const name of names) {
    const trimmed = process.env[name]?.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

/**
 * Load `cwd/.env` into `process.env`.
 * A variable already set in the environment is left as-is, including a blank value.
 * Blank assignments in the file are ignored. Missing files are ignored.
 */
export function loadDotEnv(cwd: string = process.cwd()): void {
  const file = resolve(cwd, ".env");
  if (!existsSync(file)) return;
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return;
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  for (const raw of text.split(/\r?\n/)) {
    const parsed = parseEnvLine(raw);
    if (!parsed || parsed.value === "") continue;
    if (process.env[parsed.key] !== undefined) continue;
    process.env[parsed.key] = parsed.value;
  }
}

function parseEnvLine(raw: string): { key: string; value: string } | undefined {
  let line = raw.trim();
  if (!line || line.startsWith("#")) return undefined;
  if (line.startsWith("export ")) line = line.slice("export ".length).trim();
  const eq = line.indexOf("=");
  if (eq <= 0) return undefined;
  const key = line.slice(0, eq).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return undefined;
  return { key, value: readEnvValue(line.slice(eq + 1).trim()) };
}

function readEnvValue(raw: string): string {
  if (raw.startsWith('"')) {
    let out = "";
    for (let i = 1; i < raw.length; i++) {
      const ch = raw[i];
      if (ch === "\\") {
        const next = raw[++i];
        if (next === "n") out += "\n";
        else if (next === "r") out += "\r";
        else if (next === "t") out += "\t";
        else if (next === undefined) out += "\\";
        else out += next;
        continue;
      }
      if (ch === '"') return out;
      out += ch;
    }
    return out;
  }
  if (raw.startsWith("'")) {
    const end = raw.indexOf("'", 1);
    return end === -1 ? raw.slice(1) : raw.slice(1, end);
  }
  const comment = raw.search(/\s+#/);
  return (comment === -1 ? raw : raw.slice(0, comment)).trim();
}
