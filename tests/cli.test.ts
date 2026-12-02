// Tests de la CLI: la ejecutan como lo haria una persona en la terminal y revisan la salida.

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createTempProject } from './helpers/temp-project.js';

// Rutas absolutas, para que los tests funcionen sin importar desde que carpeta se corran
const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const cliEntry = fileURLToPath(new URL('../src/cli/index.ts', import.meta.url));

// Ruta completa a tsx dentro de NUESTRO node_modules. Si solo pusieramos 'tsx', Node lo buscaria
// en la carpeta desde donde se ejecuta, y en los proyectos temporales de prueba no existe.
const tsxLoader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;

// Corre la CLI con Node + tsx (sin compilar) y devuelve lo que imprimio y su codigo de salida.
// `cwd` es la carpeta desde donde se ejecuta, como si la persona hubiera hecho `cd` ahi.
// `cacheDir`: donde guarda el historial; por defecto una carpeta temporal nueva, para no tocar la real.
function runCli(args: string[], cwd = projectRoot, cacheDir = createTempProject()) {
  const result = spawnSync(process.execPath, ['--import', tsxLoader, cliEntry, ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 30_000,
    env: { ...process.env, WHYNOTRUN_CACHE_DIR: cacheDir, FORCE_COLOR: '0' },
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

  it('checks the folder given with --path and prints the report', () => {
    const project = createTempProject({ 'package.json': '{}' }); // su ruta tiene un espacio
    const { stdout, status } = runCli(['doctor', '--path', project]);

    expect(status).toBe(0);
    expect(stdout).toContain(`whynotrun: checking ${project}`);
    expect(stdout).toContain(`✔ Node.js ${process.version.slice(1)}`);
  });

  // El caso de "Listo cuando" del Paso 4: un proyecto recien clonado, sin `npm install`
  it('detects a project without npm install and explains how to fix it', () => {
    const project = createTempProject({
      'package.json': JSON.stringify({ name: 'my-app', dependencies: { express: '^5.0.0' } }),
      'package-lock.json': '{}',
    });
    const { stdout, status } = runCli(['doctor', '--path', project]);

    expect(status).toBe(1); // hay un error, asi que termina con codigo 1
    expect(stdout).toContain('✖ Dependencies are not installed');
    expect(stdout).toContain("Why:      node_modules doesn't exist, so the app can't find its libraries.");
    expect(stdout).toContain('Fix:      Install them with npm (detected from package-lock.json):');
    expect(stdout).toContain('             npm install');
  });

  // El caso de "Listo cuando" del Paso 5: un proyecto con dos lockfiles, que termina diciendo como arrancarlo
  it('warns about mixed lockfiles and ends by saying how to start the app', () => {
    const project = createTempProject({
      'package.json': JSON.stringify({
        scripts: { dev: 'vite' },
        dependencies: { react: '^19.0.0' },
        devDependencies: { vite: '^7.0.0' },
      }),
      'package-lock.json': '{}',
      'yarn.lock': '',
      'node_modules/react/package.json': '{}',
      'node_modules/vite/package.json': '{}',
    });
    const { stdout } = runCli(['doctor', '--path', project]);

    expect(stdout).toContain('⚠ Lockfiles from different package managers');
    expect(stdout).toContain('   Found:    package-lock.json (npm), yarn.lock (yarn)');
    expect(stdout).toContain('ℹ How to start the app');
    expect(stdout).toContain('http://localhost:5173');

    // "Como arrancar" es lo ultimo antes del resumen
    const lines = stdout.trim().split('\n');
    const startLine = lines.findIndex((l) => l.includes('How to start the app'));
    const otherChecks = lines.findLastIndex((l) => /^[✔⚠✖]/.test(l));
    expect(startLine).toBeGreaterThan(otherChecks);
  });

  it('runs doctor in the current folder when called with no arguments', () => {
    const project = createTempProject({ 'package.json': '{}' });
    const { stdout, status } = runCli([], project);

    expect(status).toBe(0);
    // realpathSync: en macOS /var es un acceso directo a /private/var, y un programa que corre
    // dentro de la carpeta ve la ruta real. Es la misma carpeta escrita de otra forma.
    expect(stdout).toContain(`whynotrun: checking ${realpathSync(project)}`);
  });

  it('fails with exit code 1 when the folder does not exist', () => {
    const { stderr, status } = runCli(['doctor', '--path', 'this-folder-does-not-exist']);

    expect(status).toBe(1);
    expect(stderr).toContain('Folder not found');
  });

  it('prints only JSON with --json, and keeps the exit code', () => {
    const project = createTempProject({
      'package.json': JSON.stringify({ dependencies: { express: '^5.0.0' } }),
      'package-lock.json': '{}',
    });
    const { stdout, status } = runCli(['doctor', '--path', project, '--json']);
    const report = JSON.parse(stdout); // falla si hay algo que no sea JSON (iconos, colores, textos)

    expect(status).toBe(1);
    expect(report).toMatchObject({ tool: 'whynotrun', path: project, ok: false });
    expect(report.summary.error).toBeGreaterThanOrEqual(1);
    expect(report.diagnostics.map((d: { id: string }) => d.id)).toContain('dependencies.not-installed');
  });

  it('verify says what was fixed since the last check', () => {
    const cacheDir = createTempProject();
    const project = createTempProject({
      'package.json': JSON.stringify({ dependencies: { express: '^5.0.0' } }),
      'package-lock.json': '{}',
    });

    const first = runCli(['verify', '--path', project], projectRoot, cacheDir);
    expect(first.status).toBe(1);
    expect(first.stdout).toContain('This is the first check of this project');
    // "it" o "them" depende de la maquina: si Git no tiene nombre y email (como en la CI), hay un aviso mas
    expect(first.stdout).toMatch(/Fix (it|them) and run: whynotrun verify/);

    // La persona sigue el consejo e instala las dependencias
    mkdirSync(join(project, 'node_modules', 'express'), { recursive: true });
    writeFileSync(join(project, 'node_modules', 'express', 'package.json'), '{}');

    const second = runCli(['verify', '--path', project], projectRoot, cacheDir);
    expect(second.status).toBe(0);
    expect(second.stdout).toContain('Since the last check');
    expect(second.stdout).toContain('✔ Fixed: Dependencies are not installed');
  });

  it('doctor also saves the result, so the first verify after it can compare', () => {
    const cacheDir = createTempProject();
    const project = createTempProject({ 'package.json': JSON.stringify({ dependencies: { express: '^5.0.0' } }) });

    runCli(['doctor', '--path', project], projectRoot, cacheDir);
    const { stdout } = runCli(['verify', '--path', project, '--json'], projectRoot, cacheDir);
    const report = JSON.parse(stdout);

    expect(report.previousCheck).not.toBeNull();
    expect(report.changes.stillThere.map((r: { id: string }) => r.id)).toContain('dependencies.not-installed');
  });

  it('reports a missing folder as JSON too when --json is used', () => {
    const { stdout, status } = runCli(['doctor', '--path', 'this-folder-does-not-exist', '--json']);

    expect(status).toBe(1);
    expect(JSON.parse(stdout)).toMatchObject({ ok: false, error: 'Folder not found' });
  });
});

// Con un link. Ningun test descarga nada de internet: se prueban los casos que se resuelven antes.
describe('whynotrun <link>', () => {
  it('checks a folder given without --path', () => {
    const project = createTempProject({ 'package.json': '{}' });
    const { stdout, status } = runCli([project]);

    expect(status).toBe(0);
    expect(stdout).toContain(`whynotrun: checking ${project}`);
  });

  it('rejects links that could run programs, without calling Git, also as JSON', () => {
    const text = runCli(['ext::sh -c calc']);
    expect(text.status).toBe(1);
    expect(text.stderr).toContain('This link cannot be used');
    expect(text.stderr).toContain('Only https:// links');
    expect(text.stdout).not.toContain('Downloading');

    const json = runCli(['https://ghp_TOKEN@github.com/owner/app', '--json']);
    expect(json.status).toBe(1);
    expect(json.stdout).not.toContain('ghp_TOKEN');
    expect(JSON.parse(json.stdout)).toMatchObject({ ok: false, error: 'link.invalid' });
  });

  it('checks the copy that is already downloaded instead of downloading again', () => {
    const parent = createTempProject({ 'app/package.json': '{}' });
    const app = join(parent, 'app');
    spawnSync('git', ['init', '-q'], { cwd: app });
    spawnSync('git', ['remote', 'add', 'origin', 'git@github.com:owner/app.git'], { cwd: app });

    const { stdout, status } = runCli(['https://github.com/owner/app', '--json'], parent);
    const report = JSON.parse(stdout);

    expect(status).toBe(0);
    expect(report.download).toMatchObject({ repository: 'owner/app', status: 'existing' });
    // La persona sigue en la carpeta de arriba: el primer paso es entrar a la del proyecto
    expect(report.steps[0]).toEqual({ title: 'Go into the project folder', commands: ['cd app'] });
    // realpathSync: en macOS /var es un acceso directo a /private/var
    expect(realpathSync(report.path)).toBe(realpathSync(app));
  });

  it('does not touch a folder with the same name that is not the repository', () => {
    const parent = createTempProject({ 'app/notes.txt': 'mine' });
    const { stderr, status } = runCli(['https://github.com/owner/app'], parent);

    expect(status).toBe(1);
    expect(stderr).toContain('There is already a folder called app here');
    expect(readFileSync(join(parent, 'app', 'notes.txt'), 'utf8')).toBe('mine');
  });
});
