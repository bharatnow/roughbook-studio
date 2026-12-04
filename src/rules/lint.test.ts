import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

// A planted breach of each ground rule that ESLint holds fails lint (ROUGHBOOK-HARNESS-PLAN.md, H9).
// The code is linted from text under a made-up path, so no file is planted. The config is the real
// one with type-aware parsing off, which these rules do not need.
const studio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

async function lint(filePath: string, code: string): Promise<string[]> {
  const { default: config } = (await import(
    pathToFileURL(path.join(studio, 'eslint.config.mjs')).href
  )) as {
    default: Array<{ languageOptions?: { parserOptions?: Record<string, unknown> } }>;
  };
  const untyped = config.map(entry => {
    if (!entry.languageOptions?.parserOptions?.project) return entry;
    const { project: _project, ...rest } = entry.languageOptions.parserOptions;
    return { ...entry, languageOptions: { ...entry.languageOptions, parserOptions: rest } };
  });
  const eslint = new ESLint({
    cwd: studio,
    overrideConfigFile: true,
    overrideConfig: untyped as never
  });
  const result = (await eslint.lintText(code, { filePath: path.join(studio, filePath) }))[0];
  assert.ok(result, 'no lint result');
  return result.messages.map(m => m.ruleId ?? 'parse error');
}

describe('the ground rules ESLint holds in the studio', () => {
  it('rule 2: process.cwd() outside src/cli.ts is refused', async () => {
    assert.ok(
      (await lint('src/agents/x.ts', 'export const a = process.cwd();\n')).includes(
        'no-restricted-properties'
      )
    );
    assert.deepEqual(await lint('src/cli.ts', 'export const a = process.cwd();\n'), []);
  });

  it('rule 3: process.platform outside launch/ and screenshot/ is refused', async () => {
    assert.ok(
      (await lint('src/agents/x.ts', 'export const a = process.platform;\n')).includes(
        'no-restricted-properties'
      )
    );
    assert.deepEqual(await lint('src/launch/x.ts', 'export const a = process.platform;\n'), []);
  });

  it('rule 3: exec and a shell string are refused, spawn with an array is not', async () => {
    assert.ok(
      (
        await lint('src/agents/x.ts', "import { exec } from 'node:child_process';\nexec('ls');\n")
      ).includes('no-restricted-imports')
    );
    assert.ok(
      (
        await lint(
          'src/agents/x.ts',
          "import { spawn } from 'node:child_process';\nspawn('ls', [], { shell: true });\n"
        )
      ).includes('no-restricted-syntax')
    );
    assert.deepEqual(
      await lint(
        'src/agents/x.ts',
        "import { spawn } from 'node:child_process';\nspawn('ls', []);\n"
      ),
      []
    );
  });
});
