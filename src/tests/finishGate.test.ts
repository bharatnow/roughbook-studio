import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { HEADLESS_LIMIT_MS, runHeadless, timedOutWords } from '../agents/process.js';
import { claudeCode } from '../agents/claude.js';
import { StudioApi } from '../api/client.js';
import { outboxFor } from '../api/outbox.js';
import type { CommandContext } from '../commands/context.js';
import { saveCredentials } from '../config/credentials.js';
import { readEnvironment } from '../environment/read.js';
import { hostPlatform } from '../launch/platform.js';
import { studioTools } from '../mcp/tools.js';
import type { ToolCall } from '../mcp/server.js';
import type { RepoLink } from '../repo/link.js';
import { applyChecks } from '../runs/checks.js';
import {
  SENT_BACK_LEAD,
  closeIsHeld,
  finishRun,
  releaseHeldClose,
  reopenRun,
  startRuns
} from '../runs/lifecycle.js';
import { readRun } from '../runs/store.js';
import type { Check, StartedRun } from '../runs/types.js';
import { readMeasured, screenshotIteration } from '../screenshot/iteration.js';
import { measureScript, measuredFindings, readMeasures } from '../screenshot/measure.js';
import { fakeFetch, ok, refused, tempDir, type RecordedRequest } from './helpers.js';

// The studio holds the agent to its checks (ROUGHBOOK-HARNESS-PLAN.md, H7): the finish gate, every
// blocking finding listed, the designer's Close anyway and its undo, the 20-minute limit on an
// unattended run, and the one measurement the screenshots' browser takes.

const ORG = '11111111-1111-4111-8111-111111111111';
const RUN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const KEY = 'home/hero/iteration-03';
const SERVER = 'http://localhost:4000';
const LINK: RepoLink = {
  version: 1,
  orgId: ORG,
  project: 'site',
  roughCommitted: true,
  appDir: null
};
const CHECKS: Check[] = [
  { kind: 'entry-file', file: 'index.tsx' },
  { kind: 'house', lifted: [] }
];
/** Two house floors at once: motion with no reduced-motion path, and glass with no opaque one. */
const TWO_FLOORS =
  'export default () => <div className="backdrop-blur-md animate-[drift_4s_linear_infinite]">Fernside</div>;\n';
const FIXED = `${TWO_FLOORS}export const css = \`@media (prefers-reduced-motion: reduce) { * { animation: none; } } @media (prefers-reduced-transparency: reduce) { div { backdrop-filter: none; } }\`;\n`;

const write = (repo: string, file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(repo, ...file.split('/'))), { recursive: true });
  fs.writeFileSync(path.join(repo, ...file.split('/')), text);
};

/** A repo with one run started on KEY whose iteration breaks two floors, signed in to a fake. */
async function sentBackRepo() {
  const root = await tempDir('roughbook-gate-');
  const repo = path.join(root, 'app');
  const configDir = path.join(root, 'config');
  write(repo, 'package.json', '{}');
  write(repo, 'rough/roughbook.json', JSON.stringify(LINK));
  write(repo, 'rough/environment.md', '---\ncontract: 1\n---\n\n# This repo\n');
  const started: StartedRun = {
    runId: RUN,
    iteration: 'iteration-03',
    parent: null,
    targetFolder: `rough/${KEY}`,
    prompt: '<task>\nGenerate it.\n</task>\n',
    checks: CHECKS
  };
  const fake = fakeFetch((request: RecordedRequest) => {
    if (request.url.endsWith('/runs')) return ok([started], 201);
    if (request.url.endsWith('/finish'))
      return ok({ status: (request.body as { outcome: string }).outcome });
    return refused('NOT_FOUND', 404);
  });
  const api = new StudioApi({
    server: SERVER,
    token: 'rbi_token',
    userAgent: 'roughbook-studio/test',
    fetch: fake.fetch
  });
  await startRuns(repo, api, LINK, {
    page: 'home',
    component: 'hero',
    agent: 'claude-code',
    mode: 'interactive',
    kind: 'generate',
    directions: [{ direction: 'Quiet' }]
  });
  write(repo, `rough/${KEY}/index.tsx`, TWO_FLOORS);
  await saveCredentials(configDir, {
    server: SERVER,
    installId: 'install',
    token: 'rbi_token',
    signedInAs: null,
    savedAt: new Date(0).toISOString()
  });
  const context = {
    repoRoot: repo,
    cwd: repo,
    env: {},
    configDir,
    fetch: fake.fetch,
    platform: hostPlatform(),
    askPreview: async () => undefined
  } as unknown as CommandContext;
  const finishes = () => fake.requests.filter(request => request.url.endsWith('/finish'));
  return { repo, api, context, finishes };
}

