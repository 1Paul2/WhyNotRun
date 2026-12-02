// Que gestor de paquetes usa un proyecto (npm, pnpm, yarn o bun) y con que comando se arranca.
// Solo mira package.json y la lista de lockfiles: no ejecuta nada, asi que funciona igual en el CLI
// y en la pagina web. Revisar si ese gestor esta instalado es trabajo del detector, en detectors/.

import type { Lockfile, PackageJson, PackageJsonStatus } from '../types/project-context.js';

export type PackageManagerName = 'npm' | 'pnpm' | 'yarn' | 'bun';

export interface PackageManagerInfo {
  name: PackageManagerName;
  expectedVersion: string | null; // version exacta que pide el campo packageManager, si la pide
  source: string; // de donde lo sacamos: 'package.json (packageManager)', un lockfile o 'default'
}

// Lo minimo que hace falta saber del proyecto (el ProjectContext del CLI ya lo tiene)
export interface PackageManagerInput {
  packageJson: PackageJson | null;
  packageJsonStatus: PackageJsonStatus;
  lockfiles: Lockfile[];
}

// Que gestor crea cada lockfile
export const LOCKFILE_OWNER: Record<Lockfile, PackageManagerName> = {
  'package-lock.json': 'npm',
  'npm-shrinkwrap.json': 'npm',
  'yarn.lock': 'yarn',
  'pnpm-lock.yaml': 'pnpm',
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
};

// Orden: 1) el campo packageManager de package.json (lo mas explicito)
//        2) el lockfile que haya
//        3) npm, que es el que viene con Node
// Devuelve null si la carpeta no parece un proyecto de Node (sin package.json ni lockfile).
export function detectPackageManager(project: PackageManagerInput): PackageManagerInfo | null {
  if (project.packageJsonStatus === 'missing' && project.lockfiles.length === 0) {
    return null;
  }

  // Formato: 'pnpm@9.1.0' o 'pnpm@9.1.0+sha512.abc...' (lo que va despues de + es una huella, no la version)
  const match = project.packageJson?.packageManager?.match(/^(npm|pnpm|yarn|bun)@([^+\s]+)/);
  if (match) {
    return {
      name: match[1] as PackageManagerName,
      expectedVersion: exactVersion(match[2]!),
      source: 'package.json (packageManager)',
    };
  }

  const lockfile = project.lockfiles[0];
  if (lockfile) {
    return { name: LOCKFILE_OWNER[lockfile], expectedVersion: null, source: lockfile };
  }

  return { name: 'npm', expectedVersion: null, source: 'default' };
}

// Una version exacta como '9.1.0' o 'v9.1.0-beta.1' (sin la v). null si no es exacta, ej: '9' o 'latest'.
// El campo packageManager siempre pide una version exacta, asi que no hace falta entender rangos.
export function exactVersion(text: string): string | null {
  return /^[=v\s]*(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\s*$/.exec(text)?.[1] ?? null;
}

// El comando para correr el script dev o start con cada gestor
export function runScriptCommand(pm: PackageManagerName, script: 'dev' | 'start'): string {
  if (pm === 'npm') return script === 'start' ? 'npm start' : 'npm run dev';
  if (pm === 'bun') return `bun run ${script}`;
  return `${pm} ${script}`; // pnpm dev, yarn start...
}
