// Detector de dependencias: revisa que las librerias del proyecto esten instaladas en node_modules.
// Es el problema mas comun al clonar un proyecto: olvidarse de correr `npm install`.
// Tambien avisa si package.json esta roto, porque en ese caso no se puede instalar nada.

import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';
import { detectPackageManager, type PackageManagerInfo } from '../shared/package-manager.js';

// Cuantos nombres mostramos como maximo, para que el reporte no se llene con una lista enorme
const MAX_NAMES_SHOWN = 5;

export const dependenciesDetector: Detector = function dependenciesDetector(ctx: ProjectContext): Diagnostic[] {
  if (ctx.packageJsonStatus === 'missing') {
    return []; // sin package.json no hay dependencias que revisar
  }
  if (ctx.packageJsonStatus === 'invalid') {
    return [brokenPackageJson()];
  }

  const declared = Object.keys({ ...ctx.packageJson?.dependencies, ...ctx.packageJson?.devDependencies });
  if (declared.length === 0) {
    return []; // el proyecto no usa librerias externas
  }

  // Con package.json siempre hay un gestor (al menos npm), pero TypeScript no lo sabe
  const pm = detectPackageManager(ctx) ?? { name: 'npm', expectedVersion: null, source: 'default' };

  if (!ctx.hasNodeModules) {
    return [notInstalled(pm)];
  }
  if (ctx.missingDependencies.length > 0) {
    return [someMissing(pm, ctx.missingDependencies)];
  }

  const count = `${declared.length} ${declared.length === 1 ? 'package' : 'packages'}`;
  return [{ id: 'dependencies.installed', severity: 'ok', title: `Dependencies are installed (${count})` }];
};

function installIntro(pm: PackageManagerInfo): string {
  return pm.source === 'default'
    ? `Install them with ${pm.name}:`
    : `Install them with ${pm.name} (detected from ${pm.source}):`;
}

function notInstalled(pm: PackageManagerInfo): Diagnostic {
  return {
    id: 'dependencies.not-installed',
    severity: 'error',
    title: 'Dependencies are not installed',
    explanation: "node_modules doesn't exist, so the app can't find its libraries.",
    solution: installIntro(pm),
    commands: [`${pm.name} install`],
  };
}

function someMissing(pm: PackageManagerInfo, missing: string[]): Diagnostic {
  const shown = missing.slice(0, MAX_NAMES_SHOWN).join(', ');
  const rest = missing.length - MAX_NAMES_SHOWN;
  const names = rest > 0 ? `${shown} and ${rest} more` : shown;

  return {
    id: 'dependencies.missing',
    severity: 'error',
    title: missing.length === 1 ? '1 dependency is missing' : `${missing.length} dependencies are missing`,
    evidence: `Not installed: ${names}`,
    explanation:
      'node_modules exists, but some libraries listed in package.json are not there. This usually happens after pulling changes that added new dependencies.',
    solution: installIntro(pm),
    commands: [`${pm.name} install`],
  };
}

function brokenPackageJson(): Diagnostic {
  return {
    id: 'dependencies.package-json-invalid',
    severity: 'error',
    title: 'package.json has a mistake',
    explanation:
      'package.json is not valid JSON, or one of its fields has the wrong format, so nothing can be installed or started.',
    solution:
      'Open package.json in your editor and look for the error (VS Code underlines it in red). Common causes: a missing or extra comma, or a missing quote.',
  };
}
