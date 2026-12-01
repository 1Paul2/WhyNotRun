// Detector del gestor de paquetes: averigua si el proyecto usa npm, pnpm, yarn o bun,
// y revisa que ese programa este instalado (y en la version que pide el proyecto, si pide una).

import { homedir } from 'node:os';
import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { Lockfile, ProjectContext } from '../types/project-context.js';
import { runCommand, type CommandRunner } from '../utils/run.js';
import { cleanVersion, majorOf } from '../utils/semver.js';

export type PackageManagerName = 'npm' | 'pnpm' | 'yarn' | 'bun';

export interface PackageManagerInfo {
  name: PackageManagerName;
  expectedVersion: string | null; // version exacta que pide el campo packageManager, si la pide
  source: string; // de donde lo sacamos: 'package.json (packageManager)', un lockfile o 'default'
}

// Que gestor crea cada lockfile (lo usa tambien el detector de lockfiles)
export const LOCKFILE_OWNER: Record<Lockfile, PackageManagerName> = {
  'package-lock.json': 'npm',
  'npm-shrinkwrap.json': 'npm',
  'yarn.lock': 'yarn',
  'pnpm-lock.yaml': 'pnpm',
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
};

// Averigua el gestor del proyecto. Lo exporta porque el detector de dependencias tambien lo usa.
// Orden: 1) el campo packageManager de package.json (lo mas explicito)
//        2) el lockfile que haya
//        3) npm, que es el que viene con Node
// Devuelve null si la carpeta no parece un proyecto de Node (sin package.json ni lockfile).
export function detectPackageManager(ctx: ProjectContext): PackageManagerInfo | null {
  if (ctx.packageJsonStatus === 'missing' && ctx.lockfiles.length === 0) {
    return null;
  }

  // Formato: 'pnpm@9.1.0' o 'pnpm@9.1.0+sha512.abc...' (lo que va despues de + es una huella, no la version)
  const match = ctx.packageJson?.packageManager?.match(/^(npm|pnpm|yarn|bun)@([^+\s]+)/);
  if (match) {
    return {
      name: match[1] as PackageManagerName,
      expectedVersion: cleanVersion(match[2]!),
      source: 'package.json (packageManager)',
    };
  }

  const lockfile = ctx.lockfiles[0];
  if (lockfile) {
    return { name: LOCKFILE_OWNER[lockfile], expectedVersion: null, source: lockfile };
  }

  return { name: 'npm', expectedVersion: null, source: 'default' };
}

