// Tests del motor: que junte los resultados de los detectores y aguante si alguno falla.

import { describe, expect, it } from 'vitest';
import { runDiagnostics } from '../src/core/diagnostics.js';
import type { Detector } from '../src/types/diagnostic.js';
import type { ProjectContext } from '../src/types/project-context.js';

// Una "foto" de proyecto inventada: el motor no la mira, solo se la pasa a los detectores
const ctx: ProjectContext = {
  rootPath: '/fake/project',
  packageJson: null,
  packageJsonStatus: 'missing',
  lockfiles: [],
  nodeVersionFiles: [],
  hasGit: false,
  hasDocker: false,
  hasEnvExample: false,
  hasNodeModules: false,
  missingDependencies: [],
};

// Detectores de mentira para probar el motor
const nodeOk: Detector = () => [{ id: 'node.ok', severity: 'ok', title: 'Node.js 24.0.0' }];
const gitWarning: Detector = async () => [{ id: 'git.no-user', severity: 'warning', title: 'Git user is not set' }];
const twoErrors: Detector = () => [
  { id: 'deps.missing', severity: 'error', title: 'Dependencies are not installed' },
  { id: 'env.missing', severity: 'error', title: '.env is missing' },
];

describe('runDiagnostics', () => {
  it('returns an empty report when there are no detectors', async () => {
    const run = await runDiagnostics(ctx, []);

    expect(run.diagnostics).toEqual([]);
    expect(run.summary).toEqual({ error: 0, warning: 0, info: 0, ok: 0 });
  });

  it('joins the results of normal and async detectors, in order', async () => {
    const run = await runDiagnostics(ctx, [nodeOk, gitWarning, twoErrors]);

    expect(run.diagnostics.map((d) => d.id)).toEqual(['node.ok', 'git.no-user', 'deps.missing', 'env.missing']);
    expect(run.summary).toEqual({ error: 2, warning: 1, info: 0, ok: 1 });
  });

  it('passes the project context to every detector', async () => {
    let received: ProjectContext | undefined;
    const spy: Detector = (c) => {
      received = c;
      return [];
    };
    await runDiagnostics(ctx, [spy]);

    expect(received).toBe(ctx);
  });

  it('keeps going when a detector crashes, and reports it as a warning', async () => {
    function brokenDetector(): never {
      throw new Error('boom');
    }
    const run = await runDiagnostics(ctx, [nodeOk, brokenDetector, twoErrors]);

    expect(run.diagnostics.map((d) => d.id)).toEqual([
      'node.ok',
      'internal.detector-failed',
      'deps.missing',
      'env.missing',
    ]);
    expect(run.diagnostics[1]?.severity).toBe('warning');
    expect(run.diagnostics[1]?.title).toContain('brokenDetector');
  });

  it('also handles async detectors that fail', async () => {
    const rejecting: Detector = async () => {
      throw new Error('boom');
    };
    const run = await runDiagnostics(ctx, [rejecting]);

    expect(run.diagnostics[0]?.id).toBe('internal.detector-failed');
  });

  it('never shows the error message, which could contain a secret', async () => {
    const leaky: Detector = () => {
      throw new Error('Cannot parse line: DATABASE_PASSWORD=super-secret-123');
    };
    const run = await runDiagnostics(ctx, [leaky]);

    expect(JSON.stringify(run)).not.toContain('super-secret-123');
  });
});
