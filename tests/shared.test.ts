// Tests del codigo compartido entre el CLI y la pagina web (src/shared/).

import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectPackageManager, exactVersion, runScriptCommand } from '../src/shared/package-manager.js';
import {
  envNamesFromText,
  parseNodeVersion,
  parsePackageJson,
  portFromText,
  readEnvFileNames,
} from '../src/shared/project-files.js';

const BOM = String.fromCharCode(0xfeff);

describe('src/shared works in the browser too', () => {
  it('never imports Node modules, or code from outside shared/ and types/', () => {
    const folder = new URL('../src/shared/', import.meta.url);
    for (const file of readdirSync(folder)) {
      const code = readFileSync(new URL(file, folder), 'utf8');
      const imports = [...code.matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
      for (const source of imports) {
        // Solo zod (que tambien funciona en el navegador), otros archivos de shared/ y los tipos
        expect(source, `${file} imports ${source}`).toMatch(/^(zod|\.\/[\w-]+\.js|\.\.\/types\/[\w-]+\.js)$/);
      }
    }
  });
});

describe('parsePackageJson', () => {
  it('reads a valid package.json, with or without the invisible BOM mark', () => {
    const text = JSON.stringify({ name: 'app', scripts: { dev: 'vite' }, private: true });

    expect(parsePackageJson(text)).toEqual({ packageJson: { name: 'app', scripts: { dev: 'vite' } }, packageJsonStatus: 'ok' });
    expect(parsePackageJson(BOM + text).packageJsonStatus).toBe('ok');
  });

  it('tells a missing file from a broken one', () => {
    expect(parsePackageJson(null)).toEqual({ packageJson: null, packageJsonStatus: 'missing' });
    expect(parsePackageJson('{ "name": "app", }').packageJsonStatus).toBe('invalid');
    expect(parsePackageJson('{ "scripts": 5 }').packageJsonStatus).toBe('invalid');
    expect(parsePackageJson('').packageJsonStatus).toBe('invalid');
  });
});

describe('parseNodeVersion', () => {
  it('takes the first line with content, without comments or invisible characters', () => {
    expect(parseNodeVersion('# team version\n\n  v22.12.0  # LTS\n20')).toBe('v22.12.0');
    expect(parseNodeVersion(BOM + 'lts/*')).toBe('lts/*');
    expect(parseNodeVersion('22\u001b[31m')).toBe('22[31m');
    expect(parseNodeVersion('\n# nothing\n')).toBeNull();
  });
});

describe('.env text', () => {
  const text = [
    'DATABASE_URL=postgres://user:SECRET@host/db',
    'export API_KEY="sk_live_SECRET"',
    '# COMMENTED=1',
    'PORT=4000 # local',
    'DATABASE_URL=again',
  ].join('\r\n');

  it('returns only the names, in order and without repeats', () => {
    const names = envNamesFromText(text);
    expect(names).toEqual(['DATABASE_URL', 'API_KEY', 'PORT']);
    expect(JSON.stringify(names)).not.toContain('SECRET');
  });

  it('reads PORT only when it is a valid port number', () => {
    expect(portFromText(text)).toBe(4000);
    expect(portFromText('PORT=99999')).toBeNull();
    expect(portFromText('PORT=${OTHER}')).toBeNull();
  });

  it('reads the names of each file that exists', () => {
    const files: Record<string, string> = { '.env.local': 'A=1', '.env': 'B=2' };
    expect(readEnvFileNames(['.env', '.env.local', '.env.test'], (f) => files[f] ?? null)).toEqual([
      { file: '.env', names: ['B'] },
      { file: '.env.local', names: ['A'] },
    ]);
  });
});

describe('package manager', () => {
  it('reads the exact version from the packageManager field', () => {
    expect(exactVersion('9.1.0')).toBe('9.1.0');
    expect(exactVersion('v10.0.0-rc.1')).toBe('10.0.0-rc.1');
    expect(exactVersion('9')).toBeNull();
    expect(exactVersion('latest')).toBeNull();

    const pm = detectPackageManager({
      packageJson: { packageManager: 'pnpm@9.1.0+sha512.abc' },
      packageJsonStatus: 'ok',
      lockfiles: [],
    });
    expect(pm).toEqual({ name: 'pnpm', expectedVersion: '9.1.0', source: 'package.json (packageManager)' });
  });

  it('gives the right command to start the app with each one', () => {
    expect(runScriptCommand('npm', 'dev')).toBe('npm run dev');
    expect(runScriptCommand('npm', 'start')).toBe('npm start');
    expect(runScriptCommand('pnpm', 'dev')).toBe('pnpm dev');
    expect(runScriptCommand('bun', 'start')).toBe('bun run start');
  });
});
