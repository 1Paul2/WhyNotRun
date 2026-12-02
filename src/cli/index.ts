#!/usr/bin/env node
// La linea de arriba (shebang) le indica al sistema que este archivo se ejecuta con Node.
// npm la usa para crear el comando `whynotrun` al instalar el paquete.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { Command } from 'commander';
import { cloneRepo, describeCloneError } from '../core/clone.js';
import { runDiagnostics, type DiagnosticSummary } from '../core/diagnostics.js';
import { compareRuns, loadPreviousRun, saveRun } from '../core/history.js';
import { exitCodeFor, formatChanges, formatExplanation, formatProblem, printReport, toJsonReport } from '../core/report.js';
import { scanProject } from '../core/scanner.js';
import { buildSetupSteps } from '../core/setup-steps.js';
import { allDetectors } from '../detectors/index.js';
import { explainError } from '../explain/patterns.js';
import type { Diagnostic } from '../types/diagnostic.js';
import { looksLikeRepoLink, parseRepoLink, REPO_LINK_ERRORS } from '../utils/repo-link.js';
import { shouldOfferRecheck, waitForEnter } from './interactive.js';

// Leemos la version desde package.json para no tener que escribirla en dos lugares.
// Este archivo esta en src/cli/ (o dist/cli/ ya compilado): package.json queda dos carpetas arriba.
const packageJsonUrl = new URL('../../package.json', import.meta.url);
const { version } = JSON.parse(readFileSync(packageJsonUrl, 'utf8')) as { version: string };

const program = new Command();

program
  .name('whynotrun')
  .description("Find out why your project won't run, and how to fix it.")
  .version(version);

interface CheckOptions {
  path: string;
  json?: boolean;
  interactive: boolean; // false con --no-interactive
  download?: DownloadInfo; // si el proyecto vino de un link
}

// Lo que se descargo, para contarlo en el reporte JSON
interface DownloadInfo {
  repository: string; // ej: "facebook/react"
  folder: string;
  status: 'cloned' | 'existing';
}

// doctor y verify: revisan una vez y, si hay problemas y una persona en la terminal, ofrecen volver
// a revisar con Enter. Cada nueva revision compara con la anterior, para mostrar que se arreglo.
// target es lo que se escribio despues del comando: un link, una carpeta o nada (la carpeta actual).
async function checkUntilDone(target: string | undefined, baseOptions: CheckOptions, compare: boolean): Promise<void> {
  const options = resolveTarget(target, baseOptions);
  if (!options) return;

  let compareThisTime = compare;
  for (;;) {
    const summary = await checkProject(options, compareThisTime);
    const conditions = {
      json: Boolean(options.json),
      interactive: options.interactive,
      isTTY: Boolean(process.stdin.isTTY && process.stdout.isTTY),
      ci: Boolean(process.env.CI),
    };
    if (!summary || !shouldOfferRecheck(summary, conditions)) return;

    console.log('');
    if (!(await waitForEnter())) return;
    console.log('');
    compareThisTime = true;
  }
}

// Convierte lo que escribio la persona en la carpeta a revisar.
// Con un link, primero descarga el repositorio dentro de la carpeta de --path (por defecto, la actual).
// Devuelve null si no se puede seguir (link invalido o descarga fallida), ya explicado en pantalla.
function resolveTarget(target: string | undefined, options: CheckOptions): CheckOptions | null {
  if (!target) return options;
  if (!looksLikeRepoLink(target)) return { ...options, path: target };

  const parsed = parseRepoLink(target);
  if (!parsed.ok) {
    showStartProblem(
      { id: 'link.invalid', severity: 'error', title: 'This link cannot be used', solution: REPO_LINK_ERRORS[parsed.error] },
      options,
    );
    return null;
  }

  const { link } = parsed;
  const parentDir = resolve(options.path);
  // Si la carpeta ya existe no se descarga nada (cloneRepo revisa si es el mismo repositorio)
  if (!options.json && !existsSync(join(parentDir, link.folderName))) {
    console.log(`📥 Downloading ${link.name} into ${join(parentDir, link.folderName)} ...`);
  }
  const result = cloneRepo(link, parentDir);
  if (result.status === 'error') {
    showStartProblem(describeCloneError(result.error, link, result.path), options);
    return null;
  }
  if (!options.json) {
    console.log(result.status === 'existing' ? '✔ It was already downloaded there, so whynotrun checks that copy.\n' : '✔ Downloaded.\n');
  }
  return {
    ...options,
    path: result.path,
    download: { repository: link.name, folder: result.path, status: result.status },
  };
}

// Un problema que impide empezar a revisar: se muestra como en el reporte (o como JSON) y termina con 1
function showStartProblem(problem: Diagnostic, options: CheckOptions): void {
  if (options.json) {
    console.log(JSON.stringify({ tool: 'whynotrun', version, ok: false, error: problem.id, diagnostics: [problem] }, null, 2));
  } else {
    console.error(formatProblem(problem));
  }
  process.exitCode = 1;
}

