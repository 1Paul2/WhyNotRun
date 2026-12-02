// El reporte: convierte los resultados del motor en el texto que ve la persona en la terminal.
// Esta separado en dos partes:
// - formatReport: arma el texto y lo devuelve (facil de testear, no imprime nada)
// - printReport:  lo imprime con colores

import chalk, { Chalk, type ChalkInstance } from 'chalk';
import type { Diagnostic, Severity } from '../types/diagnostic.js';
import type { DiagnosticRun, DiagnosticSummary } from './diagnostics.js';
import type { RunChanges } from './history.js';
import type { SetupStep } from './setup-steps.js';

export interface ReportOptions {
  // true: con colores. Si no se indica, Chalk decide solo (sin colores si la salida va a un archivo,
  // o si la persona definio la variable de entorno NO_COLOR)
  color?: boolean;
  // Pasos numerados para correr el proyecto (con un link): se muestran antes del resumen
  steps?: SetupStep[];
}

const ICONS: Record<Severity, string> = { error: '✖', warning: '⚠', info: 'ℹ', ok: '✔' };

// Cada etiqueta ocupa el mismo ancho, para que los textos queden alineados en columna
const LABEL_WIDTH = 10; // 'Why:      '
const DETAIL_INDENT = '   '; // sangria debajo del titulo
const CONTINUATION = ' '.repeat(DETAIL_INDENT.length + LABEL_WIDTH); // para comandos y renglones extra

export function formatReport(rootPath: string, run: DiagnosticRun, options: ReportOptions = {}): string {
  const c = options.color === undefined ? chalk : new Chalk({ level: options.color ? 1 : 0 });
  const lines: string[] = [];

  lines.push(`🩺 ${c.bold('whynotrun')}: checking ${rootPath}`);
  lines.push('');

  for (const diagnostic of run.diagnostics) {
    lines.push(...formatDiagnostic(diagnostic, c));
  }
  if (run.diagnostics.length > 0) {
    lines.push('');
  }

  if (options.steps && options.steps.length > 0) {
    lines.push(...formatSteps(options.steps, c), '');
  }

  lines.push(formatSummary(run.summary, c));
  return lines.join('\n');
}

export function printReport(rootPath: string, run: DiagnosticRun, options: ReportOptions = {}): void {
  console.log(formatReport(rootPath, run, options));
}

// "To run this project:" con cada paso numerado y sus comandos debajo
function formatSteps(steps: SetupStep[], c: ChalkInstance): string[] {
  const lines = [c.bold('▶ To run this project:')];
  steps.forEach((step, index) => {
    const number = `${index + 1}.`;
    const indent = ' '.repeat(2 + number.length + 1);
    lines.push(`  ${number} ${step.title}`);
    for (const command of step.commands) lines.push(indent + c.cyan(command));
    if (step.note) lines.push(indent + c.dim(step.note));
  });
  return lines;
}

// Texto de `whynotrun explain`: las explicaciones de los errores reconocidos, con el mismo formato
// que el reporte de doctor. Si no reconocio ninguno, da ideas de que hacer.
export function formatExplanation(explanations: Diagnostic[], options: ReportOptions = {}): string {
  const c = options.color === undefined ? chalk : new Chalk({ level: options.color ? 1 : 0 });
  const lines = [`🔎 ${c.bold('whynotrun')}: explaining your error`, ''];

  if (explanations.length === 0) {
    lines.push(
      `${c.blue(ICONS.info)} I don't recognize this error yet.`,
      DETAIL_INDENT + c.dim('Fix:'.padEnd(LABEL_WIDTH)) + 'Search the first line of the error on the web, and check your project with:',
      CONTINUATION + c.cyan('whynotrun doctor'),
    );
    return lines.join('\n');
  }

  for (const explanation of explanations) {
    lines.push(...formatDiagnostic(explanation, c));
  }
  return lines.join('\n');
}

// Un problema suelto, con el mismo formato que en el reporte. Lo usa el CLI cuando no se llega a
// revisar nada (por ejemplo, si no se pudo descargar el repositorio de un link).
export function formatProblem(diagnostic: Diagnostic, options: ReportOptions = {}): string {
  const c = options.color === undefined ? chalk : new Chalk({ level: options.color ? 1 : 0 });
  return formatDiagnostic(diagnostic, c).join('\n');
}

