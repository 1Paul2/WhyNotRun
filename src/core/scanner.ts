// El scanner lee la carpeta del proyecto UNA sola vez y arma el ProjectContext (la "foto").
// Solo lee: nunca modifica archivos ni ejecuta nada del proyecto, que es dato no confiable.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { readEnvNames, readPortValue } from './env-files.js';
import { findEnvUsages } from './env-usages.js';
import { detectFrameworks } from './frameworks.js';
import { npmInstallMatchesLock } from './npm-lock.js';
import type {
  EnvFileNames,
  InstallMarker,
  Lockfile,
  NodeVersionFile,
  NodeVersionFileName,
  PackageJson,
  PackageJsonStatus,
  ProjectContext,
} from '../types/project-context.js';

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

// Archivos con los valores reales. Vite y Next.js leen tambien .env.local y los de "development".
const ENV_FILES = ['.env', '.env.local', '.env.development', '.env.development.local'];

const NODE_VERSION_FILES: NodeVersionFileName[] = ['.nvmrc', '.node-version'];

// Largo maximo que guardamos de un .nvmrc: una version nunca es mas larga
const MAX_VERSION_TEXT = 50;

export function scanProject(projectPath: string): ProjectContext {
  const rootPath = resolve(projectPath);
  const has = (name: string) => existsSync(join(rootPath, name));

  const { packageJson, packageJsonStatus } = readPackageJson(join(rootPath, 'package.json'));
  const hasNodeModules = isDirectory(join(rootPath, 'node_modules'));

  return {
    rootPath,
    packageJson,
    packageJsonStatus,
    lockfiles: LOCKFILES.filter(has),
    nodeVersionFiles: readNodeVersionFiles(rootPath),
    frameworks: detectFrameworks(packageJson),
    // .git normalmente es una carpeta, pero en submodulos y worktrees es un archivo: ambos cuentan
    hasGit: has('.git'),
    gitignore: readLines(join(rootPath, '.gitignore')),
    hasDocker: DOCKER_FILES.some(has),
    dockerFiles: DOCKER_FILES.filter(has),
    hasEnvExample: ENV_EXAMPLE_FILES.some(has),
    envExample: readEnvFiles(rootPath, ENV_EXAMPLE_FILES)[0] ?? null,
    envFiles: readEnvFiles(rootPath, ENV_FILES),
    envUsages: findEnvUsages(rootPath),
    envPort: readEnvPort(rootPath),
    hasNodeModules,
    missingDependencies: hasNodeModules ? findMissingDependencies(rootPath, packageJson) : [],
    lockfileTimes: modifiedTimes(rootPath, LOCKFILES),
    installMarkerTimes: hasNodeModules ? modifiedTimes(join(rootPath, 'node_modules'), INSTALL_MARKERS) : {},
    npmInstallMatchesLock: hasNodeModules ? npmInstallMatchesLock(rootPath) : null,
  };
}

// El PORT de los .env. Se revisan del mas especifico al mas general, como hacen Vite y Next.js:
// si .env.local dice un puerto y .env otro, gana .env.local.
function readEnvPort(rootPath: string): number | null {
  for (const file of [...ENV_FILES].reverse()) {
    const port = readPortValue(join(rootPath, file));
    if (port !== null) return port;
  }
  return null;
}

// Los renglones de un archivo de texto, o null si no existe
function readLines(filePath: string): string[] | null {
  try {
    return readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  } catch {
    return null;
  }
}

// Lee los nombres (nunca los valores) de cada archivo que exista
function readEnvFiles(rootPath: string, files: string[]): EnvFileNames[] {
  const found: EnvFileNames[] = [];
  for (const file of files) {
    const names = readEnvNames(join(rootPath, file));
    if (names) {
      found.push({ file, names });
    }
  }
  return found;
}

const INSTALL_MARKERS: InstallMarker[] =['.package-lock.json', '.modules.yaml', '.yarn-integrity', '.yarn-state.yml'];

// Devuelve { archivo: fecha } solo para los archivos que existen en la carpeta
function modifiedTimes<T extends string>(folder: string, files: T[]): Partial<Record<T, number>> {
  const times: Partial<Record<T, number>> = {};
  for (const file of files) {
    try {
      times[file] = statSync(join(folder, file)).mtimeMs;
    } catch {
      // no existe: no lo anotamos
    }
  }
  return times;
}

// Nombres validos de paquetes de npm: 'react', 'lodash.merge' o con scope '@types/node'.
// Los nombres vienen del proyecto (no confiable): si uno no tiene esta forma no lo revisamos ni
// lo mostramos, asi nunca se usa algo como '../../' para mirar fuera de node_modules.
const PACKAGE_NAME = /^(@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/i;

function findMissingDependencies(rootPath: string, packageJson: PackageJson | null): string[] {
  const declared = Object.keys({ ...packageJson?.dependencies, ...packageJson?.devDependencies });

  // Una dependencia esta instalada si existe node_modules/<nombre>/package.json
  return declared
    .filter((name) => PACKAGE_NAME.test(name))
    .filter((name) => !existsSync(join(rootPath, 'node_modules', name, 'package.json')));
}

function readPackageJson(filePath: string): { packageJson: PackageJson | null; packageJsonStatus: PackageJsonStatus } {
  if (!existsSync(filePath)) {
    return { packageJson: null, packageJsonStatus: 'missing' };
  }

  try {
    // Algunos editores de Windows (y PowerShell 5.1) guardan los archivos con una marca invisible
    // al principio llamada BOM. JSON.parse falla con ella, asi que la quitamos antes.
    const text = readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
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

function readNodeVersionFiles(rootPath: string): NodeVersionFile[] {
  const found: NodeVersionFile[] = [];

  for (const file of NODE_VERSION_FILES) {
    let text: string;
    try {
      text = readFileSync(join(rootPath, file), 'utf8');
    } catch {
      continue; // no existe o no se pudo leer: lo salteamos
    }

    // La version es el primer renglon con contenido. Lo que va despues de # es un comentario.
    const value = text
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((line) => line.replace(/#.*/, '').trim())
      .find((line) => line !== '');

    if (value) {
      // El archivo viene del proyecto (no confiable) y despues se muestra en pantalla:
      // dejamos solo caracteres visibles comunes y cortamos el largo.
      const safeValue = value.replace(/[^\x20-\x7E]/g, '').slice(0, MAX_VERSION_TEXT);
      if (safeValue) {
        found.push({ file, value: safeValue });
      }
    }
  }
  return found;
}

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
