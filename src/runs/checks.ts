// The backend decides which checks a run's output must pass and sends them with the run; the
// studio applies them here, to the files on this machine. Ported from the backend's
// utils/compile/checks.ts (itself from roughbook runner/validate.ts, v2-local), with a code on
// every finding so the backend records codes, never sentences.
import fs from 'node:fs';
import path from 'node:path';
import { iterationDir } from '../repo/iterations.js';
import { ROUGH_DIR } from '../repo/root.js';
import { fromTheApp, readBase, sameHash, sameText } from './base.js';
import { craftFloorFindings } from './craftFloor.js';
import { detectorFindings } from './detector.js';
import { nativeFloorFindings, unescapeNative } from './nativeFloor.js';
import { houseFindings, liftFindings } from '../rules/vendor/houseChecks.js';
import { lookScreenFindings, mediaAvoidFindings, type ScreenFinding } from './lookScreen.js';
import { isPlaceholder } from './placeholder.js';
import type { Check, Finding } from './types.js';

export type FolderFiles = Map<string, string>;

/** Whether a file has one of the extensions, given with their dots. */
export function hasExtension(file: string, extensions: string[]): boolean {
  const lower = file.toLowerCase();
  return extensions.some(extension => lower.endsWith(extension.toLowerCase()));
}

/**
 * The top-level files of a folder with the environment's source extensions, not meta.json; null
 * when the folder does not exist.
 */
export function readFolder(dir: string, sources: string[]): FolderFiles | null {
  if (!fs.existsSync(dir)) return null;
  const files: FolderFiles = new Map();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name === 'meta.json' || !hasExtension(entry.name, sources))
      continue;
    files.set(entry.name, fs.readFileSync(path.join(dir, entry.name), 'utf8'));
  }
  return files;
}

/** Letters and digits only, lowercased, single-spaced: what a reader sees. */
function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * Whether the headline can be found in the source, with JSX tags and string fragments stripped,
 * so a headline split across lines or wrapped in spans still counts. A miss is only a warning.
 */
