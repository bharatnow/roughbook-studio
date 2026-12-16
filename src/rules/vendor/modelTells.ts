// Copied from roughbook-backend by scripts/sync-rules.mjs; do not edit (src/utils/rules/modelTells.ts).
// Checked by the backend under its own compiler options, so not by the studio here:
// @ts-nocheck
// Shaped by: ROUGHBOOK-METHODS-PLAN.md (D3), ROUGHBOOK-STUDIO-POWER-PLAN.md (SP1), ROUGHBOOK-CLARITY-PLAN.md (C3).
// The defaults today's models fall back on, which make a design read as generated. Data, not method
// text: the list ages within a year, so review
// it at every model release. Each tell is a default: on when the maker says nothing, lifted when
// the
// maker's own words ask for it (rules/houseRules.ts decides which, by code). No studio switch
// lifts one. Their words live in the rules registry (registry/sketch.ts, TELL_TEXT).
import { TELL_TEXT } from './registrySketch.js';

export type ModelTell = {
  id: string;
  text: string;
  /** When Roughbook started flagging it. */
  since: string;
};

/** The tells in the order the rules block lists them; their words are TELL_TEXT's. */
const TELL_ORDER = [
  'default-sans',
  'purple-gradient',
  'cream-serif-terracotta',
  'black-acid-green',
  'identical-cards',
  'eyebrow-everywhere',
  'decorative-numbering',
  'middle-dot-meta',
  'arrow-links',
  'fake-screenshot',
  'gradient-text',
  'ambient-backgrounds',
  'em-dashes'
] as const;

export const MODEL_TELLS: ModelTell[] = TELL_ORDER.map(id => ({
  id,
  text: TELL_TEXT[id],
  since: '2026-10-13'
}));

/**
 * The tells a web sketch's rules still list (ROUGHBOOK-HARNESS-PLAN.md, H5). The owner's blind
 * pairs preferred or tied the sketch prompt without the list in 5 of 6; but without it every
 * agent first joined meta with middle dots, which check_build then flagged, so that one line is
 * kept. The others stay house defaults: the detector, the critic and the local prompts still
 * hold them.
 */
export const SKETCH_TELL_IDS: readonly string[] = ['middle-dot-meta'];

/**
 * The tells every run is held to: all of them. An older caller may still pass a taste's
 * `tellsOff`; it is ignored.
 */
export function activeTells(_tellsOff?: unknown): ModelTell[] {
  return [...MODEL_TELLS];
}

/**
 * The tells a run is held to once the maker's words are read: every tell but those lifted.
 * `lifted` holds house-rule ids (houseRules.ts tellId); with none, every tell.
 */
export function heldTells(lifted: readonly string[] = []): ModelTell[] {
  return MODEL_TELLS.filter(tell => !lifted.includes(`tell:${tell.id}`));
}
