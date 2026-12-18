import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Discover all `*.llm.ts` files under testDir (recursive). */
export function discoverTests(testDir: string): string[] {
  const results: string[] = [];

  function walk(dir: string): void {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry === "node_modules" || entry === "dist" || entry === ".promptrun") {
        continue;
      }
      const full = join(dir, entry);
      let st;
      try {
        st = statSync(full);
      } catch {
        continue;
      }
      if (st.isDirectory()) walk(full);
      else if (entry.endsWith(".llm.ts") || entry.endsWith(".llm.js")) {
        results.push(full);
      }
    }
  }

  walk(testDir);
  return results.sort();
}

export function relativize(files: string[], cwd: string): string[] {
  return files.map((f) => relative(cwd, f));
}
