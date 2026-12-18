import { register } from "node:module";
import { pathToFileURL } from "node:url";

try {
  register("tsx/esm", pathToFileURL("./"));
} catch {
  // Fallback: rely on tsx binary wrapper or preloaded loader
}
