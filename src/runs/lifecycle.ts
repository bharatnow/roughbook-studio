// A local run from start to finish: the backend allocates the iteration and compiles the prompt;
// the studio snapshots the repo, writes the slot and the prompt file, and hands the one-line
// instruction to the agent. At Done it applies the backend's checks and its own, compares the
// snapshot, and reports codes and counts through the outbox.
import fs from 'node:fs';
import path from 'node:path';
import type { StudioApi } from '../api/client.js';
import { ApiError } from '../api/errors.js';
import type { Outbox } from '../api/outbox.js';
import { localOrigin } from '../config/settings.js';
import { writeTextAtomic } from '../fs/json.js';
import {
  fillEnvironment,
  hasEnvironmentFile,
  previewUrl,
  readEnvironment
} from '../environment/read.js';
import type { RepoEnvironment } from '../environment/types.js';
import { recipeOf } from '../recipes/index.js';
import type { Recipe } from '../recipes/types.js';
import { iterationDir } from '../repo/iterations.js';
import { cleanStack, type RepoLink } from '../repo/link.js';
import { syncIterations } from '../repo/mirror.js';
import { ROUGH_DIR, TREATMENTS_FILE } from '../repo/root.js';
import { copyAssets } from './assets.js';
import {
  fillAppStandIns,
  fromTheApp,
  headCommit,
  planAppSlot,
  readBase,
  recordChildren
} from './base.js';
import { checkIteration, importsFromRough } from './checks.js';
import { keepLocalPaths } from './keptPaths.js';
import { redactRunRequest, restoreLocalPaths } from './localPaths.js';
import { referencesSection, type LocalReference } from './references.js';
import {
  assertTarget,
  createSlot,
  finishingSection,
  genericPlaceholder,
  iterationExists,
  promptFile,
  writePrompt
} from './slots.js';
import {
  allChanged,
  compareFiles,
  hashRepo,
  readSnapshot,
  revertFile,
  takeSnapshot,
  type Revert
} from './snapshot.js';
import { listRuns, readRun, saveRun, updateRun } from './store.js';
import type {
  FinishReport,
  FinishedBy,
  Finding,
  RunOutcome,
  RunRecord,
  SentBack,
  StartRunRequest,
  StartedRun
} from './types.js';

/** Token counts a headless agent reported, sent with its result. */
export type RunUsage = {
  model: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
  cacheReadTokens?: number | null;
  cacheWriteTokens?: number | null;
};

/**
 * rough/look/treatments.css as a start's answer has it (ROUGHBOOK-STUDIO-PARITY-PLAN.md, T3):
 * written whole when its text changed, removed when the project has no treatment, and left as it
 * is by a backend from before it. Only this one path inside rough/ is ever written.
 */
export async function writeTreatments(
  repoRoot: string,
  treatments: StartedRun['treatments']
): Promise<void> {
  if (treatments === undefined) return;
  const file = path.join(repoRoot, ...TREATMENTS_FILE.split('/'));
  if (treatments === null) {
    fs.rmSync(file, { force: true });
    return;
  }
  const text = `${treatments.css.replace(/\r\n?/g, '\n').trimEnd()}\n`;
  let current: string | null;
  try {
    current = fs.readFileSync(file, 'utf8');
  } catch {
    current = null;
  }
  if (current !== text) await writeTextAtomic(file, text);
}

/**
 * The files a run may write: its folder, its prompt, and what the studio itself regenerates,
 * among them the treatments' stylesheet, which a later start may rewrite while this run is open.
 */
export function inScope(
  file: string,
  runs: Pick<RunRecord, 'targetFolder' | 'promptFile'>[],
  generated: string[] = []
): boolean {
  if (generated.includes(file) || file === TREATMENTS_FILE) return true;
  return runs.some(run => file.startsWith(`${run.targetFolder}/`) || file === run.promptFile);
}

/**
 * The repo's environment and the recipe that goes with it, for one run's steps; no recipe when the
 * setup run's agent built the preview, and then the environment alone says what is needed.
 */
async function repoSetup(
  repoRoot: string,
  link: RepoLink
): Promise<{ environment: RepoEnvironment; recipe: Recipe | null }> {
  const environment = await readEnvironment(repoRoot, link);
  return { environment, recipe: recipeOf(environment) };
}

