// Copied from roughbook-backend by scripts/sync-rules.mjs; do not edit (src/utils/text/patterns.ts).
// Checked by the backend under its own compiler options, so not by the studio here:
// @ts-nocheck
// Counting and matching words in text.

/** The text with every regular-expression character escaped, to match it literally. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** How many times a global pattern matches the text. */
export function countMatches(text: string, pattern: RegExp): number {
  return [...text.matchAll(pattern)].length;
}

/** "1 time" or "3 times". */
export function timesWord(n: number): string {
  return n === 1 ? '1 time' : `${n} times`;
}
