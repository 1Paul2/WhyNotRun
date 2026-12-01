// Detector de Node.js: compara tu version de Node con la que pide el proyecto.
// El proyecto puede pedirla en tres lugares, y revisamos los tres:
// - .nvmrc y .node-version: la version que usa el equipo (una recomendacion)
// - "engines.node" en package.json: la version que el proyecto necesita (un requisito)

import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';
import { cleanVersion, satisfiesRange, suggestedInstallVersion } from '../utils/semver.js';

interface Requirement {
  source: string; // de donde salio, para mostrarlo: '.nvmrc' o 'package.json (engines.node)'
  range: string; // lo que pide, ej: '>=22.12'
  required: boolean; // true si es un requisito (engines), false si es una recomendacion (.nvmrc)
}

// Recibe la version y el sistema operativo como parametros para poder probarlo en los tests
// con cualquier version (ej: simular Node 18) y cualquier sistema, sin cambiar el Node real.
// En el uso normal se usan los valores reales: process.version y process.platform.
export function createNodeDetector(
  currentVersion: string = process.version,
  platform: NodeJS.Platform = process.platform,
): Detector {
  return function nodeDetector(ctx: ProjectContext): Diagnostic[] {
    const current = cleanVersion(currentVersion) ?? currentVersion;
    const requirements = collectRequirements(ctx);

    const failed = requirements.filter((r) => satisfiesRange(current, r.range) === false);
    const unknown = requirements.filter((r) => satisfiesRange(current, r.range) === null);

    const results: Diagnostic[] = [];
    if (failed.length === 0) {
      results.push({ id: 'node.version', severity: 'ok', title: `Node.js ${current}` });
    } else {
      results.push(versionMismatch(current, failed, platform));
    }
    for (const requirement of unknown) {
      results.push(cannotCheck(requirement));
    }
    return results;
  };
}

// El detector listo para usar, con tu Node real
export const nodeDetector = createNodeDetector();

function collectRequirements(ctx: ProjectContext): Requirement[] {
  const requirements: Requirement[] = ctx.nodeVersionFiles.map((f) => ({
    source: f.file,
    range: f.value,
    required: false,
  }));

  const engine = ctx.packageJson?.engines?.node;
  if (engine) {
    requirements.push({ source: 'package.json (engines.node)', range: engine, required: true });
  }
  return requirements;
}

function versionMismatch(current: string, failed: Requirement[], platform: NodeJS.Platform): Diagnostic {
  // Error si no se cumple un requisito (engines); aviso si solo es la version que recomienda el equipo
  const isRequired = failed.some((r) => r.required);
  const target = suggestedInstallVersion(failed[0]!.range);

  const evidence = [`You have ${current}`, ...failed.map((r) => `${r.source} asks for ${r.range}`)].join('\n');

  const explanation = isRequired
    ? 'The project says it needs a different Node.js version. With the wrong one, installing or running it can fail with confusing errors.'
    : "Your team uses a different Node.js version. Yours might work, but using the same one avoids \"works on my machine\" problems.";

  if (!target) {
    return {
      id: 'node.version-mismatch',
      severity: isRequired ? 'error' : 'warning',
      title: "Your Node.js version doesn't match the project",
      evidence,
      explanation,
      solution: `Install a Node.js version that matches: ${failed.map((r) => r.range).join(' and ')}`,
    };
  }

  return {
    id: 'node.version-mismatch',
    severity: isRequired ? 'error' : 'warning',
    title: "Your Node.js version doesn't match the project",
    evidence,
    explanation,
    solution: installHint(target, platform),
    commands: [`nvm install ${target}`, `nvm use ${target}`],
  };
}

// nvm es la herramienta para tener varias versiones de Node y cambiar entre ellas.
// En Windows se llama nvm-windows; los comandos `nvm install` y `nvm use` son iguales.
function installHint(target: string, platform: NodeJS.Platform): string {
  const howToGetNvm =
    platform === 'win32'
      ? "If you don't have nvm yet, install it with: winget install nvm-windows (then open a new terminal)."
      : "If you don't have nvm yet, install it from: https://github.com/nvm-sh/nvm";
  // Primero como conseguir nvm y al final la frase que presenta los comandos, que van justo debajo
  return `${howToGetNvm}\nThen install Node.js ${target} and switch to it:`;
}

function cannotCheck(requirement: Requirement): Diagnostic {
  return {
    id: 'node.version-unknown',
    severity: 'info',
    title: `Couldn't check the Node.js version in ${requirement.source}`,
    evidence: `${requirement.source} says "${requirement.range}"`,
    explanation: 'That is a name (like "lts/*"), not a version number, so whynotrun cannot compare it.',
    solution: 'Make sure your Node.js version is the one your team expects. You can see yours with:',
    commands: ['node --version'],
  };
}