/** Whether two runs were going at the same time, so each may write the other's folder. */
function overlapped(a: RunRecord, b: RunRecord, now: Date): boolean {
  const end = (run: RunRecord) => run.finishedAt ?? now.toISOString();
  return a.startedAt <= end(b) && b.startedAt <= end(a);
}

/** The stand-in the backend writes where the asset files' origin belongs. */
export const ASSET_ORIGIN_PLACEHOLDER = '{{roughbook:asset-origin}}';

export type StartOptions = {
  /** The local server's address, where iterations load the project's asset files. */
  assetOrigin?: string;
  /** The app's dev server, so the prompt can say where the iteration renders. */
  devUrl?: string;
  now?: () => Date;
  /**
   * Writes what the runs read but do not write, once the backend has allocated them and before
   * the repo is snapshotted, so it counts as neither run's change: a ported sketch's reference.
   */
  beforeSlots?: (started: StartedRun[]) => void;
  /**
   * The references in rough/references/ the ask carries, listed in each prompt by path. They are
   * never in the request: the agent reads them here (ROUGHBOOK-WHOLE-SITE-PLAN.md, X10).
   */
  references?: LocalReference[];
};

export async function startRuns(
  repoRoot: string,
  api: StudioApi,
  link: RepoLink,
  request: StartRunRequest,
  options: StartOptions = {}
): Promise<RunRecord[]> {
  const now = options.now ?? (() => new Date());
  const assetOrigin = options.assetOrigin ?? localOrigin({ localPort: null });
  assertTarget(request.page, request.component, 'iteration-01');
  if (request.kind === 'fork' || request.kind === 'refine') {
    assertTarget(request.page, request.component, request.parent);
    if (!iterationExists(repoRoot, request.page, request.component, request.parent)) {
      throw new Error(
        `${iterationDir(request.page, request.component, request.parent)} is not in this repo, so it cannot be ${request.kind === 'fork' ? 'forked' : 'refined'} here.`
      );
    }
  }
  // A port's parent is a web sketch, which is never in the repo: its files are a reference only.
  if (request.kind === 'pull') assertTarget(request.page, request.component, request.sketch);
  const { environment, recipe } = await repoSetup(repoRoot, link);
  // A fork or refine of the app's own component starts from a copy of its real files (B3): one
  // that cannot be made here is refused before the backend allocates anything.
  const fromApp = (request.kind === 'fork' || request.kind === 'refine') && fromTheApp(request);
  // A radical fork starts empty, as a new direction does; from the app it still keeps the base.
  const radical = request.kind === 'fork' && request.radical === true;
  if (fromApp) {
    planAppSlot(
      repoRoot,
      recipe,
      environment,
      { ...request, iteration: 'iteration-01' },
      { radical }
    );
  }
  const commit = fromApp ? await headCommit(repoRoot) : null;
  const stack = cleanStack(environment.stack);
  // This studio takes screenshots (roughbook screenshot), so the prompt says when to look (D7).
  // The family and entry file choose the checks the backend sends (decision 23); the stack's
  // tokens stay with the iteration, so its ratings compare by stack (F7).
  // A path in the typed words goes out as a stand-in, and comes back into the prompt below; the
  // slot's placeholder keeps the words as typed, since it stays here.
  const { request: outbound, paths } = redactRunRequest(request);
  const started = await api.startRuns(link.orgId, link.project, {
    ...outbound,
    ...(link.skills?.length ? { skills: link.skills } : {}),
    screenshots: true,
    treatmentsFile: true,
    family: environment.family,
    entry: environment.entry,
    ...(environment.assets.copy ? { assetsCopy: true } : {}),
    ...(stack.length ? { stack } : {})
  });
  for (const run of started) {
    assertTarget(request.page, request.component, run.iteration);
    // The folder is the studio's to decide; one the server names elsewhere is refused.
    if (run.targetFolder !== iterationDir(request.page, request.component, run.iteration)) {
      throw new Error(
        `The server asked to write ${run.targetFolder}, which is not an iteration folder.`
      );
    }
  }

  // The record holds the stand-ins; this machine keeps what they stood for, to show in the history.
  await keepLocalPaths(
    repoRoot,
    started.map(run => run.runId),
    paths
  );

  // The treatments' stylesheet the prompts tell each entry to import, as the backend settled it.
  await writeTreatments(repoRoot, started[0]?.treatments);
  options.beforeSlots?.(started);
  // Before the slots, so writing them counts as the runs' own change.
  await takeSnapshot(
    repoRoot,
    started.map(run => run.runId),
    environment.ignore
  );
  const records: RunRecord[] = [];
  for (const run of started) {
    const record: RunRecord = {
      runId: run.runId,
      orgId: link.orgId,
      project: link.project,
      page: request.page,
      component: request.component,
      iteration: run.iteration,
      parent: run.parent,
      kind: request.kind,
      agent: request.agent,
      mode: request.mode,
      targetFolder: run.targetFolder,
      promptFile: promptFile(request.page, request.component, run.runId),
      checks: run.checks,
      startedAt: now().toISOString(),
      status: 'started',
      finishedAt: null,
      outcome: null,
      failure: null,
      warnings: [],
      outOfScope: [],
      reported: null
    };
    // A port starts from the placeholder like a new direction: its parent is the sketch, which
    // is not one of the repo's iterations to copy.
    createSlot(
      repoRoot,
      request.kind === 'pull' || (radical && !fromApp) ? { ...record, parent: null } : record,
      {
        file: environment.entry,
        content: recipe
          ? recipe.placeholder(
              environment.entry,
              `${request.page}/${request.component}/${run.iteration}`,
              request.kind === 'generate'
                ? request.directions[started.indexOf(run)]?.direction
                : undefined
            )
          : genericPlaceholder(),
        ...(recipe?.retarget ? { retarget: recipe.retarget.bind(recipe) } : {})
      },
      fromApp && fromTheApp(record)
        ? { ...planAppSlot(repoRoot, recipe, environment, record, { radical }), commit, radical }
        : undefined
    );
    const standIn = run.placeholders?.assetOrigin ?? ASSET_ORIGIN_PLACEHOLDER;
    let prompt = fillEnvironment(
      restoreLocalPaths(run.prompt, paths).replaceAll(standIn, () => assetOrigin),
      environment,
      run.placeholders ?? {},
      { hasEnvironmentFile: hasEnvironmentFile(repoRoot) }
    );
    // The component's files and its kept base, which only this machine knows, as promote's paths.
    const base = fromTheApp(record) ? readBase(repoRoot, record.targetFolder) : null;
    if (base) prompt = fillAppStandIns(prompt, base, record.targetFolder, run.placeholders);
    // A stack whose previews load nothing over the network gets the asset files in its folder.
    if (environment.assets.copy) {
      await copyAssets(repoRoot, api, link, record.targetFolder, prompt);
    }
    // A standalone preview is the studio's, behind its token, and a snapshot preview has no
    // address: the agent is sent to neither.
    const preview =
      options.devUrl && environment.mode === 'live'
        ? previewUrl(options.devUrl, request.page, request.component, run.iteration, environment)
        : null;
    // Added here, after the backend's prompt, so the references never travel to it.
    const references = referencesSection(options.references ?? []);
    if (references)
      prompt = `${prompt.trimEnd()}

${references}
`;
    writePrompt(
      repoRoot,
      record.promptFile,
      request.mode === 'headless'
        ? prompt
        : `${prompt.trimEnd()}\n\n${finishingSection(run.runId, preview)}`
    );
    await saveRun(repoRoot, record);
    records.push(record);
  }
  syncIterations(repoRoot, environment);
  return records;
}

