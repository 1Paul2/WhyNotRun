// Detector de variables de entorno. Revisa dos cosas:
// - que los .env reales esten en .gitignore, para no subir contrasenas a GitHub
// - que tengan todas las variables del archivo de ejemplo (.env.example). Si falta alguna,
//   la app suele fallar con errores confusos (ej: "undefined" en la URL de la base de datos).
//
// Seguridad: solo se comparan NOMBRES. El scanner nunca lee los valores (ver core/env-files.ts).

import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';
import { isIgnored } from '../utils/gitignore.js';

const MAX_NAMES_SHOWN = 5;

// Variables que el sistema, Node, Vite o Next.js ya definen solos: no hace falta ponerlas en .env
const BUILT_IN = new Set([
  'NODE_ENV',
  'MODE',
  'DEV',
  'PROD',
  'SSR',
  'BASE_URL',
  'CI',
  'PATH',
  'HOME',
  'PWD',
  'USERPROFILE',
  'APPDATA',
  'TEMP',
  'TMP',
  'NEXT_RUNTIME',
  'VERCEL',
  'VERCEL_ENV',
  'VERCEL_URL',
]);

// systemEnvNames: nombres (solo nombres) de las variables que ya existen en la terminal de la persona.
// Si una variable esta definida ahi, el proyecto la va a encontrar aunque no este en ningun .env.
export function createEnvDetector(
  platform: NodeJS.Platform = process.platform,
  systemEnvNames: string[] = Object.keys(process.env),
): Detector {
  return function envDetector(ctx: ProjectContext): Diagnostic[] {
    const results: Diagnostic[] = [];

    // Primero lo mas grave: un .env con secretos que Git podria subir a GitHub
    const unprotected = notIgnored(ctx);
    if (unprotected) {
      results.push(unprotected);
    }

    const comparison = compareWithExample(ctx, platform);
    if (comparison) {
      results.push(comparison);
    }

    const undefinedInCode = usedButNotDefined(ctx, platform, systemEnvNames);
    if (undefinedInCode) {
      results.push(undefinedInCode);
    }
    return results;
  };
}

// Variables que el codigo usa pero que no estan en ningun .env, ni en el ejemplo, ni en la terminal
// Correccion - Poll: la explicacion ya no duda del valor por defecto (esas variables ya no llegan aca)
function usedButNotDefined(ctx: ProjectContext, platform: NodeJS.Platform, systemEnvNames: string[]): Diagnostic | null {
  // En Windows los nombres de variables no distinguen mayusculas (Path y PATH son la misma)
  const normalize = (name: string) => (platform === 'win32' ? name.toUpperCase() : name);

  const known = new Set(
    [
      ...ctx.envFiles.flatMap((f) => f.names),
      ...(ctx.envExample?.names ?? []),
      ...systemEnvNames,
      ...BUILT_IN,
    ].map(normalize),
  );
  const unknown = ctx.envUsages.filter((name) => !known.has(normalize(name)) && !name.startsWith('npm_'));
  if (unknown.length === 0) {
    return null;
  }

  const shown = unknown.slice(0, MAX_NAMES_SHOWN).join(', ');
  const rest = unknown.length - MAX_NAMES_SHOWN;
  return {
    id: 'env.used-not-defined',
    severity: 'info',
    title:
      unknown.length === 1
        ? `The code uses ${unknown[0]}, but it is not in any .env file`
        : `The code uses ${unknown.length} variables that are not in any .env file`,
    evidence: `Not defined: ${rest > 0 ? `${shown} and ${rest} more` : shown}`,
    explanation:
      'The code reads them with process.env or import.meta.env and has no default value for them, so they will be "undefined" and the app may fail.',
    solution: 'Check whether the app needs them. If it does, add them to .env (and to .env.example, so your team knows).',
  };
}

// El detector listo para usar, con el sistema operativo real
export const envDetector = createEnvDetector();

// .env reales que existen pero que el .gitignore no ignora (solo importa si la carpeta usa Git)
function notIgnored(ctx: ProjectContext): Diagnostic | null {
  if (!ctx.hasGit) {
    return null;
  }
  const exposed = ctx.envFiles.map((f) => f.file).filter((file) => !isIgnored(file, ctx.gitignore ?? []));
  if (exposed.length === 0) {
    return null;
  }

  return {
    id: 'env.not-ignored',
    severity: 'warning',
    title: exposed.length === 1 ? `${exposed[0]} is not in .gitignore` : `${exposed.join(', ')} are not in .gitignore`,
    explanation:
      'These files usually hold passwords and keys. If you commit them, anyone who can see the repository (on GitHub, for example) can read them.',
    solution: `Open .gitignore (create it in the project folder if it does not exist) and add ${exposed.length === 1 ? 'this line' : 'these lines'}:\n${exposed.join('\n')}`,
  };
}

// Compara los nombres del archivo de ejemplo con los de los .env reales
function compareWithExample(ctx: ProjectContext, platform: NodeJS.Platform): Diagnostic | null {
  const example = ctx.envExample;
  if (!example || example.names.length === 0) {
    return null; // sin archivo de ejemplo no sabemos que variables espera el proyecto
  }

  if (ctx.envFiles.length === 0) {
    return envFileMissing(example.file, platform);
  }

  const defined = new Set(ctx.envFiles.flatMap((f) => f.names));
  const missing = example.names.filter((name) => !defined.has(name));
  const where = ctx.envFiles.map((f) => f.file).join(' or ');

  if (missing.length > 0) {
    return variablesMissing(example.file, where, missing);
  }

  const count = `${example.names.length} ${example.names.length === 1 ? 'variable' : 'variables'}`;
  return { id: 'env.complete', severity: 'ok', title: `${where} has every variable from ${example.file} (${count})` };
}

function envFileMissing(exampleFile: string, platform: NodeJS.Platform): Diagnostic {
  // `copy` funciona en PowerShell y en la terminal clasica de Windows; `cp` en macOS y Linux
  const copy = platform === 'win32' ? 'copy' : 'cp';
  return {
    id: 'env.file-missing',
    severity: 'warning',
    title: '.env file is missing',
    explanation: `The project lists the settings it needs in ${exampleFile}, but there is no .env with your own values. Without it, the app may crash or connect to the wrong place.`,
    solution: `Copy the example, then open .env and fill in your values:`,
    commands: [`${copy} ${exampleFile} .env`],
  };
}

function variablesMissing(exampleFile: string, where: string, missing: string[]): Diagnostic {
  const shown = missing.slice(0, MAX_NAMES_SHOWN).join(', ');
  const rest = missing.length - MAX_NAMES_SHOWN;

  return {
    id: 'env.variables-missing',
    severity: 'warning',
    title: missing.length === 1 ? `.env is missing ${missing[0]}` : `.env is missing ${missing.length} variables`,
    evidence: `Missing: ${rest > 0 ? `${shown} and ${rest} more` : shown}`,
    explanation: `${exampleFile} says the project needs these variables, but they are not in ${where}.`,
    solution: `Add them to ${where.split(' or ')[0]}. Look at ${exampleFile} to see what each one should look like.`,
  };
}
