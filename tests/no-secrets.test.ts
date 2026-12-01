// Test obligatorio de seguridad: whynotrun NUNCA muestra el valor de una variable de entorno.
//
// Arma un proyecto con secretos falsos en todos los lugares donde suelen estar (.env, .env.local,
// .env.example y hasta escritos en el codigo) y provoca todos los avisos de variables de entorno.
// Despues revisa que ninguno de esos valores aparezca en la salida de la herramienta ni en los
// datos internos que arma el scanner.

import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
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

  it('in the text the CLI prints', () => {
    const cliEntry = fileURLToPath(new URL('../src/cli/index.ts', import.meta.url));
    const tsxLoader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
    const result = spawnSync(process.execPath, ['--import', tsxLoader, cliEntry, 'doctor', '--path', projectWithSecrets()], {
      encoding: 'utf8',
      timeout: 30_000,
    });

    expect(result.stdout).toContain('.env is missing MISSING_ONE'); // la herramienta corrio de verdad
    expectNoSecrets(result.stdout + result.stderr);
  });
});
