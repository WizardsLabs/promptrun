/** Common PII patterns for masking / detection. */
const PATTERNS: Array<{ name: string; re: RegExp }> = [
  { name: "email", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
  {
    name: "phone",
    re: /\b(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b/g,
  },
  {
    name: "ssn",
    re: /\b\d{3}-\d{2}-\d{4}\b/g,
  },
  {
    name: "credit_card",
    re: /\b(?:\d[ -]*?){13,19}\b/g,
  },
  {
    name: "ip",
    re: /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g,
  },
];

export function findPII(text: string): string[] {
  const found = new Set<string>();
  for (const { name, re } of PATTERNS) {
    re.lastIndex = 0;
    if (re.test(text)) found.add(name);
  }
  return [...found];
}

export function containsPII(text: string): boolean {
  return findPII(text).length > 0;
}

export function maskPII(text: string): string {
  let out = text;
  for (const { name, re } of PATTERNS) {
    re.lastIndex = 0;
    out = out.replace(re, `[REDACTED_${name.toUpperCase()}]`);
  }
  return out;
}
