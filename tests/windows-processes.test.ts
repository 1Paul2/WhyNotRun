// Tests de la busqueda del programa que ocupa un puerto en Windows (con salidas de netstat y
// tasklist de ejemplo, asi corren en cualquier sistema).

import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { createPortsDetector } from '../src/detectors/ports.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { findListeningPid, findPortOwner } from '../src/utils/windows-processes.js';
import { failed, fakeRun, ok } from './helpers/fake-run.js';
import { createTempProject } from './helpers/temp-project.js';

// Salida real de un Windows en espanol (los titulos traducidos, los datos iguales)
const NETSTAT = [
  'Conexiones activas',
  '',
  '  Proto  Dirección local          Dirección remota        Estado           PID',
  '  TCP    0.0.0.0:445            0.0.0.0:0              LISTENING       4',
  '  TCP    127.0.0.1:51730        127.0.0.1:5173         ESTABLISHED     9999',
  '  TCP    [::1]:5173             [::]:0                 ESCUCHANDO      1234',
  '  UDP    0.0.0.0:5353           *:*                                    2000',
].join('\r\n');

const TASKLIST = ['"System","4","Services","0","5.072 KB"', '"node.exe","1234","Console","1","45.000 KB"'].join('\r\n');

describe('findListeningPid', () => {
  it('finds the PID of the program listening on the port, in any language', () => {
    expect(findListeningPid(NETSTAT, 5173)).toBe(1234); // no confunde la conexion ESTABLISHED del PID 9999
    expect(findListeningPid(NETSTAT, 445)).toBe(4);
  });

  it('returns null when nothing listens on that port', () => {
    expect(findListeningPid(NETSTAT, 3000)).toBeNull();
    expect(findListeningPid(NETSTAT, 173)).toBeNull(); // ':5173' termina en '173' pero no es ':173'
  });
});

describe('findPortOwner', () => {
  it('adds the program name from tasklist', () => {
    const { run } = fakeRun({ 'netstat -ano': ok(NETSTAT), 'tasklist /FO CSV /NH': ok(TASKLIST) });

    expect(findPortOwner(5173, run)).toEqual({ pid: 1234, name: 'node.exe' });
  });

  it('still returns the PID when tasklist fails', () => {
    const { run } = fakeRun({ 'netstat -ano': ok(NETSTAT), 'tasklist /FO CSV /NH': failed() });

    expect(findPortOwner(5173, run)).toEqual({ pid: 1234, name: null });
  });

  it('returns null when netstat fails', () => {
    expect(findPortOwner(5173, fakeRun({}).run)).toBeNull();
  });
});

describe('ports detector on Windows', () => {
  const viteReact = JSON.stringify({ dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^7.0.0' } });

  async function check(files: Record<string, string>, busyPorts: number[]) {
    const { run } = fakeRun({ 'netstat -ano': ok(NETSTAT), 'tasklist /FO CSV /NH': ok(TASKLIST) });
    const detector = createPortsDetector(async (p) => busyPorts.includes(p), 'win32', run);
    return (await detector(scanProject(createTempProject(files)))) as Diagnostic[];
  }

  it('names the program and gives the exact taskkill command', async () => {
    const [result] = await check({ 'package.json': viteReact }, [5173]);

    expect(result?.evidence).toBe("Port 5173 (React + Vite's default port) is used by node.exe (PID 1234)");
    expect(result?.commands).toEqual(['taskkill /PID 1234 /F']);
  });

  it('never suggests closing a Windows system process', async () => {
    const [result] = await check({ 'package.json': viteReact, '.env': 'PORT=445' }, [445]);

    expect(result?.evidence).toContain('System (PID 4)');
    expect(result?.commands).toBeUndefined();
    expect(result?.solution).toContain('PORT=446');
  });
});
