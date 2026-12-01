// Tests del scanner: que arme bien la "foto" del proyecto en cada situacion.

import { isAbsolute, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { createTempProject } from './helpers/temp-project.js';

const validPackageJson = JSON.stringify({
  name: 'my-app',
  version: '1.0.0',
  private: true, // campo que no nos interesa: se debe ignorar
  scripts: { dev: 'vite' },
  dependencies: { react: '^19.0.0' },
  engines: { node: '>=22' },
  packageManager: 'npm@11.0.0',
});

describe('scanProject', () => {
  it('describes an empty folder', () => {
    const root = createTempProject();
    const ctx = scanProject(root);

    expect(ctx.rootPath).toBe(root);
    expect(ctx.packageJson).toBeNull();
    expect(ctx.packageJsonStatus).toBe('missing');
    expect(ctx.lockfiles).toEqual([]);
    expect(ctx.nodeVersionFiles).toEqual([]);
    expect(ctx.hasGit).toBe(false);
    expect(ctx.hasDocker).toBe(false);
    expect(ctx.hasEnvExample).toBe(false);
    expect(ctx.hasNodeModules).toBe(false);
    expect(ctx.missingDependencies).toEqual([]);
  });

  it('finds everything in a complete project', () => {
    const root = createTempProject({
      'package.json': validPackageJson,
      'package-lock.json': '{}',
      'yarn.lock': '',
      '.git/HEAD': 'ref: refs/heads/main',
      'Dockerfile': 'FROM node:22',
      '.env.example': 'DATABASE_URL=',
      'node_modules/': '',
    });
    const ctx = scanProject(root);

    expect(ctx.packageJsonStatus).toBe('ok');
    expect(ctx.packageJson).toEqual({
      name: 'my-app',
      version: '1.0.0',
      scripts: { dev: 'vite' },
      dependencies: { react: '^19.0.0' },
      engines: { node: '>=22' },
      packageManager: 'npm@11.0.0',
    });
    expect(ctx.lockfiles).toEqual(['package-lock.json', 'yarn.lock']);
    expect(ctx.hasGit).toBe(true);
    expect(ctx.hasDocker).toBe(true);
    expect(ctx.hasEnvExample).toBe(true);
    expect(ctx.hasNodeModules).toBe(true);
  });

  it('recognizes compose files and .env.template', () => {
    const root = createTempProject({ 'compose.yaml': 'services: {}', '.env.template': 'PORT=' });
    const ctx = scanProject(root);

    expect(ctx.hasDocker).toBe(true);
    expect(ctx.hasEnvExample).toBe(true);
  });

  it('marks package.json as invalid when the JSON is broken', () => {
    const root = createTempProject({ 'package.json': '{ "name": "my-app", }' });
    const ctx = scanProject(root);

    expect(ctx.packageJsonStatus).toBe('invalid');
    expect(ctx.packageJson).toBeNull();
  });

  it('marks package.json as invalid when a field has the wrong type', () => {
    const root = createTempProject({ 'package.json': JSON.stringify({ scripts: 'vite' }) });
    const ctx = scanProject(root);

    expect(ctx.packageJsonStatus).toBe('invalid');
  });

  it('reads a package.json saved with a BOM (common on Windows)', () => {
    const root = createTempProject({ 'package.json': '\uFEFF' + validPackageJson });
    const ctx = scanProject(root);

    expect(ctx.packageJsonStatus).toBe('ok');
    expect(ctx.packageJson?.name).toBe('my-app');
  });

  it('does not count a node_modules file as installed dependencies', () => {
    const root = createTempProject({ node_modules: 'not a folder' });

    expect(scanProject(root).hasNodeModules).toBe(false);
  });

  it('reads the Node.js version from .nvmrc and .node-version', () => {
    const root = createTempProject({
      '.nvmrc': '# version del equipo\r\n\r\nv22.12.0  # LTS\r\n',
      '.node-version': '22\n',
    });

    expect(scanProject(root).nodeVersionFiles).toEqual([
      { file: '.nvmrc', value: 'v22.12.0' },
      { file: '.node-version', value: '22' },
    ]);
  });

  it('ignores empty version files and strips characters that are not plain text', () => {
    const root = createTempProject({
      '.nvmrc': '\n# solo un comentario\n',
      '.node-version': '\u001b[31m22\u0007', // codigos de terminal que podrian alterar la pantalla
    });

    expect(scanProject(root).nodeVersionFiles).toEqual([{ file: '.node-version', value: '[31m22' }]);
  });

  it('lists the dependencies that are missing from node_modules', () => {
    const root = createTempProject({
      'package.json': JSON.stringify({
        dependencies: { react: '^19.0.0', '@scope/ui': '1.0.0', express: '^5.0.0' },
        devDependencies: { vitest: '^5.0.0' },
      }),
      'node_modules/react/package.json': '{}',
      'node_modules/@scope/ui/package.json': '{}',
      'node_modules/express/': '', // carpeta sin package.json: instalacion incompleta
    });

    expect(scanProject(root).missingDependencies).toEqual(['express', 'vitest']);
  });

  it('does not look for missing dependencies when node_modules does not exist', () => {
    const root = createTempProject({ 'package.json': JSON.stringify({ dependencies: { react: '^19.0.0' } }) });

    expect(scanProject(root).missingDependencies).toEqual([]);
  });

  it('skips dependency names that are not valid package names', () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ dependencies: { '../../outside': '1.0.0', 'ok-name': '1.0.0' } }),
      'node_modules/': '',
    });

    expect(scanProject(root).missingDependencies).toEqual(['ok-name']);
  });

  it('turns a relative path into an absolute one', () => {
    const root = createTempProject({ 'package.json': validPackageJson });
    const ctx = scanProject(relative(process.cwd(), root));

    expect(isAbsolute(ctx.rootPath)).toBe(true);
    expect(ctx.rootPath).toBe(root);
    expect(ctx.packageJsonStatus).toBe('ok');
  });
});
