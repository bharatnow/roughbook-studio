// Copied from roughbook-backend by scripts/sync-rules.mjs; do not edit (src/utils/text/lines.ts).
// Checked by the backend under its own compiler options, so not by the studio here:
// @ts-nocheck
/** Text on one line: every run of whitespace becomes one space, and the ends are trimmed. */
export function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** A string on one line and cut to `max` characters; '' for anything that is not a string. */
export function clippedLine(value: unknown, max: number): string {
  return typeof value === 'string' ? oneLine(value).slice(0, max) : '';
}

/** `text` as it is when it fits in `max` characters, else cut to fit with an ellipsis. */
export function clipWithEllipsis(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** A list in plain words: "a", "a and b", "a, b and c"; '' for none. */
export function andList(items: readonly string[]): string {
  return items.length < 2
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
