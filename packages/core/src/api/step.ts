import { recordStep } from "../engine/context.js";

export async function step<T>(
  name: string,
  fn: () => T | Promise<T>,
): Promise<T> {
  recordStep(name);
  return await fn();
}
