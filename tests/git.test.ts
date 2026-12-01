// Tests del detector de Git. Usan un runCommand de mentira para simular cualquier situacion
// (Git no instalado, sin nombre configurado, etc.) sin depender de lo que tenga la maquina.

import { describe, expect, it } from 'vitest';
import { createGitDetector } from '../src/detectors/git.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import type { ProjectContext } from '../src/types/project-context.js';
import type { RunResult } from '../src/utils/run.js';
import { failed, fakeRun, ok } from './helpers/fake-run.js';

const ctx: ProjectContext = {
  rootPath: 'C:\\Users\\poll\\mi app',
  packageJson: null,
  packageJsonStatus: 'missing',
  lockfiles: [],
  nodeVersionFiles: [],
  hasGit: true,
  hasDocker: false,
  hasEnvExample: false,
  hasNodeModules: false,
  missingDependencies: [],
};

// `git config <clave>` termina con codigo 1 cuando la clave no esta configurada
const unset = failed(1);

// Respuestas por defecto: Git instalado y con nombre y email configurados
const allGood: Record<string, RunResult> = {
  'git --version': ok('git version 2.54.0.windows.1'),
  'git config user.name': ok('Poll Private Name'),
  'git config user.email': ok('private@example.com'),
};

function check(responses: Record<string, RunResult>, context = ctx, platform: NodeJS.Platform = 'win32') {
  const { run, calls } = fakeRun(responses);
  const results = createGitDetector(run, platform)(context) as Diagnostic[];
  return { results, calls };
}

describe('git detector', () => {
  it('passes when Git is installed and configured', () => {
    const { results } = check(allGood);

    expect(results.map((r) => [r.id, r.severity])).toEqual([
      ['git.version', 'ok'],
      ['git.identity', 'ok'],
    ]);
    expect(results[0]?.title).toBe('Git 2.54.0');
  });

  it('warns when Git is not installed and suggests how to install it on each system', () => {
    const windows = check({}, ctx, 'win32');
    const mac = check({}, ctx, 'darwin');
    const linux = check({}, ctx, 'linux');

    expect(windows.results).toHaveLength(1);
    expect(windows.results[0]?.id).toBe('git.not-installed');
    expect(windows.results[0]?.commands).toEqual(['winget install Git.Git']);
    expect(mac.results[0]?.commands).toEqual(['brew install git']);
    expect(linux.results[0]?.commands).toEqual(['sudo apt install git']);
  });

  it('stops after "not installed" without running other git commands', () => {
    const { calls } = check({});

    expect(calls.map((c) => c.command)).toEqual(['git --version']);
  });

  it('tells you when the folder is not a repository', () => {
    const { results } = check(allGood, { ...ctx, hasGit: false });

    expect(results.map((r) => r.id)).toContain('git.not-a-repository');
  });

  it('only suggests the setting that is missing', () => {
    const { results } = check({ ...allGood, 'git config user.email': unset });
    const identity = results.find((r) => r.id === 'git.identity-missing');

    expect(identity?.severity).toBe('warning');
    expect(identity?.commands).toEqual(['git config --global user.email "you@example.com"']);
  });

  it('suggests both settings when neither is set', () => {
    const { results } = check({ 'git --version': allGood['git --version']! });
    const identity = results.find((r) => r.id === 'git.identity-missing');

    expect(identity?.commands).toHaveLength(2);
  });

  it('reads the settings from inside the project folder', () => {
    const { calls } = check(allGood);
    const configCalls = calls.filter((c) => c.command.startsWith('git config'));

    expect(configCalls.every((c) => c.options?.cwd === ctx.rootPath)).toBe(true);
  });

  it('says it could not check when git config fails in an unexpected way', () => {
    const broken = failed(128);
    const { results } = check({ ...allGood, 'git config user.name': broken });

    expect(results.map((r) => r.id)).toContain('git.identity-unknown');
  });

  it('never shows your name or email', () => {
    const { results } = check(allGood);
    const output = JSON.stringify(results);

    expect(output).not.toContain('Poll Private Name');
    expect(output).not.toContain('private@example.com');
  });
});
