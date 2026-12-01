// Tests de los puertos: la revision real con un servidor de prueba, y el detector.

import { createServer, type Server } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readPortValue } from '../src/core/env-files.js';
import { scanProject } from '../src/core/scanner.js';
import { createPortsDetector } from '../src/detectors/ports.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { isPortInUse } from '../src/utils/port.js';
import { fakeRun } from './helpers/fake-run.js';
import { createTempProject } from './helpers/temp-project.js';

describe('readPortValue', () => {
  it('reads PORT only when it is a valid port number', () => {
    const read = (text: string) => readPortValue(join(createTempProject({ '.env': text }), '.env'));

    expect(read('DATABASE_URL=x\nPORT=4000')).toBe(4000);
    expect(read('export PORT="8080" # dev')).toBe(8080);
    expect(read('PORT=99999')).toBeNull();
    expect(read('PORT=${OTHER_PORT}')).toBeNull();
    expect(read('PORT=secret-looking-text')).toBeNull();
    expect(read('API_PORT=4000')).toBeNull();
  });

  it('prefers .env.local over .env, like Vite and Next.js', () => {
    const root = createTempProject({ '.env': 'PORT=3000', '.env.local': 'PORT=4000' });

    expect(scanProject(root).envPort).toBe(4000);
  });
});

describe('isPortInUse', () => {
  let server: Server | undefined;
  afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

  it('detects a port that has a program listening, and a free one', async () => {
    server = createServer().listen(0, '127.0.0.1'); // 0 = que el sistema elija un puerto libre
    await new Promise((ready) => server!.once('listening', ready));
    const port = (server.address() as { port: number }).port;

    expect(await isPortInUse(port)).toBe(true);

    await new Promise<void>((done) => server!.close(() => done()));
    server = undefined;
    expect(await isPortInUse(port)).toBe(false);
  });
});

describe('ports detector', () => {
  // Simula que los puertos de la lista estan ocupados y el resto libres
  const busy = (...ports: number[]) => async (port: number) => ports.includes(port);

  async function check(files: Record<string, string>, busyPorts: number[] = [], platform: NodeJS.Platform = 'win32') {
    const ctx = scanProject(createTempProject(files));
    // fakeRun({}): netstat "no responde", asi el test no depende de lo que este abierto en la maquina
    return (await createPortsDetector(busy(...busyPorts), platform, fakeRun({}).run)(ctx)) as Diagnostic[];
  }

  const viteReact = JSON.stringify({ dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^7.0.0' } });
  const next = JSON.stringify({ dependencies: { next: '15.0.0' } });

  it('says the framework port is free', async () => {
    expect(await check({ 'package.json': viteReact })).toEqual([
      { id: 'ports.free', severity: 'ok', title: "Port 5173 is free (React + Vite's default port)" },
    ]);
  });

  it('warns when the port is in use, with Windows commands to find and close the program', async () => {
    const [result] = await check({ 'package.json': viteReact }, [5173], 'win32');

    expect(result?.id).toBe('ports.in-use');
    expect(result?.severity).toBe('warning');
    expect(result?.commands).toEqual(['netstat -ano | findstr :5173', 'taskkill /PID <PID> /F']);
  });

  it('uses lsof and kill on macOS and Linux', async () => {
    const [result] = await check({ 'package.json': viteReact }, [5173], 'darwin');

    expect(result?.commands).toEqual(['lsof -i :5173', 'kill <PID>']);
  });

  it('checks PORT from .env, and Next.js uses it instead of 3000', async () => {
    const results = await check({ 'package.json': next, '.env': 'PORT=4000' });

    expect(results.map((r) => r.title)).toEqual(['Port 4000 is free (PORT in .env)']);
  });

  it('checks both PORT and the Vite port, because Vite ignores PORT', async () => {
    const results = await check({ 'package.json': viteReact, '.env': 'PORT=4000' });

    expect(results.map((r) => r.title)).toEqual([
      'Port 4000 is free (PORT in .env)',
      "Port 5173 is free (React + Vite's default port)",
    ]);
  });

  it('checks nothing when it does not know any port', async () => {
    expect(await check({ 'package.json': JSON.stringify({ dependencies: { express: '^5.0.0' } }) })).toEqual([]);
  });
});