/** Whether `file` is one the designer said was their own: `.` for every file, a file, or a folder. */
export function isMine(file: string, mine: string[]): boolean {
  return mine.some(entry => {
    const own = entry.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
    return own === '.' || own === file || file.startsWith(`${own}/`);
  });
}

/**
 * What Done finds in a run's iteration: the backend's checks, the studio's own, the files changed
 * outside the run's folder, and those among them the designer said were their own.
 */
export type Assessment = {
  failure: Finding | null;
  warnings: Finding[];
  /** Every blocking finding, `failure` first: what the finish gate sends back (H7). */
  blocking: Finding[];
  outOfScope: string[];
  mine: string[];
};

/**
 * The checks Done applies, without finishing anything: the backend's checks on the iteration,
 * files changed outside the run's folder since it started (less those the designer claims with
 * `mine`), and imports from rough/.
 */
export async function assessRun(
  repoRoot: string,
  link: RepoLink,
  run: RunRecord,
  now: Date = new Date(),
  mine: string[] = []
): Promise<Assessment> {
  const { environment, recipe } = await repoSetup(repoRoot, link);
  const checked = checkIteration(repoRoot, run, environment.sources);
  const after = await hashRepo(repoRoot, environment.ignore);
  const snapshot = await readSnapshot(repoRoot, run.runId);
  const others = (await listRuns(repoRoot)).filter(
    other => other.runId !== run.runId && overlapped(other, run, now)
  );
  const changed = snapshot
    ? allChanged(compareFiles(snapshot.files, after.files)).filter(
        file => !inScope(file, [run, ...others], recipe?.generatedFiles ?? [])
      )
    : [];
  const claimed = changed.filter(file => isMine(file, mine));
  const outOfScope = changed.filter(file => !isMine(file, mine));
  const offenders = importsFromRough(
    repoRoot,
    Object.keys(after.files),
    recipe?.importAllowed(link) ?? [],
    environment.code
  );

  const warnings: Finding[] = [...checked.warnings];
  if (outOfScope.length) {
    warnings.push({
      code: 'OUT_OF_SCOPE_WRITE',
      message: `${outOfScope.length} file${outOfScope.length === 1 ? '' : 's'} changed outside ${run.targetFolder}: ${outOfScope.slice(0, 5).join(', ')}${outOfScope.length > 5 ? ', …' : ''}`
    });
  }
  if (offenders.length) {
    warnings.push({
      code: 'IMPORTS_FROM_ROUGH',
      message: `${offenders.join(', ')} import${offenders.length === 1 ? 's' : ''} from ${ROUGH_DIR}/. The app must never depend on a design reference.`
    });
  }
  return {
    failure: checked.failure,
    warnings,
    blocking: checked.blocking,
    outOfScope,
    mine: claimed
  };
}