const toolCall = (repo: string): ToolCall =>
  ({ roots: async () => [repo], progress: () => undefined }) as unknown as ToolCall;

function tools(context: CommandContext, repo: string) {
  const all = studioTools(context, { devUrl: 'http://localhost:3000' });
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const tool = all.find(item => item.name === name)!;
    return JSON.parse(String(await tool.call({ run: RUN, ...args }, toolCall(repo))));
  };
  return call;
}

describe('every blocking finding', () => {
  it('is listed by the checks, the first as the failure', () => {
    const outcome = applyChecks(CHECKS, {
      iterationId: 'iteration-03',
      files: new Map([['index.tsx', TWO_FLOORS]])
    });
    assert.deepEqual(
      outcome.blocking.map(item => item.code),
      ['REDUCED_MOTION_MISSING', 'OPAQUE_MISSING']
    );
    assert.equal(outcome.failure, outcome.blocking[0]);
    // The rest are warnings too, as they were, so their codes are still reported.
    assert.ok(outcome.warnings.some(item => item.code === 'OPAQUE_MISSING'));
    // A folder or entry that is not there is one blocking finding.
    const missing = applyChecks(CHECKS, { iterationId: 'iteration-03', files: null });
    assert.deepEqual(missing.blocking, [missing.failure]);
  });

  it('is listed by get_checks, not only the first', async () => {
    const { repo, context } = await sentBackRepo();
    const answer = await tools(context, repo)('get_checks');
    assert.equal(answer.now.passes, false);
    assert.equal(answer.now.mustFix.length, 2);
    assert.match(answer.now.mustFix[0], /reduced/i);
    assert.match(answer.now.mustFix[1], /opaque|transparen/i);
    assert.equal(answer.now.failure, answer.now.mustFix[0]);
    // Neither is listed again among the warnings.
    for (const item of answer.now.mustFix) assert.ok(!answer.now.warnings.includes(item));
  });
});

