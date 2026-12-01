// Tests de la CLI: la ejecutan como lo haria una persona en la terminal y revisan la salida.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Rutas absolutas, para que los tests funcionen sin importar desde que carpeta se corran
const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const cliEntry = fileURLToPath(new URL('../src/cli/index.ts', import.meta.url));

// Corre la CLI con Node + tsx (sin compilar) y devuelve lo que imprimio y su codigo de salida
function runCli(args: string[]) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', cliEntry, ...args], {
    cwd: projectRoot,
    encoding: 'utf8',
    timeout: 30_000,
  });
  return { stdout: result.stdout, stderr: result.stderr, status: result.status };
}

describe('whynotrun CLI', () => {
  it('prints the same version as package.json', () => {
    const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const { stdout, status } = runCli(['--version']);

    expect(status).toBe(0);
    expect(stdout.trim()).toBe(version);
  });

  it('lists the doctor command in --help', () => {
    const { stdout, status } = runCli(['--help']);

    expect(status).toBe(0);
    expect(stdout).toContain('doctor');
  });

  it('checks the folder given with --path', () => {
    const { stdout, status } = runCli(['doctor', '--path', projectRoot]);

    expect(status).toBe(0);
    expect(stdout).toContain('whynotrun: checking');
  });

  it('fails with exit code 1 when the folder does not exist', () => {
    const { stderr, status } = runCli(['doctor', '--path', 'this-folder-does-not-exist']);

    expect(status).toBe(1);
    expect(stderr).toContain('Folder not found');
  });
});