// Salida para otros programas (ej: la integracion continua), con `whynotrun doctor --json`.
// Tiene los mismos datos que el reporte de texto, sin colores ni iconos.
export interface JsonReport {
  tool: 'whynotrun';
  version: string; // version de whynotrun que genero el reporte
  path: string; // carpeta revisada
  ok: boolean; // true si no hay errores (los avisos no cuentan)
  summary: DiagnosticSummary;
  diagnostics: Diagnostic[];
}

export function toJsonReport(rootPath: string, run: DiagnosticRun, version: string): JsonReport {
  return {
    tool: 'whynotrun',
    version,
    path: rootPath,
    ok: run.summary.error === 0,
    summary: run.summary,
    diagnostics: run.diagnostics,
  };
}

// Codigo de salida del programa: 1 si hay al menos un error, 0 si no.
// Asi otros programas (como la integracion continua) saben si algo fallo.
export function exitCodeFor(summary: DiagnosticSummary): number {
  return summary.error > 0 ? 1 : 0;
}

function formatDiagnostic(diagnostic: Diagnostic, c: ChalkInstance): string[] {
  const color = severityColor(diagnostic.severity, c);
  const isProblem = diagnostic.severity === 'error' || diagnostic.severity === 'warning';
  const title = isProblem ? c.bold(diagnostic.title) : diagnostic.title;

  const lines = [`${color(ICONS[diagnostic.severity])} ${title}`];

  // Orden de lectura: que se encontro, por que pasa, como se arregla
  addDetail(lines, 'Found:', diagnostic.evidence, c);
  addDetail(lines, 'Why:', diagnostic.explanation, c);
  addDetail(lines, 'Fix:', diagnostic.solution, c);

  for (const command of diagnostic.commands ?? []) {
    lines.push(CONTINUATION + c.cyan(command));
  }
  return lines;
}

function addDetail(lines: string[], label: string, text: string | undefined, c: ChalkInstance): void {
  if (!text) return;
  // Si el texto tiene varios renglones, los siguientes se alinean debajo del primero
  const [first, ...rest] = text.split('\n');
  lines.push(DETAIL_INDENT + c.dim(label.padEnd(LABEL_WIDTH)) + first);
  for (const line of rest) {
    lines.push(CONTINUATION + line);
  }
}

// Correccion - Poll: con un solo problema decia "Fix them"; ahora dice "Fix it"
function formatSummary(summary: DiagnosticSummary, c: ChalkInstance): string {
  const total = summary.error + summary.warning + summary.info + summary.ok;
  if (total === 0) {
    return c.dim('No checks ran.');
  }

  if (summary.error === 0 && summary.warning === 0) {
    return c.green(`All good: ${plural(summary.ok, 'check')} passed.`);
  }

  const parts: string[] = [];
  if (summary.error > 0) parts.push(c.red(plural(summary.error, 'error')));
  if (summary.warning > 0) parts.push(c.yellow(plural(summary.warning, 'warning')));

  // Recomienda verify, que ademas de revisar de nuevo muestra que se arreglo desde la vez anterior
  const pronoun = summary.error + summary.warning === 1 ? 'it' : 'them';
  return `${parts.join(', ')}. Fix ${pronoun} and run: ${c.cyan('whynotrun verify')}`;
}

// Seccion de `whynotrun verify`: que cambio desde la revision anterior
export function formatChanges(changes: RunChanges, previousDate: string, options: ReportOptions = {}): string {
  const c = options.color === undefined ? chalk : new Chalk({ level: options.color ? 1 : 0 });
  const lines = [c.bold(`Since the last check (${previousDate}):`)];

  for (const r of changes.fixed) lines.push(`  ${c.green(ICONS.ok)} Fixed: ${r.title}`);
  for (const r of changes.newProblems) lines.push(`  ${severityColor(r.severity, c)(ICONS[r.severity])} New: ${r.title}`);
  for (const r of changes.stillThere) lines.push(`  ${c.dim('•')} Still there: ${r.title}`);

  if (lines.length === 1) {
    lines.push(`  ${c.dim('Nothing changed.')}`);
  }
  return lines.join('\n');
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function severityColor(severity: Severity, c: ChalkInstance): ChalkInstance {
  switch (severity) {
    case 'error':
      return c.red;
    case 'warning':
      return c.yellow;
    case 'info':
      return c.blue;
    case 'ok':
      return c.green;
  }
}
