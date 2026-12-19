import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { envValue, loadDotEnv } from "./dotenv.js";

const dirs: string[] = [];
const touched = new Set<string>();

function remember(name: string): void {
  if (!touched.has(name)) {
    touched.add(name);
    const current = process.env[name];
    saved.set(name, current);
  }
}

const saved = new Map<string, string | undefined>();

function setEnv(name: string, value: string | undefined): void {
  remember(name);
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

afterEach(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  dirs.length = 0;
  for (const [name, value] of saved) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  saved.clear();
  touched.clear();
});

describe("loadDotEnv", () => {
  it("reads KEY=VALUE pairs and ignores comments", () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-dotenv-"));
    dirs.push(dir);
    setEnv("PROMPTRUN_CLOUD_TOKEN", undefined);
    setEnv("PROMPTRUN_CLOUD_URL", undefined);
    writeFileSync(
      join(dir, ".env"),
      [
        "# cloud",
        "export PROMPTRUN_CLOUD_URL=https://promptrun.wizardslabs.com",
        "PROMPTRUN_CLOUD_TOKEN='tok en'",
        "QUOTED=\"a\\nb\"",
        "NOTE=value # trailing",
        "BLANK=",
        "not a pair",
        "",
      ].join("\n"),
      "utf8",
    );
    setEnv("QUOTED", undefined);
    setEnv("NOTE", undefined);
    setEnv("BLANK", undefined);

    loadDotEnv(dir);

    expect(process.env.PROMPTRUN_CLOUD_URL).toBe(
      "https://promptrun.wizardslabs.com",
    );
    expect(process.env.PROMPTRUN_CLOUD_TOKEN).toBe("tok en");
    expect(process.env.QUOTED).toBe("a\nb");
    expect(process.env.NOTE).toBe("value");
    expect(process.env.BLANK).toBeUndefined();
  });

  it("keeps variables that are already set", () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-dotenv-"));
    dirs.push(dir);
    setEnv("PROMPTRUN_CLOUD_TOKEN", "from-shell");
    writeFileSync(join(dir, ".env"), "PROMPTRUN_CLOUD_TOKEN=from-file\n", "utf8");

    loadDotEnv(dir);

    expect(process.env.PROMPTRUN_CLOUD_TOKEN).toBe("from-shell");
  });

  it("ignores a missing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "promptrun-dotenv-"));
    dirs.push(dir);
    expect(() => loadDotEnv(dir)).not.toThrow();
  });
});

describe("envValue", () => {
  it("skips blank values and returns the first set name", () => {
    setEnv("PROMPTRUN_CLOUD_TOKEN", "  ");
    setEnv("NOMBRE_CLOUD_TOKEN", "legacy");
    expect(envValue("PROMPTRUN_CLOUD_TOKEN", "NOMBRE_CLOUD_TOKEN")).toBe(
      "legacy",
    );
  });
});