export function headlineAppearsIn(source: string, headline: string): boolean {
  const wanted = normalizeForMatch(headline);
  if (!wanted) return true;
  const visible = source
    .replace(/<[^<>]*>/g, ' ')
    .replace(/\{\s*["'`]\s*["'`]\s*\}/g, ' ')
    .replace(/["'`{}]/g, ' ');
  return normalizeForMatch(visible).includes(wanted);
}

export type CheckSubject = {
  iterationId: string;
  files: FolderFiles | null;
  parentFiles?: FolderFiles | null;
  /**
   * For a fork of the app's own component, whose parent is a pointer: the iteration's files as
   * the studio wrote them from the kept base, by name, with their sha256 (`.base/base.json`).
   */
  parentHashes?: Map<string, string> | null;
};

/**
 * `failure` is the first blocking finding, as the record and the backend's outcome have it;
 * `blocking` is every one of them, the first among them, so the agent is shown all at once (H7).
 * The blocking findings after the first are among `warnings` too, so their codes are reported.
 */
export type CheckOutcome = { failure: Finding | null; warnings: Finding[]; blocking: Finding[] };

export function applyChecks(checks: Check[], subject: CheckSubject): CheckOutcome {
  const files = subject.files;
  if (!files) {
    return blockedBy({ code: 'TARGET_MISSING', message: 'The iteration folder does not exist.' });
  }
  for (const check of checks) {
    if (check.kind !== 'entry-file') continue;
    const entry = files.get(check.file);
    if (entry == null) {
      return blockedBy({ code: 'ENTRY_MISSING', message: `${check.file} was not created.` });
    }
    if (entry.length === 0) {
      return blockedBy({ code: 'ENTRY_EMPTY', message: `${check.file} is empty.` });
    }
    if (isPlaceholder(entry)) {
      return blockedBy({
        code: 'PLACEHOLDER',
        message: `${check.file} is still the placeholder. Is the session finished?`
      });
    }
  }

  const warnings: Finding[] = [];
  for (const check of checks) {
    if (check.kind === 'changed-from-parent')
      warnings.push(...parentFindings(check.parent, subject));
  }
  const source = [...files.values()].join('\n');
  for (const check of checks) {
    if (
      check.kind === 'approved-headline' &&
      !headlineAppearsIn(check.native ? unescapeNative(source) : source, check.headline)
    ) {
      warnings.push({
        code: 'APPROVED_HEADLINE_MISSING',
        message: `The approved headline (Version ${check.version}) does not appear in the source: "${check.headline}"`
      });
    }
  }
  if (checks.some(check => check.kind === 'craft-floor'))
    warnings.push(...craftFloorFindings(files));
  for (const check of checks) {
    if (check.kind === 'detector') warnings.push(...detectorFindings(files, check));
    if (check.kind === 'native-floor') warnings.push(...nativeFloorFindings(files, check.family));
  }
  // The look-screen check last, as the backend runs it, and a section's media check with it (V5),
  // then the house rules' scan (ROUGHBOOK-STUDIO-PARITY-PLAN.md, T1). A finding any of them marks
  // as blocking (the house rules' floors among them) fails the check, so the agent fixes it before
  // finishing: the studio's version of the web sending a sketch back. The first is the failure;
  // the rest follow the other warnings, and `blocking` names them all, so get_checks and the
  // finish gate list every one at once (ROUGHBOOK-HARNESS-PLAN.md, H7).
  const screen: ScreenFinding[] = checks.flatMap(check =>
    check.kind === 'look-screen'
      ? lookScreenFindings(files, check.screen)
      : check.kind === 'media-avoided'
        ? mediaAvoidFindings(files, check.media, check.pictureStyle)
        : check.kind === 'house'
          ? houseFindings(files)
          : []
  );
  // A default the designer's own words lifted is never a finding, from any check; a floor's
  // always is (the backend's checkFindings, SP1).
  const house = checks.find(
    (check): check is Extract<Check, { kind: 'house' }> => check.kind === 'house'
  );
  const kept = <T extends Finding>(items: T[]): T[] =>
    house ? (liftFindings(items, house.lifted) as T[]) : items;
  const finding = ({ code, message }: Finding): Finding => ({ code, message });
  const held = kept(screen);
  const blocking = held.filter(item => item.blocks).map(finding);
  const [failure, ...rest] = blocking;
  const after = [...held.filter(item => !item.blocks).map(finding), ...rest];
  return { failure: failure ?? null, warnings: [...kept(warnings), ...after], blocking };
}

/** One finding that stops every other check: the folder or its entry file is not there yet. */
function blockedBy(failure: Finding): CheckOutcome {
  return { failure, warnings: [], blocking: [failure] };
}

/** A child starts as a copy of its parent, so "the entry file exists" proves nothing about it. */
function parentFindings(parentId: string, subject: CheckSubject): Finding[] {
  const findings: Finding[] = [];
  const own = subject.files!;
  const foreign = new Set<string>();
  for (const text of own.values()) {
    for (const match of text.matchAll(/iteration-\d{2}/g)) {
      if (match[0] !== subject.iterationId) foreign.add(match[0]);
    }
  }
  if (foreign.has(parentId)) {
    findings.push({
      code: 'NAMES_PARENT',
      message: `The source still names ${parentId} as itself; ${subject.iterationId} should show its own identity.`
    });
  }
  const parent = subject.parentFiles;
  const hashes = subject.parentHashes;
  if (parent || hashes) {
    // Line endings set aside: an editor or a checkout that turns them over changes nothing.
    const same = hashes
      ? own.size === hashes.size &&
        [...own].every(([name, text]) => sameHash(hashes.get(name), text))
      : own.size === parent!.size &&
        [...own].every(([name, text]) => {
          const theirs = parent!.get(name);
          return theirs !== undefined && sameText(theirs, text);
        });
    if (same) {
      findings.push({
        code: 'UNCHANGED_FROM_PARENT',
        message: hashes
          ? `Every file is identical to the copy of the app's own component (${parentId}). The child was not changed from the app.`
          : `Every file is identical to ${parentId}. The child was not changed from its parent.`
      });
    }
  }
  return findings;
}

const IMPORT =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)["'`]([^"'`]+)["'`]/gm;

/**
 * Files outside rough/ that import from it: the app must never depend on a design reference. The
 * recipe's preview setup (`allowed` folders) is the one place allowed to, and only in development.
 * Only files with the environment's code extensions are read.
 */
export function importsFromRough(
  repoRoot: string,
  files: string[],
  allowed: string[],
  code: string[]
): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    if (!hasExtension(file, code) || file.startsWith(`${ROUGH_DIR}/`)) continue;
    // A folder of the preview setup's, or one of its files.
    if (allowed.some(folder => file === folder || file.startsWith(`${folder}/`))) continue;
    let text: string;
    try {
      text = fs.readFileSync(path.join(repoRoot, ...file.split('/')), 'utf8');
    } catch {
      continue;
    }
    for (const match of text.matchAll(IMPORT)) {
      if (match[1]!.split('/').includes(ROUGH_DIR)) {
        offenders.push(file);
        break;
      }
    }
  }
  return offenders;
}

/** The backend's checks for one run, read from its folder and its parent's. */
export function checkIteration(
  repoRoot: string,
  run: {
    page: string;
    component: string;
    iteration: string;
    parent: string | null;
    checks: Check[];
  },
  sources: string[]
): CheckOutcome {
  const dir = (id: string) =>
    path.join(repoRoot, ...iterationDir(run.page, run.component, id).split('/'));
  // A fork of the app's own component is measured against the copy its kept base made, never the
  // baseline's pointer; the checks read the copy alone, never .base/ (B3).
  const base = fromTheApp(run)
    ? readBase(repoRoot, iterationDir(run.page, run.component, run.iteration))
    : null;
  return applyChecks(run.checks, {
    iterationId: run.iteration,
    files: readFolder(dir(run.iteration), sources),
    ...(base
      ? {
          parentHashes: new Map(
            Object.entries(base.written).filter(
              ([name]) => name !== 'meta.json' && hasExtension(name, sources)
            )
          )
        }
      : { parentFiles: run.parent ? readFolder(dir(run.parent), sources) : null })
  });
}
