// Tests del detector de Docker, con un runCommand de mentira.

import { homedir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { createDockerDetector } from '../src/detectors/docker.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import type { RunResult } from '../src/utils/run.js';
import { fakeContext } from './helpers/context.js';
import { failed, fakeRun, ok } from './helpers/fake-run.js';

const withDocker = fakeContext({ hasDocker: true, dockerFiles: ['Dockerfile', 'compose.yaml'] });

function check(responses: Record<string, RunResult>, platform: NodeJS.Platform = 'win32', ctx = withDocker) {
  const { run, calls } = fakeRun(responses);
  return { results: createDockerDetector(run, platform)(ctx) as Diagnostic[], calls };
}

const installed = { 'docker --version': ok('Docker version 29.9.2, build a82e528') };

describe('docker detector', () => {
  it('does nothing when the project has no Docker files', () => {
    const { results, calls } = check(installed, 'win32', fakeContext());

    expect(results).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('confirms Docker is installed and running', () => {
    const { results, calls } = check({ ...installed, 'docker info': ok('Server Version: 29.9.2') });

    expect(results).toEqual([{ id: 'docker.running', severity: 'ok', title: 'Docker 29.9.2 (running)' }]);
    expect(calls.every((c) => c.options?.cwd === homedir())).toBe(true);
  });

  it('warns when Docker is installed but not running', () => {
    const { results } = check({ ...installed, 'docker info': failed(1) }, 'win32');

    expect(results[0]?.id).toBe('docker.not-running');
    expect(results[0]?.evidence).toBe('This project has Dockerfile, compose.yaml');
    expect(results[0]?.solution).toContain('Docker Desktop');
    expect(results[0]?.commands).toBeUndefined();
  });

  it('suggests starting the service on Linux', () => {
    const { results } = check({ ...installed, 'docker info': failed(1) }, 'linux');

    expect(results[0]?.commands).toEqual(['sudo systemctl start docker']);
  });

  it('suggests how to install Docker on each system', () => {
    expect(check({}, 'win32').results[0]?.commands).toEqual(['winget install Docker.DockerDesktop']);
    expect(check({}, 'darwin').results[0]?.commands).toEqual(['brew install --cask docker']);
    expect(check({}, 'linux').results[0]?.solution).toContain('docs.docker.com');
  });

  it('does not run docker info when Docker is not installed', () => {
    const { calls } = check({});

    expect(calls.map((c) => c.command)).toEqual(['docker --version']);
  });
});