// Seguridad: preguntamos la version desde la carpeta personal y NO desde la del proyecto.
// Yarn (version 2 en adelante) puede estar configurado para ejecutar un archivo del propio proyecto
// (yarnPath en .yarnrc.yml) incluso con `yarn --version`, y el proyecto es dato no confiable.
// Ademas le pedimos a Corepack que no descargue nada: solo queremos saber que hay instalado.
const QUERY_OPTIONS = {
  cwd: homedir(),
  env: { COREPACK_ENABLE_NETWORK: '0', COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' },
};

export function createPackageManagerDetector(
  run: CommandRunner = runCommand,
  platform: NodeJS.Platform = process.platform,
  nodeVersion: string = process.version,
): Detector {
  return function packageManagerDetector(ctx: ProjectContext): Diagnostic[] {
    const pm = detectPackageManager(ctx);
    if (!pm) {
      return []; // no es un proyecto de Node: no hay nada que revisar
    }

    const result = run(pm.name, ['--version'], QUERY_OPTIONS);
    if (result.notFound) {
      return [notInstalled(pm, platform, nodeVersion)];
    }

    const installed = cleanVersion(result.stdout.split('\n')[0] ?? '');
    if (!result.ok || !installed) {
      return [cannotCheck(pm)];
    }

    // Solo avisamos si cambia el numero principal (ej: pnpm 8 contra 9): ahi cambian las reglas.
    // Una diferencia menor (9.1.0 contra 9.4.0) no suele traer problemas.
    if (pm.expectedVersion && majorOf(pm.expectedVersion) !== majorOf(installed)) {
      return [versionMismatch(pm, installed, nodeVersion)];
    }

    const from = pm.source === 'default' ? '' : ` (detected from ${pm.source})`;
    return [{ id: 'package-manager.version', severity: 'ok', title: `${pm.name} ${installed}${from}` }];
  };
}

// El detector listo para usar, con los comandos reales
export const packageManagerDetector = createPackageManagerDetector();

// Corepack es una herramienta de Node que instala pnpm y yarn en la version justa.
// Venia incluida con Node hasta la version 24; desde Node 25 hay que instalarla aparte.
function corepackCommands(nodeVersion: string): string[] {
  const nodeMajor = majorOf(nodeVersion) ?? 0;
  return nodeMajor >= 25 ? ['npm install -g corepack', 'corepack enable'] : ['corepack enable'];
}

function corepackHint(nodeVersion: string, platform: NodeJS.Platform): string {
  const nodeMajor = majorOf(nodeVersion) ?? 0;
  const intro =
    nodeMajor >= 25
      ? 'Install Corepack (it no longer comes with Node.js 25 and newer) and turn it on.'
      : 'Turn on Corepack, a tool that comes with Node.js and installs pnpm and yarn for you.';
  const windowsNote =
    platform === 'win32' ? '\nOn Windows, if it fails with EPERM, open the terminal as administrator and try again.' : '';
  return intro + windowsNote;
}

function notInstalled(pm: PackageManagerInfo, platform: NodeJS.Platform, nodeVersion: string): Diagnostic {
  const base = {
    id: 'package-manager.not-installed',
    severity: 'error' as const,
    title: `${pm.name} is not installed`,
    evidence: pm.source === 'default' ? undefined : `This project uses ${pm.name} (detected from ${pm.source})`,
  };

  if (pm.name === 'npm') {
    return {
      ...base,
      explanation: 'npm comes with Node.js, so your Node.js installation is probably broken or incomplete.',
      solution: 'Reinstall Node.js from https://nodejs.org (or with nvm), then open a new terminal.',
    };
  }

  if (pm.name === 'bun') {
    return {
      ...base,
      explanation: 'Without bun you cannot install the dependencies or start this project.',
      solution: 'Install it with npm, then open a new terminal:',
      commands: ['npm install -g bun'],
    };
  }

  return {
    ...base,
    explanation: `Without ${pm.name} you cannot install the dependencies or start this project.`,
    solution: corepackHint(nodeVersion, platform),
    commands: corepackCommands(nodeVersion),
  };
}

// Correccion - Poll: decia "major version" (jerga); ahora "main version" con un ejemplo de los numeros
function versionMismatch(pm: PackageManagerInfo, installed: string, nodeVersion: string): Diagnostic {
  const base = {
    id: 'package-manager.version-mismatch',
    severity: 'warning' as const,
    title: `Your ${pm.name} version doesn't match the project`,
    evidence: `You have ${installed}\n${pm.source} asks for ${pm.expectedVersion}`,
    explanation: `A different main version of ${pm.name} (for example ${majorOf(installed)} instead of ${majorOf(pm.expectedVersion!)}) can install packages differently or fail with odd errors.`,
  };

  if (pm.name === 'npm') {
    return {
      ...base,
      solution: `Install the npm version the project expects:`,
      commands: [`npm install -g npm@${majorOf(pm.expectedVersion!)}`],
    };
  }

  // Con Corepack activado, dentro del proyecto se usa automaticamente la version exacta de packageManager.
  // (Para bun no aplica: Corepack no lo maneja.)
  if (pm.name === 'bun') {
    return { ...base, solution: 'Install the bun version the project expects:', commands: [`npm install -g bun@${pm.expectedVersion}`] };
  }

  return {
    ...base,
    solution: `Turn on Corepack: inside this project it will use exactly the ${pm.name} version the project asks for.`,
    commands: corepackCommands(nodeVersion),
  };
}

function cannotCheck(pm: PackageManagerInfo): Diagnostic {
  return {
    id: 'package-manager.unknown',
    severity: 'info',
    title: `Couldn't check your ${pm.name} version`,
    explanation: `${pm.name} seems to be there, but it did not answer with a version. If it is set up through Corepack, it may not be downloaded yet.`,
    solution: 'Run this to see what it says:',
    commands: [`${pm.name} --version`],
  };
}