describe('the finish gate', () => {
  it('sends the first finish_run back with every blocking finding, and the second closes it as failed', async () => {
    const { repo, context, finishes } = await sentBackRepo();
    const call = tools(context, repo);

    const first = await call('finish_run');
    assert.equal(first.sentBack, true);
    assert.equal(first.status, 'started');
    assert.equal(first.mustFix.length, 2);
    assert.ok(first.next.startsWith('Fix these and call finish_run again: 1. '), first.next);
    assert.match(first.next, / 2\. /);
    assert.match(first.next, /The run is still open\. The next finish_run closes it/);
    assert.equal(finishes().length, 0, 'nothing is reported while it is open');
    const open = (await readRun(repo, RUN))!;
    assert.equal(open.status, 'started');
    assert.deepEqual(
      open.sentBack!.findings.map(item => item.code),
      ['REDUCED_MOTION_MISSING', 'OPAQUE_MISSING']
    );

    // get_checks says it was sent back, and with what.
    const checks = await call('get_checks');
    assert.deepEqual(checks.sentBack.findings, first.mustFix);

    const second = await call('finish_run');
    assert.equal(second.outcome, 'failed');
    assert.equal(second.mustFix.length, 2);
    assert.equal(second.sentBack.findings.length, 2);
    assert.match(second.next, /was sent back once and closed as failed/);
    assert.equal(finishes().length, 1);
    const body = finishes()[0]!.body as { outcome: string; warnings: string[] };
    assert.equal(body.outcome, 'failed');
    for (const code of ['REDUCED_MOTION_MISSING', 'OPAQUE_MISSING']) {
      assert.ok(body.warnings.includes(code), code);
    }
    const closed = (await readRun(repo, RUN))!;
    assert.equal(closed.status, 'finished');
    assert.equal(closed.finishedBy, 'agent');
    assert.equal(
      closed.sentBack!.findings.length,
      2,
      'the record keeps what it was sent back with'
    );
    assert.equal(closed.blocking!.length, 2);
  });

  it('completes a run the agent fixed after it was sent back', async () => {
    const { repo, api } = await sentBackRepo();
    const gated = await finishRun(repo, api, outboxFor(repo), LINK, RUN, { gate: true });
    assert.equal(gated.status, 'started');
    write(repo, `rough/${KEY}/index.tsx`, FIXED);
    const done = await finishRun(repo, api, outboxFor(repo), LINK, RUN, { gate: true });
    assert.equal(done.status, 'finished');
    assert.equal(done.failure, null);
    assert.notEqual(done.outcome, 'failed');
  });

  it("never gates the designer's Done, or an agent that says it failed", async () => {
    const { repo, api } = await sentBackRepo();
    const done = await finishRun(repo, api, outboxFor(repo), LINK, RUN, { by: 'done' });
    assert.equal(done.outcome, 'failed');
    assert.equal(done.sentBack, undefined);

    const other = await sentBackRepo();
    const failed = await finishRun(other.repo, other.api, outboxFor(other.repo), LINK, RUN, {
      gate: true,
      outcome: 'failed'
    });
    assert.equal(failed.status, 'finished');
    assert.equal(failed.sentBack, undefined);
  });

  it("holds the designer's Close anyway until the agent finishes, and Reopen undoes it", async () => {
    const { repo, api, finishes } = await sentBackRepo();
    const outbox = outboxFor(repo);
    await finishRun(repo, api, outbox, LINK, RUN, { gate: true });

    const closed = await finishRun(repo, api, outbox, LINK, RUN, { by: 'local-ui', hold: true });
    assert.equal(closed.status, 'finished');
    assert.equal(closed.outcome, 'failed');
    assert.equal(closed.reported, null);
    assert.ok(closeIsHeld(closed));
    assert.equal(finishes().length, 0, 'held: nothing reported yet');

    const reopened = await reopenRun(repo, RUN);
    assert.equal(reopened.status, 'started');
    assert.equal(reopened.outcome, null);
    assert.equal(reopened.sentBack!.closedAnyway, undefined);
    assert.equal(reopened.sentBack!.findings.length, 2, 'still sent back');

    await finishRun(repo, api, outbox, LINK, RUN, { by: 'local-ui', hold: true });
    const final = await releaseHeldClose(repo, api, outbox, RUN);
    assert.equal(final.reported, 'sent');
    assert.equal(final.sentBack!.closedAnyway!.held, false);
    assert.equal(finishes().length, 1);
    assert.equal((finishes()[0]!.body as { outcome: string }).outcome, 'failed');
    await assert.rejects(reopenRun(repo, RUN), /can be reopened, until its agent finishes/);
  });

  it('opens with the lead the agent reads', () => {
    assert.equal(SENT_BACK_LEAD, 'Fix these and call finish_run again:');
  });
});

describe('an unattended run', () => {
  it('stops after 20 minutes, as failed', async () => {
    assert.equal(HEADLESS_LIMIT_MS, 20 * 60_000);
    const result = await runHeadless(
      { ...claudeCode, name: 'Fake' },
      {
        command: process.execPath,
        args: ['-e', 'setTimeout(() => {}, 60000)'],
        cwd: os.tmpdir(),
        stdin: null,
        env: {}
      },
      { env: process.env, model: null, limitMs: 300 }
    );
    assert.equal(result.ok, false);
    assert.equal(result.cancelled, false, 'a stop at the limit is a failure, not a cancel');
    assert.equal(result.timedOut, true);
    assert.equal(result.error, timedOutWords(300));
    assert.equal(
      timedOutWords(HEADLESS_LIMIT_MS),
      'Stopped after 20 minutes: an unattended run may take no longer.'
    );
  });
});

