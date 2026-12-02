// Los pasos para correr un proyecto recien descargado, en orden y numerados.
//
// Se arman con los mismos resultados del reporte: primero entrar a la carpeta, despues arreglar
// cada problema (en el orden de los detectores: Node, gestor de paquetes, dependencias, .env,
// puertos, Docker) y al final arrancar la app. No se agrega nada que el reporte no diga.

import type { Diagnostic } from '../types/diagnostic.js';

export interface SetupStep {
  title: string; // que hay que hacer, ej: "Dependencies are not installed"
  note?: string; // una aclaracion corta cuando no hay comando, o donde abre la app
  commands: string[]; // comandos copiables (nunca se ejecutan solos)
}

// Problemas reales que igual no impiden correr el proyecto: no van en la lista
const NOT_NEEDED_TO_RUN = new Set(['git.not-a-repository', 'git.identity-missing', 'git.identity-unknown', 'env.not-ignored']);

export function buildSetupSteps(diagnostics: Diagnostic[], folder?: string): SetupStep[] {
  const steps: SetupStep[] = [];

  if (folder) {
    // Comillas solo si hacen falta: una ruta con espacios se partiria en dos sin ellas
    steps.push({ title: 'Go into the project folder', commands: [`cd ${/\s/.test(folder) ? `"${folder}"` : folder}`] });
  }

  for (const d of diagnostics) {
    const isProblem = d.severity === 'error' || d.severity === 'warning';
    if (!isProblem || NOT_NEEDED_TO_RUN.has(d.id)) continue;
    const commands = d.commands ?? [];
    if (commands.length === 0 && !d.solution) continue;
    steps.push({ title: d.title, commands, ...(commands.length === 0 ? { note: d.solution } : {}) });
  }

  const start = diagnostics.find((d) => d.id === 'scripts.start');
  const noStart = diagnostics.find((d) => d.id === 'scripts.no-start');
  if (start) {
    steps.push({ title: 'Start the app', commands: start.commands ?? [], ...(start.evidence ? { note: start.evidence } : {}) });
  } else if (noStart) {
    steps.push({ title: 'Start the app', note: noStart.solution ?? 'Check the README for how to start it.', commands: noStart.commands ?? [] });
  }
  return steps;
}
