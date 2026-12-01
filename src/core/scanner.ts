// El scanner lee la carpeta del proyecto UNA sola vez y arma el ProjectContext (la "foto").
// Solo lee: nunca modifica archivos ni ejecuta nada del proyecto, que es dato no confiable.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import type { Lockfile, PackageJson, PackageJsonStatus, ProjectContext } from '../types/project-context.js';

// Zod revisa que package.json tenga la forma esperada: por ejemplo, que "scripts" sea un objeto
// de textos y no un numero. Los campos que no nos interesan (private, workspaces, etc.) se ignoran.
// El tipo z.ZodType<PackageJson> garantiza que el esquema coincide con nuestra interfaz.
const stringMap = z.record(z.string(), z.string());

const packageJsonSchema: z.ZodType<PackageJson> = z.object({
  name: z.string().optional(),
  version: z.string().optional(),
  scripts: stringMap.optional(),
  dependencies: stringMap.optional(),
  devDependencies: stringMap.optional(),
  engines: stringMap.optional(),
  packageManager: z.string().optional(),
});

// Orden fijo, para que el resultado sea siempre el mismo sin importar como lea el disco cada sistema
const LOCKFILES: Lockfile[] = [
  'package-lock.json',
  'npm-shrinkwrap.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb',
];

const DOCKER_FILES = ['Dockerfile', 'compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'];

const ENV_EXAMPLE_FILES = ['.env.example', '.env.template', '.env.sample'];

export function scanProject(projectPath: string): ProjectContext {
  const rootPath = resolve(projectPath);
  const has = (name: string) => existsSync(join(rootPath, name));

  const { packageJson, packageJsonStatus } = readPackageJson(join(rootPath, 'package.json'));

  return {
    rootPath,
    packageJson,
    packageJsonStatus,
    lockfiles: LOCKFILES.filter(has),
    // .git normalmente es una carpeta, pero en submodulos y worktrees es un archivo: ambos cuentan
    hasGit: has('.git'),
    hasDocker: DOCKER_FILES.some(has),
    hasEnvExample: ENV_EXAMPLE_FILES.some(has),
    hasNodeModules: isDirectory(join(rootPath, 'node_modules')),
  };
}

function readPackageJson(filePath: string): { packageJson: PackageJson | null; packageJsonStatus: PackageJsonStatus } {
  if (!existsSync(filePath)) {
    return { packageJson: null, packageJsonStatus: 'missing' };
  }

  try {
    // Algunos editores de Windows (y PowerShell 5.1) guardan los archivos con una marca invisible
    // al principio llamada BOM. JSON.parse falla con ella, asi que la quitamos antes.
    const text = readFileSync(filePath, 'utf8').replace(/^﻿/, '');
    const parsed = packageJsonSchema.safeParse(JSON.parse(text));

    if (!parsed.success) {
      return { packageJson: null, packageJsonStatus: 'invalid' };
    }
    return { packageJson: parsed.data, packageJsonStatus: 'ok' };
  } catch {
    // JSON mal escrito (una coma de mas, comillas que faltan) o archivo que no se pudo leer
    return { packageJson: null, packageJsonStatus: 'invalid' };
  }
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
