import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

// AGENTS.md rule 4: pure JavaScript dependencies only, so `npm install` needs no build tools on any
// OS (ROUGHBOOK-HARNESS-PLAN.md, H9). A dependency is added here only with a reason in the plan.
const studio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Each runtime dependency and why it needs no build tools. */
export const ALLOWED: Record<string, string> = {
  esbuild: 'ships a prebuilt binary through per-platform optional packages; no compile on install',
  ws: 'pure JavaScript',
  '@lydell/node-pty': 'ships prebuilt binaries per platform (a fork of node-pty); optional'
};

/** Packages whose presence in a dependency's own dependencies means it compiles on install. */
export const BUILD_TOOLS = [
  'node-gyp',
  'node-pre-gyp',
  'prebuild-install',
  'node-addon-api',
  'bindings',
  'cmake-js'
];

export interface Manifest {
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  gypfile?: boolean;
  scripts?: Record<string, string>;
}

/** The problems with a manifest's runtime dependencies; empty when rule 4 holds. */
export function dependencyProblems(
  manifest: Manifest,
  allowed: Record<string, string> = ALLOWED
): string[] {
  const names = [
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.optionalDependencies ?? {})
  ];
  return names
    .filter(name => !(name in allowed))
    .map(
      name =>
        `${name} is a new runtime dependency: AGENTS.md rule 4 allows pure JavaScript only; ` +
        `add it to ALLOWED in src/rules/dependencies.test.ts with a reason in the plan`
    );
}

/** The problems with one installed package: a gyp file, or a build tool among its own dependencies. */
export function buildProblems(name: string, manifest: Manifest, files: string[]): string[] {
  const problems: string[] = [];
  if (manifest.gypfile || files.includes('binding.gyp'))
    problems.push(`${name} compiles on install (binding.gyp)`);
  for (const tool of BUILD_TOOLS) {
    if (manifest.dependencies && tool in manifest.dependencies)
      problems.push(`${name} depends on ${tool}`);
  }
  return problems;
}

describe('rule 4: pure JavaScript dependencies only', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(studio, 'package.json'), 'utf8')) as Manifest;

  it('every runtime dependency is one the plan allows', () => {
    assert.deepEqual(dependencyProblems(pkg), []);
  });

  it('no installed runtime dependency compiles on install', () => {
    const problems: string[] = [];
    for (const name of [
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.optionalDependencies ?? {})
    ]) {
      const dir = path.join(studio, 'node_modules', ...name.split('/'));
      const file = path.join(dir, 'package.json');
      if (!fs.existsSync(file)) continue; // an optional package not installed on this OS
      problems.push(
        ...buildProblems(
          name,
          JSON.parse(fs.readFileSync(file, 'utf8')) as Manifest,
          fs.readdirSync(dir)
        )
      );
    }
    assert.deepEqual(problems, []);
  });

  it('a planted native dependency is refused', () => {
    assert.equal(dependencyProblems({ dependencies: { sharp: '^0.33.0' } }).length, 1);
    assert.equal(buildProblems('x', { dependencies: { 'node-gyp': '*' } }, []).length, 1);
    assert.equal(buildProblems('x', {}, ['binding.gyp']).length, 1);
    assert.deepEqual(buildProblems('ws', {}, ['index.js']), []);
  });
});