export type FinishOptions = {
  /** Set when the run did not finish on its own: the agent failed, or the designer stopped it. */
  outcome?: Extract<RunOutcome, 'failed' | 'cancelled'>;
  usage?: RunUsage | null;
  /** Files or folders changed outside the run's folder that were the designer's own work. */
  mine?: string[];
  /** Who is finishing it, kept on the record. */
  by?: FinishedBy;
  /**
   * For a fork or refine of the app's own component: the app's files the agent says it copied in
   * to change them, by repository path (decision 32). Those it copied without a word are found too.
   */
  copied?: string[];
  /**
   * What the repo's accessibility audit found (A13 of the Apple plan), run by the caller: warnings
   * added to the checks', never a failure.
   */
  audit?: Finding[];
  /**
   * The finish gate (ROUGHBOOK-HARNESS-PLAN.md, H7), for the agent's own finish_run: the first
   * call that finds blocking findings leaves the run open and records them as sent back; the
   * next closes it as the checks find it. The designer's Done is never gated.
   */
  gate?: boolean;
  /**
   * The designer's Close anyway while the agent may still be at work: closed here, but its report
   * waits until the agent finishes, so Reopen can undo it (releaseHeldClose sends it).
   */
  hold?: boolean;
  now?: Date;
};

/** The words the agent gets with a run that was sent back, before every finding. */
export const SENT_BACK_LEAD = 'Fix these and call finish_run again:';
/** What the agent is told after them. */
export const SENT_BACK_TAIL =
  'The run is still open. The next finish_run closes it; if any of these still fails then, it closes as failed.';

