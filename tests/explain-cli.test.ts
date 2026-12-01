// Tests del comando `whynotrun explain`, ejecutando la CLI de verdad.

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatExplanation } from '../src/core/report.js';
import { explainError } from '../src/explain/patterns.js';

const cliEntry = fileURLToPath(new URL('../src/cli/index.ts', import.meta.url));
const tsxLoader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;

// input: lo que llega por la tuberia (como en `npm run dev 2>&1 | whynotrun explain`)
function runExplain(args: string[], input = '') {
  const result = spawnSync(process.execPath, ['--import', tsxLoader, cliEntry, 'explain', ...args], {
    input,
    encoding: 'utf8',
    timeout: 30_000,
    env: { ...process.env, FORCE_COLOR: '0' },
  });
  return { stdout: result.stdout, stderr: result.stderr, status: result.status };
}

describe('whynotrun explain', () => {
  it('explains an error given as an argument', () => {
    const { stdout, status } = runExplain(['Error: listen EADDRINUSE: address already in use :::3000']);

    expect(status).toBe(0);
    expect(stdout).toContain('whynotrun: explaining your error');
    expect(stdout).toContain('✖ Port 3000 is already in use (EADDRINUSE)');
  });

  it('joins several words without quotes', () => {
    const { stdout } = runExplain(['Error:', 'connect', 'ECONNREFUSED', '127.0.0.1:5432']);

    expect(stdout).toContain('PostgreSQL');
  });

  it('reads the error from a pipe', () => {
    const { stdout, status } = runExplain([], "node:internal\nError: Cannot find module 'express'\nRequire stack:");

    expect(status).toBe(0);
    expect(stdout).toContain('A library is missing: express');
  });

  it('says when it does not recognize the error, and suggests what to do', () => {
    const { stdout, status } = runExplain(['something strange happened']);

    expect(status).toBe(0);
    expect(stdout).toContain("I don't recognize this error yet.");
    expect(stdout).toContain('whynotrun doctor');
  });

  it('asks for the error when nothing was given', () => {
    const { stderr, status } = runExplain([], '');

    expect(status).toBe(1);
    expect(stderr).toContain('whynotrun explain "Error: listen EADDRINUSE :::3000"');
  });

  it('prints JSON with --json', () => {
    const { stdout } = runExplain(['--json', 'EADDRINUSE :::5173']);
    const result = JSON.parse(stdout);

    expect(result).toMatchObject({ tool: 'whynotrun', recognized: true });
    expect(result.explanations[0].id).toBe('explain.port-in-use');
  });
});

describe('formatExplanation', () => {
  it('uses the same layout as the doctor report', () => {
    const text = formatExplanation(explainError("Cannot find module 'react'", 'win32'), { color: false });

    expect(text).toBe(
      [
        '🔎 whynotrun: explaining your error',
        '',
        '✖ A library is missing: react (MODULE_NOT_FOUND)',
        '   Why:      The code uses a library that is not installed in node_modules.',
        '   Fix:      Install the dependencies. If it still fails, the library may be missing from package.json:',
        '             npm install',
        '             npm install react',
      ].join('\n'),
    );
  });
});
