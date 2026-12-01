// Tests del detector de lockfiles.

import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { createLockfilesDetector } from '../src/detectors/lockfiles.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { fakeContext } from './helpers/context.js';
import { createTempProject } from './helpers/temp-project.js';

const pkg = (fields: object = {}) => JSON.stringify({ name: 'my-app', ...fields });

function check(files: Record<string, string>, platform: NodeJS.Platform = 'win32') {
  return createLockfilesDetector(platform)(scanProject(createTempProject(files))) as Diagnostic[];
}

describe('lockfiles detector (mixed lockfiles)', () => {
  it('says nothing when there is a single lockfile', () => {
    expect(check({ 'package.json': pkg(), 'package-lock.json': '{}' })).toEqual([]);
  });

  it('warns about lockfiles from different package managers', () => {
    const [result] = check({ 'package.json': pkg(), 'package-lock.json': '{}', 'yarn.lock': '' });

    expect(result?.id).toBe('lockfiles.mixed');
    expect(result?.severity).toBe('warning');
    expect(result?.evidence).toBe('Found: package-lock.json (npm), yarn.lock (yarn)');
  });

  it('does not suggest deleting anything when it is not clear which one is right', () => {
    const [result] = check({ 'package.json': pkg(), 'package-lock.json': '{}', 'yarn.lock': '' });

    expect(result?.commands).toBeUndefined();
    expect(result?.solution).toContain('Ask your team');
  });

  it('suggests which lockfiles to delete when packageManager says which one is right', () => {
    const files = {
      'package.json': pkg({ packageManager: 'pnpm@9.1.0' }),
      'package-lock.json': '{}',
      'yarn.lock': '',
      'pnpm-lock.yaml': '',
    };

    expect(check(files, 'win32')[0]?.commands).toEqual(['del package-lock.json', 'del yarn.lock', 'pnpm install']);
    expect(check(files, 'darwin')[0]?.commands).toEqual(['rm package-lock.json', 'rm yarn.lock', 'pnpm install']);
  });

  it('does not count package-lock.json and npm-shrinkwrap.json as different managers', () => {
    expect(check({ 'package.json': pkg(), 'package-lock.json': '{}', 'npm-shrinkwrap.json': '{}' })).toEqual([]);
  });

  it('only mentions the two bun formats as information', () => {
    const [result] = check({ 'package.json': pkg(), 'bun.lock': '', 'bun.lockb': '' });

    expect(result?.id).toBe('lockfiles.bun-both');
    expect(result?.severity).toBe('info');
  });
});

describe('lockfiles detector (out of date install)', () => {
  const HOUR = 60 * 60 * 1000;
  const now = Date.now();

  // Un proyecto npm ya instalado, con las fechas que le pasemos
  function checkTimes(lockfileTime: number, installTime: number | undefined, overrides: object = {}) {
    const ctx = fakeContext({
      packageJson: {},
      packageJsonStatus: 'ok',
      lockfiles: ['package-lock.json'],
      hasNodeModules: true,
      lockfileTimes: { 'package-lock.json': lockfileTime },
      installMarkerTimes: installTime === undefined ? {} : { '.package-lock.json': installTime },
      ...overrides,
    });
    return createLockfilesDetector('win32')(ctx) as Diagnostic[];
  }

  it('warns when the lockfile changed after the last install', () => {
    const [result] = checkTimes(now, now - HOUR);

    expect(result?.id).toBe('lockfiles.outdated-install');
    expect(result?.severity).toBe('warning');
    expect(result?.evidence).toBe('package-lock.json changed after the last npm install');
    expect(result?.commands).toEqual(['npm install']);
  });

  it('does not warn right after installing (both files written almost at the same time)', () => {
    expect(checkTimes(now, now - 2000)).toEqual([]);
    expect(checkTimes(now - HOUR, now)).toEqual([]);
  });

  it('says nothing when it does not know when the last install was', () => {
    expect(checkTimes(now, undefined)).toEqual([]);
  });

  it('leaves it to the dependencies check when some are already missing', () => {
    expect(checkTimes(now, now - HOUR, { missingDependencies: ['express'] })).toEqual([]);
  });

  it('reads the real file dates through the scanner', () => {
    const root = createTempProject({
      'package.json': pkg({ dependencies: {} }),
      'package-lock.json': '{}',
      'node_modules/.package-lock.json': '{}',
    });
    const anHourAgo = new Date(now - HOUR);
    utimesSync(join(root, 'node_modules', '.package-lock.json'), anHourAgo, anHourAgo);

    const [result] = createLockfilesDetector('win32')(scanProject(root)) as Diagnostic[];

    expect(result?.id).toBe('lockfiles.outdated-install');
  });
});
