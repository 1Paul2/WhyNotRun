// El scanner lee la carpeta del proyecto UNA sola vez y arma el ProjectContext (la "foto").
// Solo lee: nunca modifica archivos ni ejecuta nada del proyecto, que es dato no confiable.

import { existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  DOCKER_FILES,
  ENV_EXAMPLE_FILES,
  ENV_FILES,
  LOCKFILES,
  NODE_VERSION_FILES,
  parseNodeVersion,
  parsePackageJson,
  readEnvFileNames,
  withoutBom,
} from '../shared/project-files.js';
import { detectFrameworks } from '../shared/frameworks.js';
import type { InstallMarker, NodeVersionFile, PackageJson, ProjectContext } from '../types/project-context.js';
import { readPortValue, readText } from './env-files.js';
import { findEnvUsages } from './env-usages.js';
import { npmInstallMatchesLock } from './npm-lock.js';

// Las listas de archivos importantes (lockfiles, Docker, .env) y la forma de entender cada uno
// estan en shared/project-files.ts, porque la pagina web usa las mismas reglas.

export function scanProject(projectPath: string): ProjectContext {
  const rootPath = resolve(projectPath);
  const has = (name: string) => existsSync(join(rootPath, name));

  // Si package.json existe pero no se puede leer, cuenta como roto ('invalid'), no como ausente
  const packageJsonPath = join(rootPath, 'package.json');
  const { packageJson, packageJsonStatus } = parsePackageJson(existsSync(packageJsonPath) ? (readText(packageJsonPath) ?? '') : null);
  const readFromRoot = (file: string) => readText(join(rootPath, file));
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
    envExample: readEnvFileNames(ENV_EXAMPLE_FILES, readFromRoot)[0] ?? null,
    envFiles: readEnvFileNames(ENV_FILES, readFromRoot),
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

// Los renglones de un archivo de texto (sin la marca BOM del principio), o null si no existe
function readLines(filePath: string): string[] | null {
  const text = readText(filePath);
  return text === null ? null : withoutBom(text).split(/\r?\n/);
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

// .nvmrc y .node-version que existan y no esten vacios
function readNodeVersionFiles(rootPath: string): NodeVersionFile[] {
  const found: NodeVersionFile[] = [];
  for (const file of NODE_VERSION_FILES) {
    const text = readText(join(rootPath, file));
    const value = text === null ? null : parseNodeVersion(text);
    if (value) {
      found.push({ file, value });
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
