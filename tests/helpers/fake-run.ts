// Un runCommand de mentira para los tests de detectores.
// Responde segun una tabla ('git --version' → resultado) y anota cada llamada,
// asi se puede simular cualquier situacion sin depender de lo que tenga instalado la maquina.

import type { CommandRunner, RunOptions, RunResult } from '../../src/utils/run.js';

// Resultados listos para armar las tablas
export const ok = (stdout: string): RunResult => ({
  ok: true,
  notFound: false,
  timedOut: false,
  exitCode: 0,
  stdout,
  stderr: '',
});
export const failed = (exitCode = 1): RunResult => ({
  ok: false,
  notFound: false,
  timedOut: false,
  exitCode,
  stdout: '',
  stderr: '',
});
export const notFound: RunResult = { ok: false, notFound: true, timedOut: false, exitCode: 1, stdout: '', stderr: '' };

export interface FakeCall {
  command: string; // el comando completo, ej: 'git config user.name'
  options?: RunOptions;
}

// Lo que no esta en la tabla responde "no instalado"
export function fakeRun(responses: Record<string, RunResult>): { run: CommandRunner; calls: FakeCall[] } {
  const calls: FakeCall[] = [];
  const run: CommandRunner = (command, args, options) => {
    const full = [command, ...args].join(' ');
    calls.push({ command: full, options });
    return responses[full] ?? notFound;
  };
  return { run, calls };
}
