import { readFileSync } from "node:fs";
import { addTest, getCurrentSuite, type TestFn } from "./registry.js";

export interface TestOptions {
  tags?: string[];
  timeout?: number;
  /** Run this test N times (overrides config defaults; CLI `--repeat` still wins) */
  repeat?: number;
  /** Minimum fraction of repeats that must pass (overrides config defaults) */
  passRate?: number;
  /** Majority votes for judge assertions in this test (overrides `judge.votes`) */
  judgeVotes?: number;
}

function register(
  title: string,
  fnOrOpts: TestFn | TestOptions,
  maybeFn?: TestFn,
  each?: { index: number; data: unknown },
): void {
  const opts: TestOptions =
    typeof fnOrOpts === "function" ? {} : (fnOrOpts ?? {});
  const fn = typeof fnOrOpts === "function" ? fnOrOpts : maybeFn;
  if (!fn) throw new Error("test() requires a function body");
  const suite = getCurrentSuite();
  addTest({
    suite: suite?.title ?? "(root)",
    title: each ? `${title} [${each.index}]` : title,
    fn,
    tags: [...(suite?.tags ?? []), ...(opts.tags ?? [])],
    eachIndex: each?.index,
    eachData: each?.data,
    repeat: opts.repeat,
    passRate: opts.passRate,
    judgeVotes: opts.judgeVotes,
    timeout: opts.timeout,
  });
}

function parseEachFile(path: string): unknown[] {
  const raw = readFileSync(path, "utf8");
  if (path.endsWith(".jsonl")) {
    return raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l) as unknown);
  }
  if (path.endsWith(".json")) {
    const data = JSON.parse(raw) as unknown;
    if (Array.isArray(data)) return data;
    throw new Error(`JSON each file must be an array: ${path}`);
  }
  // CSV: first row headers
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = splitCsv(lines[0]!);
  return lines.slice(1).map((line) => {
    const cols = splitCsv(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? "";
    });
    return row;
  });
}

function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

type EachFn<T> = (row: T, index: number) => void | Promise<void>;

function eachImpl<T>(
  title: string,
  rows: T[] | string,
  fn: EachFn<T>,
  opts?: TestOptions,
): void {
  const data = typeof rows === "string" ? (parseEachFile(rows) as T[]) : rows;
  data.forEach((row, index) => {
    register(
      title,
      opts ?? {},
      async () => {
        await fn(row, index);
      },
      { index, data: row },
    );
  });
}

type EachCallable<T> = {
  (title: string, fn: EachFn<T>): void;
  (title: string, opts: TestOptions, fn: EachFn<T>): void;
};

function makeEachBinder<T>(rows: T[] | string): EachCallable<T> {
  return ((title: string, fnOrOpts: EachFn<T> | TestOptions, maybeFn?: EachFn<T>) => {
    if (typeof fnOrOpts === "function") {
      eachImpl(title, rows, fnOrOpts);
    } else {
      if (!maybeFn) throw new Error("test.each requires a function");
      eachImpl(title, rows, maybeFn, fnOrOpts);
    }
  }) as EachCallable<T>;
}

export interface TestFnWithEach {
  (title: string, fn: TestFn): void;
  (title: string, opts: TestOptions, fn: TestFn): void;
  each: {
    /** Vitest-style: test.each(rows)(title, fn) */
    <T>(rows: T[] | string): EachCallable<T>;
    /** Direct: test.each(title, rows, fn) */
    <T>(title: string, rows: T[] | string, fn: EachFn<T>): void;
    <T>(
      title: string,
      rows: T[] | string,
      opts: TestOptions,
      fn: EachFn<T>,
    ): void;
  };
}

function eachEntry(...args: unknown[]): EachCallable<unknown> | void {
  // test.each(rows) → binder
  if (args.length === 1) {
    return makeEachBinder(args[0] as unknown[] | string);
  }
  // test.each(title, rows, fn)
  // test.each(title, rows, opts, fn)
  const title = args[0] as string;
  const rows = args[1] as unknown[] | string;
  if (typeof args[2] === "function") {
    eachImpl(title, rows, args[2] as EachFn<unknown>);
    return;
  }
  if (typeof args[3] === "function") {
    eachImpl(
      title,
      rows,
      args[3] as EachFn<unknown>,
      args[2] as TestOptions,
    );
    return;
  }
  throw new Error("test.each requires a function");
}

export const test: TestFnWithEach = Object.assign(
  (title: string, fnOrOpts: TestFn | TestOptions, maybeFn?: TestFn) => {
    register(title, fnOrOpts, maybeFn);
  },
  {
    each: eachEntry as TestFnWithEach["each"],
  },
);
