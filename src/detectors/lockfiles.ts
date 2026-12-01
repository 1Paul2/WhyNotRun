// Detector de lockfiles: el lockfile anota la version exacta de cada libreria instalada.
// Revisa que no haya lockfiles de gestores distintos mezclados (ej: package-lock.json y yarn.lock).

import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { Lockfile, ProjectContext } from '../types/project-context.js';
import { detectPackageManager, LOCKFILE_OWNER } from './package-manager.js';

export function createLockfilesDetector(platform: NodeJS.Platform = process.platform): Detector {
  return function lockfilesDetector(ctx: ProjectContext): Diagnostic[] {
    const owners = [...new Set(ctx.lockfiles.map((l) => LOCKFILE_OWNER[l]))];

    if (owners.length > 1) {
      return [mixedLockfiles(ctx, platform)];
    }
    if (ctx.lockfiles.includes('bun.lock') && ctx.lockfiles.includes('bun.lockb')) {
      return [twoBunLockfiles()];
    }
    return [];
  };
}

// El detector listo para usar, con el sistema operativo real
export const lockfilesDetector = createLockfilesDetector();

function mixedLockfiles(ctx: ProjectContext, platform: NodeJS.Platform): Diagnostic {
  const found = ctx.lockfiles.map((l) => `${l} (${LOCKFILE_OWNER[l]})`).join(', ');
  const base = {
    id: 'lockfiles.mixed',
    severity: 'warning' as const,
    title: 'Lockfiles from different package managers',
    evidence: `Found: ${found}`,
    explanation:
      'Each package manager only reads its own lockfile, so people on the team can end up with different versions of the libraries. That causes "works on my machine" problems.',
  };

  // Solo sugerimos que borrar si package.json dice claramente cual es el gestor correcto.
  // Si no, podriamos sugerir borrar el equivocado: mejor que lo decida el equipo.
  const pm = detectPackageManager(ctx);
  if (pm?.source !== 'package.json (packageManager)') {
    return {
      ...base,
      solution: 'Ask your team which package manager they use. Keep only its lockfile and delete the others.',
    };
  }

  const others = ctx.lockfiles.filter((l) => LOCKFILE_OWNER[l] !== pm.name);
  // `del` funciona tanto en PowerShell como en la terminal clasica de Windows (cmd)
  const remove = platform === 'win32' ? 'del' : 'rm';
  return {
    ...base,
    solution: `This project uses ${pm.name} (package.json says so in "packageManager"). Delete the other lockfiles and install again:`,
    commands: [...others.map((l: Lockfile) => `${remove} ${l}`), `${pm.name} install`],
  };
}

function twoBunLockfiles(): Diagnostic {
  return {
    id: 'lockfiles.bun-both',
    severity: 'info',
    title: 'Two bun lockfiles (bun.lock and bun.lockb)',
    explanation: 'bun.lockb is the old format. Newer versions of bun use bun.lock, which is plain text.',
    solution: 'Once your team uses bun.lock, bun.lockb can be deleted.',
  };
}
