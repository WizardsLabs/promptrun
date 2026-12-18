import { beginSuite, endSuite } from "./registry.js";

export interface SuiteOptions {
  tags?: string[];
}

export function suite(
  title: string,
  fnOrOpts: (() => void) | SuiteOptions,
  maybeFn?: () => void,
): void {
  const opts: SuiteOptions =
    typeof fnOrOpts === "function" ? {} : (fnOrOpts ?? {});
  const fn = typeof fnOrOpts === "function" ? fnOrOpts : maybeFn;
  if (!fn) throw new Error("suite() requires a function body");
  beginSuite(title, opts.tags ?? []);
  try {
    fn();
  } finally {
    endSuite();
  }
}
