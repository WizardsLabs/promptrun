import { pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { PromptRunConfig } from "../types/config.js";
import { DEFAULT_CONFIG, defineConfig } from "./define-config.js";

const CONFIG_FILES = [
  "promptrun.config.ts",
  "promptrun.config.js",
  "promptrun.config.mjs",
];

export async function loadConfig(
  cwd: string = process.cwd(),
): Promise<PromptRunConfig> {
  for (const name of CONFIG_FILES) {
    const full = resolve(cwd, name);
    if (!existsSync(full)) continue;
    const mod = await import(pathToFileURL(full).href);
    const cfg = (mod.default ?? mod.config ?? mod) as PromptRunConfig;
    return defineConfig(cfg);
  }
  return { ...DEFAULT_CONFIG };
}
