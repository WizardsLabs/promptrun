/**
 * Partial deep match: every key/value in `expected` must appear in `actual`.
 * Extra keys on `actual` are allowed. Arrays require the same length; each
 * element is matched with the same rules. RegExp expected values test strings.
 */
export function partialDeepMatch(actual: unknown, expected: unknown): boolean {
  if (Object.is(actual, expected)) return true;

  if (expected instanceof RegExp) {
    return typeof actual === "string" && expected.test(actual);
  }

  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) {
      return false;
    }
    return expected.every((item, i) => partialDeepMatch(actual[i], item));
  }

  if (expected && typeof expected === "object") {
    if (!actual || typeof actual !== "object" || Array.isArray(actual)) {
      return false;
    }
    const actualObj = actual as Record<string, unknown>;
    const expectedObj = expected as Record<string, unknown>;
    return Object.keys(expectedObj).every(
      (key) =>
        Object.prototype.hasOwnProperty.call(actualObj, key) &&
        partialDeepMatch(actualObj[key], expectedObj[key]),
    );
  }

  return false;
}

/** Build a predicate that partial-deep-matches against `expected`. */
export function matchPartial(
  expected: unknown,
): (actual: unknown) => boolean {
  return (actual) => partialDeepMatch(actual, expected);
}

/**
 * Match a tool `result` (or any value) against a matcher:
 * - function → predicate
 * - RegExp → test string results
 * - plain object → {@link partialDeepMatch}
 * - otherwise → deep equality (including arrays / primitives)
 */
export function matchesToolResult(
  actual: unknown,
  matcher: unknown,
): boolean {
  if (typeof matcher === "function") {
    return Boolean((matcher as (value: unknown) => boolean)(actual));
  }
  if (matcher instanceof RegExp) {
    return typeof actual === "string" && matcher.test(actual);
  }
  if (matcher && typeof matcher === "object" && !Array.isArray(matcher)) {
    return partialDeepMatch(actual, matcher);
  }
  return deepEqual(actual, matcher);
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a && b && typeof a === "object") {
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const ao = a as Record<string, unknown>;
    const bo = b as Record<string, unknown>;
    const keys = new Set([...Object.keys(ao), ...Object.keys(bo)]);
    for (const k of keys) {
      if (!deepEqual(ao[k], bo[k])) return false;
    }
    return true;
  }
  return false;
}
