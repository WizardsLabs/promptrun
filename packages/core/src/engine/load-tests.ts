import { pathToFileURL } from "node:url";
import { resetRegistry, getSuites, type RegisteredSuite } from "../api/registry.js";

/**
 * Load test files. Prefer tsx register / dynamic import.
 * Caller should ensure tsx is available for .ts files.
 */
export async function loadTestFiles(files: string[]): Promise<RegisteredSuite[]> {
  resetRegistry();
  for (const file of files) {
    const url = pathToFileURL(file).href;
    // bust cache for watch/repeat scenarios
    const bust = `${url}?t=${Date.now()}`;
    await import(bust);
  }
  return getSuites();
}