// El recorrido completo que comparten doctor y verify:
// leer la carpeta → correr los chequeos → mostrar el reporte → guardar el resultado en el historial.
// Con compare = true (verify), ademas muestra que cambio desde la revision anterior.
// Devuelve el conteo de resultados, o null si la carpeta no existe.
async function checkProject(options: CheckOptions, compare: boolean): Promise<DiagnosticSummary | null> {
  // resolve() convierte rutas relativas (./app) en absolutas (C:\...\app)
  const projectPath = resolve(options.path);

  if (!existsSync(projectPath) || !statSync(projectPath).isDirectory()) {
    if (options.json) {
      // Con --json, tambien el error sale como JSON, para que el otro programa lo pueda leer
      console.log(JSON.stringify({ tool: 'whynotrun', version, path: projectPath, ok: false, error: 'Folder not found' }, null, 2));
    } else {
      console.error(`✖ Folder not found: ${projectPath}`);
    }
    process.exitCode = 1;
    return null;
  }

  const ctx = scanProject(projectPath);
  const run = await runDiagnostics(ctx, allDetectors);
  const previous = compare ? loadPreviousRun(ctx.rootPath) : null;
  const changes = previous ? compareRuns(previous, run.diagnostics) : null;

  // Con un link, la persona sigue parada en la carpeta de arriba: los pasos empiezan con el cd
  const steps = options.download ? buildSetupSteps(run.diagnostics, folderToShow(ctx.rootPath)) : undefined;

  if (options.json) {
    const report = {
      ...toJsonReport(ctx.rootPath, run, version),
      ...(options.download ? { download: options.download, steps } : {}),
    };
    console.log(JSON.stringify(compare ? { ...report, previousCheck: previous?.savedAt ?? null, changes } : report, null, 2));
  } else {
    printReport(ctx.rootPath, run, { steps });
    if (compare) {
      console.log('');
      console.log(
        previous && changes
          ? formatChanges(changes, new Date(previous.savedAt).toLocaleString())
          : 'This is the first check of this project, so there is nothing to compare yet.',
      );
    }
  }

  saveRun(ctx.rootPath, run.diagnostics);

  // 1 si hubo errores, para que la integracion continua (u otro programa) sepa que algo fallo
  process.exitCode = exitCodeFor(run.summary);
  return run.summary;
}

// La carpeta del proyecto como conviene escribirla en el cd: relativa a donde esta la persona
// (ej: "express"), o completa si queda en otro lado (otro disco, o mas arriba)
function folderToShow(projectPath: string): string {
  const fromHere = relative(process.cwd(), projectPath);
  return fromHere === '' || fromHere.startsWith('..') || isAbsolute(fromHere) ? projectPath : fromHere;
}

// isDefault: escribir solo `whynotrun` (sin comando) corre doctor en la carpeta actual.
// Asi una persona que recien empieza no necesita saber ningun comando.
// Con un link (whynotrun https://github.com/owner/project), primero descarga el repositorio.
program
  .command('doctor', { isDefault: true })
  .description('Check the project and your environment for problems (default command)')
  .argument('[link-or-folder]', 'a repository link to download and check, or a folder (default: the current folder)')
  .option('-p, --path <dir>', 'folder of the project to check (with a link: where to download it)', process.cwd())
  .option('--json', 'print the result as JSON (for CI and other tools)')
  .option('--no-interactive', 'do not offer to check again with Enter (for scripts)')
  .addHelpText(
    'after',
    '\nExamples:\n  whynotrun\n  whynotrun https://github.com/owner/project\n  whynotrun ./my-app',
  )
  .action((target: string | undefined, options: CheckOptions) => checkUntilDone(target, options, false));

// verify: lo mismo que doctor, y ademas dice que se arreglo desde la ultima revision
program
  .command('verify')
  .description('Check again and show what was fixed since the last check')
  .argument('[link-or-folder]', 'the same link or folder you checked before (default: the current folder)')
  .option('-p, --path <dir>', 'folder of the project to check', process.cwd())
  .option('--json', 'print the result as JSON (for CI and other tools)')
  .option('--no-interactive', 'do not offer to check again with Enter (for scripts)')
  .action((target: string | undefined, options: CheckOptions) => checkUntilDone(target, options, true));

// explain: la persona pega un error y le decimos que significa.
// El texto puede venir como argumento (whynotrun explain "EADDRINUSE :::3000") o por una tuberia
// (npm run dev 2>&1 | whynotrun explain). Explicar no es fallar: siempre termina con codigo 0.
program
  .command('explain')
  .description('Explain an error message from the terminal in simple words')
  .argument('[error...]', 'the error text (or send it through a pipe)')
  .option('--json', 'print the result as JSON (for other tools)')
  .addHelpText('after', '\nExamples:\n  whynotrun explain "Error: listen EADDRINUSE :::3000"\n  npm run dev 2>&1 | whynotrun explain')
  .action(async (words: string[], options: { json?: boolean }) => {
    let text = words.join(' ');

    // Sin texto escrito: si la entrada viene de una tuberia, la leemos entera
    if (text.trim() === '' && !process.stdin.isTTY) {
      text = await readStdin();
    }
    if (text.trim() === '') {
      console.error('Paste the error between quotes, for example:\n  whynotrun explain "Error: listen EADDRINUSE :::3000"');
      process.exitCode = 1;
      return;
    }

    const explanations = explainError(text);
    if (options.json) {
      console.log(JSON.stringify({ tool: 'whynotrun', version, recognized: explanations.length > 0, explanations }, null, 2));
    } else {
      console.log(formatExplanation(explanations));
    }
  });

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

// parseAsync (y no parse) porque las acciones son asincronas: espera a que terminen
await program.parseAsync();
