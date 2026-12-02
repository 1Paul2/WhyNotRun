// Detector de lockfiles: el lockfile anota la version exacta de cada libreria instalada.
// Revisa dos cosas:
// - que no haya lockfiles de gestores distintos mezclados (ej: package-lock.json y yarn.lock)
// - que la instalacion no haya quedado vieja (el lockfile cambio despues del ultimo install)

import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { InstallMarker, Lockfile, ProjectContext } from '../types/project-context.js';
import { detectPackageManager, LOCKFILE_OWNER, type PackageManagerName } from '../shared/package-manager.js';

// Que archivo deja cada gestor en node_modules al terminar de instalar.
// bun no deja ninguno que conozcamos, asi que para bun no opinamos.
const INSTALL_MARKERS: Record<PackageManagerName, InstallMarker[]> = {
  npm: ['.package-lock.json'],
  pnpm: ['.modules.yaml'],
  yarn: ['.yarn-state.yml', '.yarn-integrity'],
  bun: [],
};

// Margen de tiempo: al instalar, el gestor puede escribir el lockfile un instante despues que su
// marca. Sin este margen, avisariamos "desactualizado" justo despues de un install.
const TOLERANCE_MS = 60_000;

export function createLockfilesDetector(platform: NodeJS.Platform = process.platform): Detector {
  return function lockfilesDetector(ctx: ProjectContext): Diagnostic[] {
    const results: Diagnostic[] = [];
    const owners = [...new Set(ctx.lockfiles.map((l) => LOCKFILE_OWNER[l]))];

    if (owners.length > 1) {
      results.push(mixedLockfiles(ctx, platform));
    } else if (ctx.lockfiles.includes('bun.lock') && ctx.lockfiles.includes('bun.lockb')) {
      results.push(twoBunLockfiles());
    }

    const outdated = outdatedInstall(ctx);
    if (outdated) {
      results.push(outdated);
    }
    return results;
  };
}

// El detector listo para usar, con el sistema operativo real
export const lockfilesDetector = createLockfilesDetector();

// Correccion - Poll: la evidencia empezaba con "Found:" y el reporte ya pone esa etiqueta,
// asi que se veia "Found:    Found: package-lock.json...". Ahora es solo la lista.
// Correccion - Poll: la explicacion usaba la palabra "lockfile" sin decir que es; ahora lo explica.
function mixedLockfiles(ctx: ProjectContext, platform: NodeJS.Platform): Diagnostic {
  const found = ctx.lockfiles.map((l) => `${l} (${LOCKFILE_OWNER[l]})`).join(', ');
  const base = {
    id: 'lockfiles.mixed',
    severity: 'warning' as const,
    title: 'Lockfiles from different package managers',
    evidence: found,
    explanation:
      'A lockfile (like package-lock.json) records the exact version of every library. Each package manager only reads its own, so people on the team can end up with different versions. That causes "works on my machine" problems.',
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

// Correccion - Poll: con npm, cambiar de rama con Git cambiaba la fecha de package-lock.json y daba
// un aviso falso de "out of date". Ahora, con npm, se compara el contenido (lo pedido contra lo
// instalado) y la fecha queda solo para pnpm y yarn, o si no se puede leer el contenido.
function outdatedInstall(ctx: ProjectContext): Diagnostic | null {
  // Si no hay node_modules o ya faltan dependencias, el detector de dependencias ya lo explica
  // con el mismo arreglo: no repetimos el aviso.
  if (!ctx.hasNodeModules || ctx.missingDependencies.length > 0) {
    return null;
  }

  const pm = detectPackageManager(ctx);
  const lockfile = pm ? ctx.lockfiles.find((l) => LOCKFILE_OWNER[l] === pm.name) : undefined;
  if (!pm || !lockfile) {
    return null;
  }

  // npm: el contenido manda. Si coincide, no hay nada viejo aunque las fechas digan otra cosa.
  if (pm.name === 'npm' && ctx.npmInstallMatchesLock !== null) {
    return ctx.npmInstallMatchesLock
      ? null
      : outdated(pm.name, `node_modules does not match ${lockfile}`);
  }

  const lockfileTime = ctx.lockfileTimes[lockfile];
  const installTimes = INSTALL_MARKERS[pm.name]
    .map((marker) => ctx.installMarkerTimes[marker])
    .filter((time): time is number => time !== undefined);

  // Sin alguna de las dos fechas no podemos comparar: mejor no decir nada que dar un aviso falso
  if (lockfileTime === undefined || installTimes.length === 0) {
    return null;
  }
  if (lockfileTime - Math.max(...installTimes) <= TOLERANCE_MS) {
    return null;
  }

  return outdated(pm.name, `${lockfile} changed after the last ${pm.name} install`);
}

function outdated(pm: PackageManagerName, evidence: string): Diagnostic {
  return {
    id: 'lockfiles.outdated-install',
    severity: 'warning',
    title: 'Dependencies may be out of date',
    evidence,
    explanation:
      'This usually happens after "git pull" brings changes to the libraries. The app may fail because node_modules still has the old versions.',
    solution: `Install again with ${pm}:`,
    commands: [`${pm} install`],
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
