// Test obligatorio de seguridad: whynotrun NUNCA muestra el valor de una variable de entorno.
//
// Arma un proyecto con secretos falsos en todos los lugares donde suelen estar (.env, .env.local,
// .env.example y hasta escritos en el codigo) y provoca todos los avisos de variables de entorno.
// Despues revisa que ninguno de esos valores aparezca en la salida de la herramienta ni en los
// datos internos que arma el scanner.

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { runDiagnostics } from '../src/core/diagnostics.js';
import { scanProject } from '../src/core/scanner.js';
import { allDetectors } from '../src/detectors/index.js';
import { createTempProject } from './helpers/temp-project.js';

// Secretos falsos con formatos realistas (claves de pago, contrasenas en URLs, tokens de GitHub)
const SECRETS = [
  'sk_live_FAKE9f8e7d6c5b4a3210',
  'FakePassw0rd!2026',
  'ghp_FAKEtoken0123456789abcdefghij',
  'AKIAFAKEACCESSKEY0000',
  'example-value-in-the-template',
];

function projectWithSecrets(): string {
  return createTempProject({
    'package.json': JSON.stringify({ name: 'leaky-app', scripts: { dev: 'node server.js' } }),
    '.git/HEAD': 'ref: refs/heads/main',
    '.gitignore': 'node_modules\n', // a proposito NO ignora .env, para provocar ese aviso
    '.env.example': [
      `DATABASE_URL=postgres://admin:${SECRETS[4]}@localhost/db`,
      'STRIPE_SECRET_KEY=',
      'MISSING_ONE=',
    ].join('\n'),
    '.env': [
      `DATABASE_URL=postgres://admin:${SECRETS[1]}@db.example.com:5432/prod`,
      `STRIPE_SECRET_KEY=${SECRETS[0]}`,
    ].join('\n'),
    '.env.local': `GITHUB_TOKEN="${SECRETS[2]}"`,
    'server.js': [
      `const awsKey = "${SECRETS[3]}";`,
      'const url = process.env.DATABASE_URL;',
      'const used = process.env.ONLY_IN_CODE;',
    ].join('\n'),
  });
}

function expectNoSecrets(text: string) {
  for (const secret of SECRETS) {
    expect(text).not.toContain(secret);
  }
}

describe('secrets never appear', () => {
  it('in the data the scanner collects', () => {
    expectNoSecrets(JSON.stringify(scanProject(projectWithSecrets())));
  });

  it('in the results of every check', async () => {
    const ctx = scanProject(projectWithSecrets());
    const run = await runDiagnostics(ctx, allDetectors);

    // Confirmamos que de verdad se dispararon los avisos de variables de entorno
    const ids = run.diagnostics.map((d) => d.id);
    expect(ids).toContain('env.not-ignored');
    expect(ids).toContain('env.variables-missing');
    expect(ids).toContain('env.used-not-defined');

    expectNoSecrets(JSON.stringify(run));
  });

  // El historial va a una carpeta temporal, para poder revisarlo y no tocar la cache real
  function runCli(extraArgs: string[] = [], cacheDir = createTempProject()) {
    const cliEntry = fileURLToPath(new URL('../src/cli/index.ts', import.meta.url));
    const tsxLoader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
    const args = ['--import', tsxLoader, cliEntry, 'doctor', '--path', projectWithSecrets(), ...extraArgs];
    return spawnSync(process.execPath, args, {
      encoding: 'utf8',
      timeout: 30_000,
      env: { ...process.env, WHYNOTRUN_CACHE_DIR: cacheDir },
    });
  }

  it('in the text the CLI prints', () => {
    const result = runCli();

    expect(result.stdout).toContain('.env is missing MISSING_ONE'); // la herramienta corrio de verdad
    expectNoSecrets(result.stdout + result.stderr);
  });

  it('in the JSON output (--json)', () => {
    const result = runCli(['--json']);

    expect(JSON.parse(result.stdout).diagnostics.length).toBeGreaterThan(0); // la herramienta corrio de verdad
    expectNoSecrets(result.stdout + result.stderr);
  });

  it('in the history that verify saves', () => {
    const cacheDir = createTempProject();
    runCli([], cacheDir);
    const saved = readdirSync(cacheDir).map((file) => readFileSync(join(cacheDir, file), 'utf8'));

    expect(saved.length).toBeGreaterThan(0); // el historial se guardo de verdad
    expectNoSecrets(saved.join('\n'));
  });
});
