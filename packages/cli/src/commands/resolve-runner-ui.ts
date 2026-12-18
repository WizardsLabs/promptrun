import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_NAME = "@promptrun/runner-ui";

function isRunnerUiDir(dir: string): boolean {
  const pkgPath = join(dir, "package.json");
  if (!existsSync(pkgPath)) return false;
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { name?: string };
    return pkg.name === PACKAGE_NAME;
  } catch {
    return false;
  }
}

/**
 * Locate `@promptrun/runner-ui` for local monorepo / workspace installs.
 * Returns null when the visual runner package is not available next to the CLI.
 */
export function resolveRunnerUiDir(cwd: string = process.cwd()): string | null {
  const candidates: string[] = [];

  try {
    const here = dirname(fileURLToPath(import.meta.url));
    // dist/commands → packages/cli/dist/commands → ../../runner-ui
    candidates.push(join(here, "..", "..", "..", "runner-ui"));
    // src/commands when run via tsx
    candidates.push(join(here, "..", "..", "runner-ui"));
  } catch {
    // ignore
  }

  let dir = cwd;
  for (let i = 0; i < 10; i++) {
    candidates.push(join(dir, "packages", "runner-ui"));
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  for (const base of [cwd, process.cwd()]) {
    try {
      const require = createRequire(join(base, "package.json"));
      const pkgJson = require.resolve(`${PACKAGE_NAME}/package.json`);
      candidates.push(dirname(pkgJson));
    } catch {
      // not resolvable from this base
    }
  }

  for (const candidate of candidates) {
    if (isRunnerUiDir(candidate)) return candidate;
  }
  return null;
}