describe('the measurement', () => {
  it("says what it found in the backend's measured checks' words", () => {
    const measures = {
      overflowX: 46.4,
      contrast: [
        { text: 'Book a table for tonight', ratio: 2.31, fontSize: 16 },
        { text: 'Open daily', ratio: 3.9, fontSize: 14 }
      ],
      lowContrast: 3
    };
    assert.deepEqual(measuredFindings(measures, 390), [
      {
        code: 'MEASURED_OVERFLOW_390',
        message: 'The page scrolls sideways at 390 px: it is 46 px wider than the screen.'
      },
      {
        code: 'MEASURED_CONTRAST_BEHIND',
        message:
          'Text is hard to read against what is behind it at 390 px: "Book a table for tonight" and 2 others at 2.3:1, below 4.5:1.'
      }
    ]);
    // Wider than a phone, a sideways scroll is not this floor's; a pixel is rounding.
    assert.deepEqual(measuredFindings({ ...measures, contrast: [], lowContrast: 0 }, 1440), []);
    assert.deepEqual(measuredFindings({ overflowX: 1, contrast: [], lowContrast: 0 }, 390), []);
  });

  it('reads what the page answers as untrusted, and runs as one expression', () => {
    assert.equal(readMeasures('not json'), null);
    assert.equal(readMeasures(JSON.stringify({ overflowX: 'wide' })), null);
    assert.deepEqual(
      readMeasures(
        JSON.stringify({
          overflowX: 12,
          contrast: [{ text: 'x'.repeat(200), ratio: 99, fontSize: 30 }, { ratio: 2 }],
          lowContrast: 5
        })
      ),
      {
        overflowX: 12,
        contrast: [{ text: 'x'.repeat(60), ratio: 21, fontSize: 30 }],
        lowContrast: 5
      }
    );
    // The script parses, and keeps its width and thresholds.
    const script = measureScript(390);
    assert.doesNotThrow(() => new Function(`return ${script};`));
    assert.match(script, /var width = 390;/);
  });

  it('is taken with the screenshots in the default variant, kept, and read again by get_checks', async () => {
    const repo = path.join(await tempDir('roughbook-measure-'), 'app');
    write(repo, 'package.json', '{}');
    write(repo, 'rough/roughbook.json', JSON.stringify(LINK));
    write(repo, `rough/${KEY}/index.tsx`, 'export default () => <h1>Hi</h1>;\n');
    const target = { page: 'home', component: 'hero', iteration: 'iteration-03' };
    const measuredAt: number[] = [];
    const shots = await screenshotIteration(
      repo,
      'http://localhost:3001',
      target,
      {},
      async ({ size, file, measure }) => {
        measuredAt.push(size.width);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, 'png');
        measure?.({
          overflowX: size.width <= 390 ? 30 : 0,
          contrast: [{ text: 'Faint', ratio: 1.8, fontSize: 16 }],
          lowContrast: 1
        });
        return true;
      },
      '/usr/bin/chromium',
      async url => ({ status: 200, url })
    );
    assert.deepEqual(measuredAt, [1440, 390]);
    assert.deepEqual(
      shots.measured!.map(item => item.message),
      [
        'The page scrolls sideways at 390 px: it is 30 px wider than the screen.',
        'Text is hard to read against what is behind it at 390 px: "Faint" at 1.8:1, below 4.5:1.'
      ]
    );
    const environment = await readEnvironment(repo);
    const kept = await readMeasured(repo, target, environment);
    assert.deepEqual(kept, { findings: shots.measured, current: true });
    const again = await screenshotIteration(
      repo,
      'http://localhost:3001',
      target,
      {},
      async () => {
        throw new Error('unchanged files are not taken again');
      },
      '/usr/bin/chromium',
      async url => ({ status: 200, url })
    );
    assert.equal(again.skipped, true);
    assert.deepEqual(again.measured, shots.measured);
    // Once the files change, get_checks says the measures are from before the change.
    write(repo, `rough/${KEY}/index.tsx`, 'export default () => <h1>Hello</h1>;\n');
    assert.equal((await readMeasured(repo, target, environment))!.current, false);
  });
});
