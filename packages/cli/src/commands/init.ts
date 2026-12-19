import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Resolve packaged `templates/` next to the CLI package root (src or dist). */
export function resolveTemplatesDir(fromUrl: string = import.meta.url): string {
  const here = dirname(fileURLToPath(fromUrl));
  const candidates = [
    // dist/commands → ../../templates  |  src/commands → ../../templates
    join(here, "..", "..", "templates"),
    // defensive: one level higher if layout shifts
    join(here, "..", "..", "..", "templates"),
  ];
  for (const dir of candidates) {
    if (existsSync(join(dir, "promptrun.config.ts"))) return dir;
  }
  throw new Error(
    `PromptRun templates/ not found (looked in ${candidates.join(", ")}). Reinstall @promptrun/cli.`,
  );
}

function copyIfMissing(src: string, dest: string, label: string): boolean {
  if (existsSync(dest)) {
    console.log(`${label} already exists — skipped`);
    return false;
  }
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, readFileSync(src));
  console.log(`Created ${label}`);
  return true;
}

export interface InitResult {
  templatesDir: string;
  created: string[];
  skipped: string[];
}

/**
 * Scaffold config + smoke / rag / agent test skeletons from packaged templates/.
 * Idempotent: existing files are left untouched.
 */
export async function initCommand(cwd: string = process.cwd()): Promise<InitResult> {
  const templatesDir = resolveTemplatesDir();
  const created: string[] = [];
  const skipped: string[] = [];

  const configSrc = join(templatesDir, "promptrun.config.ts");
  const configDest = join(cwd, "promptrun.config.ts");
  if (copyIfMissing(configSrc, configDest, "promptrun.config.ts")) {
    created.push("promptrun.config.ts");
  } else {
    skipped.push("promptrun.config.ts");
  }

  const envExample = ".env.example";
  if (
    copyIfMissing(
      join(templatesDir, envExample),
      join(cwd, envExample),
      envExample,
    )
  ) {
    created.push(envExample);
  } else {
    skipped.push(envExample);
  }

  const testsSrcDir = join(templatesDir, "tests");
  const testsDestDir = join(cwd, "tests");
  mkdirSync(testsDestDir, { recursive: true });

  const skeletonFiles = readdirSync(testsSrcDir)
    .filter((f) => f.endsWith(".llm.ts"))
    .sort();

  for (const file of skeletonFiles) {
    const label = `tests/${file}`;
    if (copyIfMissing(join(testsSrcDir, file), join(testsDestDir, file), label)) {
      created.push(label);
    } else {
      skipped.push(label);
    }
  }

  mkdirSync(join(cwd, ".promptrun", "results"), { recursive: true });

  console.log("");
  console.log(
    "Cloud: copy .env.example to .env and set PROMPTRUN_CLOUD_URL and PROMPTRUN_CLOUD_TOKEN.",
  );
  console.log("Skeletons: smoke · rag · agent (tagged for --tag filters)");
  console.log("  promptrun run");
  console.log("  promptrun run --tag smoke");
  console.log("  promptrun run --tag rag");
  console.log("  promptrun run --tag agent");
  console.log("Done.");

  return { templatesDir, created, skipped };
}
