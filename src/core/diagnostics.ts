// El motor: corre cada detector sobre la "foto" del proyecto, junta todos los resultados
// y cuenta cuantos hay de cada gravedad. No imprime nada: de eso se encarga el reporte.

import type { Detector, Diagnostic, Severity } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';

export type DiagnosticSummary = Record<Severity, number>; // ej: { error: 1, warning: 2, info: 0, ok: 5 }

export interface DiagnosticRun {
  diagnostics: Diagnostic[]; // todos los resultados, en el orden de los detectores
  summary: DiagnosticSummary;
}

const ISSUES_URL = 'https://github.com/1Paul2/WhyNotRun-/issues';

export async function runDiagnostics(ctx: ProjectContext, detectors: Detector[]): Promise<DiagnosticRun> {
  const diagnostics: Diagnostic[] = [];

  // Uno por uno y en orden, para que el reporte salga siempre igual
  for (const detector of detectors) {
    try {
      // `await` sirve tanto para detectores normales como para los que devuelven una Promise
      diagnostics.push(...(await detector(ctx)));
    } catch {
      // Si un detector tiene un bug, no tiramos abajo todo el reporte: lo mostramos como aviso
      // y seguimos con los demas.
      diagnostics.push(detectorFailed(detector));
    }
  }

  return { diagnostics, summary: summarize(diagnostics) };
}

export function summarize(diagnostics: Diagnostic[]): DiagnosticSummary {
  const summary: DiagnosticSummary = { error: 0, warning: 0, info: 0, ok: 0 };
  for (const diagnostic of diagnostics) {
    summary[diagnostic.severity]++;
  }
  return summary;
}

// A proposito NO incluimos el mensaje del error: podria contener contenido de archivos del
// proyecto (por ejemplo, una linea de .env con una contrasena). Solo el nombre del detector.
// Correccion - Poll: mostraba el nombre interno de la funcion ("gitDetector"); ahora el del
// chequeo, sin la palabra "Detector" ("git", "packageManager").
function detectorFailed(detector: Detector): Diagnostic {
  const name = detector.name.replace(/Detector$/, '') || 'unknown';
  return {
    id: 'internal.detector-failed',
    severity: 'warning',
    title: `One check could not run (${name})`,
    explanation: 'This is a bug in whynotrun, not a problem with your project. The other checks still ran.',
    solution: `Please report it so we can fix it: ${ISSUES_URL}`,
  };
}
