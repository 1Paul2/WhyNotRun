// Tests del detector del gestor de paquetes (npm, pnpm, yarn o bun).

import { homedir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { createPackageManagerDetector } from '../src/detectors/package-manager.js';
import { detectPackageManager } from '../src/shared/package-manager.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import type { RunResult } from '../src/utils/run.js';
import { failed, fakeRun, ok } from './helpers/fake-run.js';
import { createTempProject } from './helpers/temp-project.js';

const pkg = (fields: object = {}) => JSON.stringify({ name: 'my-app', ...fields });

function scan(files: Record<string, string>) {
  return scanProject(createTempProject(files));
}

function check(
  files: Record<string, string>,
  responses: Record<string, RunResult>,
  options: { platform?: NodeJS.Platform; node?: string } = {},
) {
  const { run, calls } = fakeRun(responses);
  const detector = createPackageManagerDetector(run, options.platform ?? 'win32', options.node ?? 'v24.19.0');
  return { results: detector(scan(files)) as Diagnostic[], calls };
}

describe('detectPackageManager', () => {
  it('prefers the packageManager field over the lockfile', () => {
    const ctx = scan({
      'package.json': pkg({ packageManager: 'pnpm@9.1.0+sha512.abc123' }),
      'package-lock.json': '{}',
    });

    expect(detectPackageManager(ctx)).toEqual({
      name: 'pnpm',
      expectedVersion: '9.1.0',
      source: 'package.json (packageManager)',
    });
  });

  it('uses the lockfile when there is no packageManager field', () => {
    expect(detectPackageManager(scan({ 'package.json': pkg(), 'yarn.lock': '' }))?.name).toBe('yarn');
    expect(detectPackageManager(scan({ 'package.json': pkg(), 'bun.lockb': '' }))?.name).toBe('bun');
    expect(detectPackageManager(scan({ 'package.json': pkg(), 'pnpm-lock.yaml': '' }))?.source).toBe('pnpm-lock.yaml');
  });

  it('ignores a packageManager it does not know and falls back to the lockfile', () => {
    const ctx = scan({ 'package.json': pkg({ packageManager: 'deno@2.0.0' }), 'yarn.lock': '' });

    expect(detectPackageManager(ctx)?.name).toBe('yarn');
  });

  it('defaults to npm when there is only a package.json', () => {
    expect(detectPackageManager(scan({ 'package.json': pkg() }))).toEqual({
      name: 'npm',
      expectedVersion: null,
      source: 'default',
    });
  });

  it('returns null for a folder that is not a Node.js project', () => {
    expect(detectPackageManager(scan({}))).toBeNull();
  });
});

describe('package manager detector', () => {
  it('shows the version and where the package manager was detected from', () => {
    const { results } = check({ 'package.json': pkg(), 'pnpm-lock.yaml': '' }, { 'pnpm --version': ok('9.12.0') });

    expect(results).toEqual([
      { id: 'package-manager.version', severity: 'ok', title: 'pnpm 9.12.0 (detected from pnpm-lock.yaml)' },
    ]);
  });

  it('asks for the version from the home folder and without network, never from the project', () => {
    const { calls } = check({ 'package.json': pkg(), 'yarn.lock': '' }, { 'yarn --version': ok('1.22.22') });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.options?.cwd).toBe(homedir());
    expect(calls[0]?.options?.env).toMatchObject({ COREPACK_ENABLE_NETWORK: '0' });
  });

  it('does nothing in a folder that is not a Node.js project', () => {
    const { results, calls } = check({}, {});

    expect(results).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('suggests corepack enable when pnpm or yarn is missing', () => {
    const { results } = check({ 'package.json': pkg(), 'pnpm-lock.yaml': '' }, {});

    expect(results[0]?.id).toBe('package-manager.not-installed');
    expect(results[0]?.severity).toBe('error');
    expect(results[0]?.evidence).toBe('This project uses pnpm (detected from pnpm-lock.yaml)');
    expect(results[0]?.commands).toEqual(['corepack enable']);
    expect(results[0]?.solution).toContain('EPERM');
  });

  it('installs corepack first on Node.js 25 and newer', () => {
    const { results } = check({ 'package.json': pkg(), 'yarn.lock': '' }, {}, { node: 'v25.1.0', platform: 'linux' });

    expect(results[0]?.commands).toEqual(['npm install -g corepack', 'corepack enable']);
    expect(results[0]?.solution).not.toContain('EPERM'); // el aviso de EPERM es solo para Windows
  });

  it('suggests npm install -g bun when bun is missing', () => {
    const { results } = check({ 'package.json': pkg(), 'bun.lock': '' }, {});

    expect(results[0]?.commands).toEqual(['npm install -g bun']);
  });

  it('explains that Node.js is broken when npm is missing', () => {
    const { results } = check({ 'package.json': pkg() }, {});

    expect(results[0]?.severity).toBe('error');
    expect(results[0]?.solution).toContain('nodejs.org');
    expect(results[0]?.commands).toBeUndefined();
  });

  it('warns when the major version differs from packageManager', () => {
    const { results } = check(
      { 'package.json': pkg({ packageManager: 'pnpm@9.1.0' }) },
      { 'pnpm --version': ok('8.15.0') },
    );

    expect(results[0]?.id).toBe('package-manager.version-mismatch');
    expect(results[0]?.severity).toBe('warning');
    expect(results[0]?.evidence).toBe('You have 8.15.0\npackage.json (packageManager) asks for 9.1.0');
    expect(results[0]?.commands).toEqual(['corepack enable']);
    expect(results[0]?.explanation).toContain('main version of pnpm (for example 8 instead of 9)');
  });

  it('accepts a different minor version of the same major', () => {
    const { results } = check(
      { 'package.json': pkg({ packageManager: 'pnpm@9.1.0' }) },
      { 'pnpm --version': ok('9.4.0') },
    );

    expect(results[0]?.severity).toBe('ok');
  });

  it('says it could not check when the command fails without a version', () => {
    const { results } = check({ 'package.json': pkg(), 'yarn.lock': '' }, { 'yarn --version': failed(1) });

    expect(results[0]?.id).toBe('package-manager.unknown');
    expect(results[0]?.severity).toBe('info');
  });
});