export async function finishRun(
  repoRoot: string,
  api: StudioApi,
  outbox: Outbox,
  link: RepoLink,
  runId: string,
  options: FinishOptions = {}
): Promise<RunRecord> {
  const run = await readRun(repoRoot, runId);
  if (!run) throw new Error(`There is no run ${runId} in this repo.`);
  if (run.status === 'finished') return run;
  const now = options.now ?? new Date();

  const { failure, warnings, blocking, outOfScope, mine } = await assessRun(
    repoRoot,
    link,
    run,
    now,
    options.mine ?? []
  );
  // The finish gate: the first time the agent finishes with blocking findings, it is told every
  // one and the run stays open. Once sent back, the next call closes it whatever it finds.
  if (options.gate && !options.outcome && blocking.length && !run.sentBack) {
    const sentBack: SentBack = { at: now.toISOString(), findings: blocking };
    return updateRun(repoRoot, run.runId, current => ({ ...current, sentBack }));
  }
  warnings.push(...(options.audit ?? []));
  const outcome: RunOutcome =
    options.outcome ??
    (failure ? 'failed' : warnings.length ? 'completed_with_warnings' : 'completed');
  const codes = [
    ...new Set([...(failure ? [failure.code] : []), ...warnings.map(item => item.code)])
  ];
  // The child components it copied in, kept in .base/ for B4; nothing of them is sent.
  let children: string[] | undefined;
  if (fromTheApp(run) && outcome !== 'cancelled') {
    await recordChildren(repoRoot, run, options.copied ?? []);
    children = readBase(repoRoot, run.targetFolder)?.children.map(child => child.path);
  }

  const report: FinishReport = {
    outcome,
    durationMs: Math.max(0, now.getTime() - Date.parse(run.startedAt)),
    warnings: codes,
    outOfScopeWrites: outOfScope.length,
    usage: options.usage ?? null
  };
  const held = Boolean(options.hold && run.sentBack);
  const reported = held ? null : await sendReport(api, outbox, run, report);
  const sentBack: SentBack | undefined = run.sentBack
    ? {
        ...run.sentBack,
        ...(options.hold
          ? { closedAnyway: { at: now.toISOString(), held, ...(held ? { report } : {}) } }
          : {})
      }
    : undefined;

  const finished: RunRecord = {
    ...run,
    status: 'finished',
    finishedAt: now.toISOString(),
    outcome,
    failure,
    warnings,
    outOfScope,
    mine,
    finishedBy: options.by,
    reported,
    ...(blocking.length > 1 ? { blocking } : {}),
    ...(children?.length ? { children } : {}),
    ...(sentBack ? { sentBack } : {})
  };
  await saveRun(repoRoot, finished);
  syncIterations(repoRoot, (await repoSetup(repoRoot, link)).environment);
  return finished;
}

/** Sends a finished run's report through the outbox: sent, queued, or null when refused. */
async function sendReport(
  api: StudioApi,
  outbox: Outbox,
  run: Pick<RunRecord, 'orgId' | 'runId'>,
  report: FinishReport
): Promise<RunRecord['reported']> {
  try {
    const sent = await outbox.send(api, `/orgs/${run.orgId}/runs/${run.runId}/finish`, report);
    return sent.status;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return null;
  }
}

/** Whether a run is closed anyway with its report still held: Reopen can undo it. */
export function closeIsHeld(run: RunRecord): boolean {
  return run.status === 'finished' && run.sentBack?.closedAnyway?.held === true;
}

/**
 * Makes a held Close anyway final: its report goes to the backend, and Reopen is no longer
 * offered. Called when the agent finishes (its finish_run) or is no longer at work.
 */
export async function releaseHeldClose(
  repoRoot: string,
  api: StudioApi,
  outbox: Outbox,
  runId: string
): Promise<RunRecord> {
  const run = await readRun(repoRoot, runId);
  if (!run) throw new Error(`There is no run ${runId} in this repo.`);
  const closed = run.sentBack?.closedAnyway;
  if (!closeIsHeld(run) || !closed?.report) return run;
  const reported = await sendReport(api, outbox, run, closed.report);
  return updateRun(repoRoot, runId, current => ({
    ...current,
    reported,
    sentBack: { ...current.sentBack!, closedAnyway: { at: closed.at, held: false } }
  }));
}

/**
 * Undoes a held Close anyway: the run is open again, as it was when it was sent back, and the
 * agent's next finish_run closes it. Refused once the close is final.
 */
export async function reopenRun(repoRoot: string, runId: string): Promise<RunRecord> {
  return updateRun(repoRoot, runId, current => {
    if (!closeIsHeld(current)) {
      throw new Error('Only a run closed anyway can be reopened, until its agent finishes.');
    }
    const { closedAnyway: _closed, ...sentBack } = current.sentBack!;
    const { blocking: _blocking, children: _children, ...open } = current;
    return {
      ...open,
      status: 'started',
      finishedAt: null,
      outcome: null,
      failure: null,
      warnings: [],
      outOfScope: [],
      mine: undefined,
      finishedBy: undefined,
      reported: null,
      sentBack
    };
  });
}

/**
 * Puts back one file a finished run changed outside its folder, and keeps on the run that it is
 * back, so neither the CLI nor the local UI offers it again. A file the studio kept no copy of
 * stays unmarked: putting it back is still the designer's to do.
 */
export async function putBack(repoRoot: string, run: RunRecord, file: string): Promise<Revert> {
  const result = await revertFile(repoRoot, run.runId, file);
  if (result !== 'cannot') {
    await updateRun(repoRoot, run.runId, current => ({
      ...current,
      putBack: [...new Set([...(current.putBack ?? []), file])].sort()
    }));
  }
  return result;
}
