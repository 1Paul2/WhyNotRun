// Tests del detector de dependencias.

import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { dependenciesDetector } from '../src/detectors/dependencies.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { createTempProject } from './helpers/temp-project.js';

function check(files: Record<string, string>) {
  return dependenciesDetector(scanProject(createTempProject(files))) as Diagnostic[];
}

const withDeps = (deps: Record<string, string>, extra: object = {}) =>
  JSON.stringify({ name: 'my-app', dependencies: deps, ...extra });

describe('dependencies detector', () => {
  it('reports that dependencies are not installed, with the npm command', () => {
    const [result] = check({ 'package.json': withDeps({ react: '^19.0.0' }), 'package-lock.json': '{}' });

    expect(result).toEqual({
      id: 'dependencies.not-installed',
      severity: 'error',
      title: 'Dependencies are not installed',
      explanation: "node_modules doesn't exist, so the app can't find its libraries.",
      solution: 'Install them with npm (detected from package-lock.json):',
      commands: ['npm install'],
    });
  });

  it('uses the install command of the detected package manager', () => {
    const [pnpm] = check({ 'package.json': withDeps({ react: '^19.0.0' }), 'pnpm-lock.yaml': '' });
    const [yarn] = check({ 'package.json': withDeps({ react: '^19.0.0' }, { packageManager: 'yarn@4.5.0' }) });

    expect(pnpm?.commands).toEqual(['pnpm install']);
    expect(yarn?.commands).toEqual(['yarn install']);
  });

  it('says just "with npm" when there is no lockfile', () => {
    const [result] = check({ 'package.json': withDeps({ react: '^19.0.0' }) });

    expect(result?.solution).toBe('Install them with npm:');
  });

  it('names the missing dependencies when node_modules is incomplete', () => {
    const [result] = check({
      'package.json': withDeps({ react: '^19.0.0', express: '^5.0.0' }),
      'node_modules/react/package.json': '{}',
    });

    expect(result?.id).toBe('dependencies.missing');
    expect(result?.title).toBe('1 dependency is missing');
    expect(result?.evidence).toBe('Not installed: express');
  });

  it('shows at most 5 names and counts the rest', () => {
    const deps = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((n) => [`pkg-${n}`, '1.0.0']));
    const [result] = check({ 'package.json': withDeps(deps), 'node_modules/': '' });

    expect(result?.title).toBe('7 dependencies are missing');
    expect(result?.evidence).toBe('Not installed: pkg-a, pkg-b, pkg-c, pkg-d, pkg-e and 2 more');
  });

  it('passes when every dependency is installed', () => {
    const results = check({
      'package.json': withDeps({ react: '^19.0.0' }),
      'node_modules/react/package.json': '{}',
    });

    expect(results).toEqual([
      { id: 'dependencies.installed', severity: 'ok', title: 'Dependencies are installed (1 package)' },
    ]);
  });

  it('explains a broken package.json', () => {
    const [result] = check({ 'package.json': '{ "name": "my-app", }' });

    expect(result?.id).toBe('dependencies.package-json-invalid');
    expect(result?.severity).toBe('error');
  });

  it('says nothing when there is no package.json or no dependencies', () => {
    expect(check({})).toEqual([]);
    expect(check({ 'package.json': JSON.stringify({ name: 'no-deps' }) })).toEqual([]);
  });
});
