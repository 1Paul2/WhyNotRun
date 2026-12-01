// Tests de runCommand: que ejecute comandos de consulta y entienda bien cada resultado.

import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runCommand } from '../src/utils/run.js';

const scriptsDir = fileURLToPath(new URL('./fixtures/scripts/', import.meta.url));

describe('runCommand', () => {
  it('runs a query command and returns its output', () => {
    const result = runCommand('node', ['--version']);

    expect(result.ok).toBe(true);
    expect(result.notFound).toBe(false);
    expect(result.stdout).toBe(process.version); // ej: 'v24.19.0'
  });

  it('works with npm, which is a .cmd file on Windows', () => {
    const result = runCommand('npm', ['--version']);

    expect(result.ok).toBe(true);
    expect(result.stdout).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('reports notFound when the program is not installed', () => {
    const result = runCommand('whynotrun-program-that-does-not-exist', ['--version']);

    expect(result.ok).toBe(false);
    expect(result.notFound).toBe(true);
  });

  it('reports a failure (but not notFound) when the program exits with an error', () => {
    const result = runCommand('node', ['--this-flag-does-not-exist']);

    expect(result.ok).toBe(false);
    expect(result.notFound).toBe(false);
    expect(result.exitCode).not.toBe(0);
  });

  it('runs inside the folder given with cwd', () => {
    const result = runCommand('node', ['sleep.js'], { cwd: scriptsDir });

    expect(result.ok).toBe(true);
  });

  it('adds the extra environment variables given with env', () => {
    const result = runCommand('node', ['-p', 'process.env.WHYNOTRUN_TEST_VAR'], {
      env: { WHYNOTRUN_TEST_VAR: 'hello' },
    });

    expect(result.stdout).toBe('hello');
  });

  it('stops a command that takes too long', () => {
    const start = Date.now();
    const result = runCommand('node', ['sleep.js'], { cwd: scriptsDir, timeoutMs: 500 });

    expect(result.ok).toBe(false);
    expect(result.timedOut).toBe(true);
    expect(Date.now() - start).toBeLessThan(2500);
  });

  it('refuses arguments that could chain other commands', () => {
    expect(() => runCommand('node', ['--version', '&', 'calc'])).toThrow('Unsafe command token');
    expect(() => runCommand('node', ['--version|calc'])).toThrow('Unsafe command token');
    expect(() => runCommand('node', ['has space'])).toThrow('Unsafe command token');
  });
});
