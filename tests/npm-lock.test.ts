// Tests de la comparacion entre package-lock.json y lo que npm dejo instalado.

import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { npmInstallMatchesLock } from '../src/core/npm-lock.js';
import { scanProject } from '../src/core/scanner.js';
import { createLockfilesDetector } from '../src/detectors/lockfiles.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { createTempProject } from './helpers/temp-project.js';

const lock = (packages: object) => JSON.stringify({ lockfileVersion: 3, packages: { '': { name: 'app' }, ...packages } });
const installed = (packages: object) => JSON.stringify({ lockfileVersion: 3, packages });

function project(wanted: object, actual: object) {
  return createTempProject({
    'package.json': JSON.stringify({ dependencies: { react: '^19.0.0' } }),
    'package-lock.json': lock(wanted),
    'node_modules/.package-lock.json': installed(actual),
    'node_modules/react/package.json': '{}',
  });
}

describe('npmInstallMatchesLock', () => {
  it('matches when every package is installed in the same version', () => {
    const packages = { 'node_modules/react': { version: '19.0.0' } };

    expect(npmInstallMatchesLock(project(packages, packages))).toBe(true);
  });

  it('ignores optional packages that were not installed (for example, for other systems)', () => {
    const root = project(
      { 'node_modules/react': { version: '19.0.0' }, 'node_modules/@esbuild/linux-x64': { version: '0.25.0', optional: true } },
      { 'node_modules/react': { version: '19.0.0' } },
    );

    expect(npmInstallMatchesLock(root)).toBe(true);
  });

  it('does not match when a package is missing or has another version', () => {
    const missing = project(
      { 'node_modules/react': { version: '19.0.0' }, 'node_modules/express': { version: '5.0.0' } },
      { 'node_modules/react': { version: '19.0.0' } },
    );
    const otherVersion = project(
      { 'node_modules/react': { version: '19.1.0' } },
      { 'node_modules/react': { version: '19.0.0' } },
    );

    expect(npmInstallMatchesLock(missing)).toBe(false);
    expect(npmInstallMatchesLock(otherVersion)).toBe(false);
  });

  it('returns null when it cannot compare (missing file or old npm 6 format)', () => {
    expect(npmInstallMatchesLock(createTempProject({ 'package-lock.json': lock({}) }))).toBeNull();
    const oldFormat = createTempProject({
      'package-lock.json': JSON.stringify({ lockfileVersion: 1, dependencies: {} }),
      'node_modules/.package-lock.json': installed({}),
    });
    expect(npmInstallMatchesLock(oldFormat)).toBeNull();
  });
});

describe('lockfiles detector with npm contents', () => {
  const HOUR = 60 * 60 * 1000;

  function check(root: string) {
    return createLockfilesDetector('win32')(scanProject(root)) as Diagnostic[];
  }

  // Simula lo que pasa al cambiar de rama: package-lock.json queda con una fecha mas nueva
  function makeLockfileLookNewer(root: string) {
    const old = new Date(Date.now() - HOUR);
    utimesSync(join(root, 'node_modules', '.package-lock.json'), old, old);
  }

  it('does not warn after switching branches when nothing really changed', () => {
    const packages = { 'node_modules/react': { version: '19.0.0' } };
    const root = project(packages, packages);
    makeLockfileLookNewer(root);

    expect(check(root)).toEqual([]);
  });

  it('warns when the contents differ, even if the dates look fine', () => {
    const root = project({ 'node_modules/react': { version: '19.1.0' } }, { 'node_modules/react': { version: '19.0.0' } });

    const [result] = check(root);
    expect(result?.id).toBe('lockfiles.outdated-install');
    expect(result?.evidence).toBe('node_modules does not match package-lock.json');
    expect(result?.commands).toEqual(['npm install']);
  });
});
