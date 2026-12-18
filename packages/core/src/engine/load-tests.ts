import { pathToFileURL } from "node:url";
import { resetRegistry, getSuites, type RegisteredSuite } from "../api/registry.js";

let loadGeneration = 0;

/**
 * Load test files. Prefer tsx register / dynamic import.
 * Caller should ensure tsx is available for .ts files.
 *
 * Each call resets the suite registry and cache-busts ESM imports so watch mode
 * (and repeated `promptrun open` reloads) pick up added/renamed/edited tests.
 */
export async function loadTestFiles(files: string[]): Promise<RegisteredSuite[]> {
  resetRegistry();
  loadGeneration += 1;
  const bustToken = `${Date.now()}-${loadGeneration}-${Math.random().toString(36).slice(2, 8)}`;
  for (const file of files) {
    const url = pathToFileURL(file).href;
    // Unique query per load — Node ESM caches by full URL
    const bust = `${url}?promptrunReload=${bustToken}`;
    await import(bust);
  }
  return getSuites();
}
