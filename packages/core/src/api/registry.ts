export type TestFn = () => void | Promise<void>;

export interface RegisteredTest {
  suite: string;
  title: string;
  fn: TestFn;
  tags: string[];
  file?: string;
  eachIndex?: number;
  eachData?: unknown;
  /** Per-test repeat count (overrides defaults; CLI --repeat still wins) */
  repeat?: number;
  /** Per-test minimum pass rate across repeats */
  passRate?: number;
  /** Per-test judge majority votes (overrides judge.votes) */
  judgeVotes?: number;
  timeout?: number;
}

export interface RegisteredSuite {
  title: string;
  tags: string[];
  tests: RegisteredTest[];
  file?: string;
}

const suites: RegisteredSuite[] = [];
let currentSuite: RegisteredSuite | null = null;

export function resetRegistry(): void {
  suites.length = 0;
  currentSuite = null;
}

export function getSuites(): RegisteredSuite[] {
  return suites;
}

export function beginSuite(title: string, tags: string[] = []): RegisteredSuite {
  const suite: RegisteredSuite = { title, tags, tests: [] };
  suites.push(suite);
  currentSuite = suite;
  return suite;
}

export function endSuite(): void {
  currentSuite = null;
}

export function getCurrentSuite(): RegisteredSuite | null {
  return currentSuite;
}

export function addTest(test: RegisteredTest): void {
  if (!currentSuite) {
    beginSuite("(root)");
  }
  currentSuite!.tests.push(test);
  // also keep suite title on test
  test.suite = currentSuite!.title;
}
