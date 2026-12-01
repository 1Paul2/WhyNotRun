#!/usr/bin/env node
// La linea de arriba (shebang) le indica al sistema que este archivo se ejecuta con Node.
// npm la usa para crear el comando `whynotrun` al instalar el paquete.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { Command } from 'commander';
import { runDiagnostics, type DiagnosticSummary } from '../core/diagnostics.js';
import { compareRuns, loadPreviousRun, saveRun } from '../core/history.js';
import { exitCodeFor, formatChanges, formatExplanation, printReport, toJsonReport } from '../core/report.js';
import { scanProject } from '../core/scanner.js';
import { allDetectors } from '../detectors/index.js';
import { explainError } from '../explain/patterns.js';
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
}

// doctor y verify: revisan una vez y, si hay problemas y una persona en la terminal, ofrecen volver
// a revisar con Enter. Cada nueva revision compara con la anterior, para mostrar que se arreglo.
async function checkUntilDone(options: CheckOptions, compare: boolean): Promise<void> {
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

  if (options.json) {
    const report = toJsonReport(ctx.rootPath, run, version);
    console.log(JSON.stringify(compare ? { ...report, previousCheck: previous?.savedAt ?? null, changes } : report, null, 2));
  } else {
    printReport(ctx.rootPath, run);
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

// isDefault: escribir solo `whynotrun` (sin comando) corre doctor en la carpeta actual.
// Asi una persona que recien empieza no necesita saber ningun comando.
program
  .command('doctor', { isDefault: true })
  .description('Check the project and your environment for problems (default command)')
  .option('-p, --path <dir>', 'folder of the project to check', process.cwd())
  .option('--json', 'print the result as JSON (for CI and other tools)')
  .option('--no-interactive', 'do not offer to check again with Enter (for scripts)')
  .action((options: CheckOptions) => checkUntilDone(options, false));

// verify: lo mismo que doctor, y ademas dice que se arreglo desde la ultima revision
program
  .command('verify')
  .description('Check again and show what was fixed since the last check')
  .option('-p, --path <dir>', 'folder of the project to check', process.cwd())
  .option('--json', 'print the result as JSON (for CI and other tools)')
  .option('--no-interactive', 'do not offer to check again with Enter (for scripts)')
  .action((options: CheckOptions) => checkUntilDone(options, true));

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
