// Tests del detector de lockfiles.

import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { createLockfilesDetector } from '../src/detectors/lockfiles.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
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
