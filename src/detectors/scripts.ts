// Detector de scripts: le dice a la persona como arrancar el proyecto.
// Busca los scripts "dev" o "start" de package.json y arma el comando segun el gestor (npm, pnpm...).
// Si conoce el framework, agrega en que direccion se suele abrir (ej: http://localhost:5173).
//
// Seguridad: solo miramos los NOMBRES de los scripts, nunca lo que ejecutan, y no los corremos.

import { FRAMEWORKS } from '../core/frameworks.js';
import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';
import { detectPackageManager, type PackageManagerName } from './package-manager.js';

// Como se corre un script con cada gestor. npm y bun necesitan "run" (salvo `npm start`).
function runScriptCommand(pm: PackageManagerName, script: 'dev' | 'start'): string {
  if (pm === 'npm') return script === 'start' ? 'npm start' : 'npm run dev';
  if (pm === 'bun') return `bun run ${script}`;
  return `${pm} ${script}`; // pnpm dev, yarn start...
}

// Nombres de scripts que mostramos: solo letras, numeros y : . _ - (ej: 'build', 'test:watch').
// Vienen del proyecto, asi que cualquier otra cosa no se muestra.
const SAFE_SCRIPT_NAME = /^[\w:.-]{1,40}$/;
const MAX_SCRIPTS_SHOWN = 8;

// Correccion - Poll: el framework y su direccion se mostraban como "Why:" (una causa);
// son un dato encontrado en el proyecto, asi que ahora van como "Found:".
export const scriptsDetector: Detector = function scriptsDetector(ctx: ProjectContext): Diagnostic[] {
  if (ctx.packageJsonStatus !== 'ok') {
    return []; // sin package.json valido no hay scripts (el detector de dependencias explica si esta roto)
  }

  const scripts = ctx.packageJson?.scripts ?? {};
  const pm = detectPackageManager(ctx)?.name ?? 'npm';
  const where = whereItOpens(ctx);

  // "dev" es para desarrollar (se recarga solo al guardar), por eso lo preferimos sobre "start"
  const script = 'dev' in scripts ? 'dev' : 'start' in scripts ? 'start' : null;

  if (script) {
    return [
      {
        id: 'scripts.start',
        severity: 'info',
        title: 'How to start the app',
        evidence: where,
        solution: 'Run:',
        commands: [runScriptCommand(pm, script)],
      },
    ];
  }

  return [noStartScript(ctx, Object.keys(scripts), where)];
};

// Frase con el framework y la direccion donde suele abrir, si la conocemos
function whereItOpens(ctx: ProjectContext): string | undefined {
  const withPort = ctx.frameworks.find((id) => FRAMEWORKS[id].defaultPort !== null);
  if (withPort) {
    const { name, defaultPort } = FRAMEWORKS[withPort];
    return `This is a ${name} project. It usually opens at http://localhost:${defaultPort}`;
  }
  if (ctx.frameworks.includes('express')) {
    return 'This is an Express server. The port it uses is set in its code (often 3000).';
  }
  return undefined;
}

function noStartScript(ctx: ProjectContext, scriptNames: string[], where: string | undefined): Diagnostic {
  const safeNames = scriptNames.filter((name) => SAFE_SCRIPT_NAME.test(name));
  const shown = safeNames.slice(0, MAX_SCRIPTS_SHOWN).join(', ');

  const base = {
    id: 'scripts.no-start',
    severity: 'info' as const,
    title: 'No start script found',
    evidence: safeNames.length > 0 ? `Scripts in package.json: ${shown}` : 'package.json has no scripts',
    explanation:
      'package.json has no "dev" or "start" script, so there is no standard command to start this project.' +
      (where ? `\n${where}` : ''),
  };

  // Comandos del propio framework. `npx` usa la herramienta instalada en node_modules del proyecto.
  if (ctx.frameworks.includes('nextjs')) {
    return { ...base, solution: 'Next.js projects can usually be started with:', commands: ['npx next dev'] };
  }
  if (ctx.frameworks.includes('vite-react') || ctx.frameworks.includes('vite')) {
    return { ...base, solution: 'Vite projects can usually be started with:', commands: ['npx vite'] };
  }
  if (ctx.frameworks.includes('express')) {
    return {
      ...base,
      solution: 'Look for its main file (often index.js, server.js or app.js) and run it with node, for example: node index.js',
    };
  }
  return { ...base, solution: 'Check the README for how to start it.' };
}
