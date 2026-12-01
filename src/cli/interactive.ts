// Modo interactivo liviano: cuando el reporte tiene problemas, ofrece volver a revisar con Enter.
// Asi el ciclo "arreglar → revisar de nuevo" no obliga a escribir ningun comando.
//
// Nunca ejecuta arreglos: solo vuelve a revisar. Y se apaga solo cuando no hay una persona frente
// a la terminal (salida --json, integracion continua, o la entrada/salida redirigida a un archivo).

import { createInterface } from 'node:readline';
import type { DiagnosticSummary } from '../core/diagnostics.js';

export const RECHECK_PROMPT = 'Press Enter to check again after fixing, or Ctrl+C to exit. ';

export interface InteractiveConditions {
  json: boolean; // --json: la salida es para otro programa
  interactive: boolean; // false con --no-interactive
  isTTY: boolean; // true si hay una persona usando la terminal (ni tuberia ni archivo)
  ci: boolean; // true en integracion continua (GitHub Actions y otras definen la variable CI)
}

// Solo preguntamos si hay algo para arreglar y una persona que pueda responder
export function shouldOfferRecheck(summary: DiagnosticSummary, conditions: InteractiveConditions): boolean {
  const hasProblems = summary.error + summary.warning > 0;
  return hasProblems && conditions.interactive && !conditions.json && conditions.isTTY && !conditions.ci;
}

// Espera a que la persona presione Enter (true) o Ctrl+C (false).
// Recibe la entrada y la salida como parametros para poder probarlo sin una terminal real.
export function waitForEnter(
  input: NodeJS.ReadableStream = process.stdin,
  output: NodeJS.WritableStream = process.stdout,
): Promise<boolean> {
  return new Promise((resolve) => {
    const rl = createInterface({ input, output });
    let answered = false;
    const finish = (again: boolean) => {
      if (answered) return;
      answered = true;
      rl.close();
      resolve(again);
    };
    rl.question(RECHECK_PROMPT, () => finish(true));
    rl.on('SIGINT', () => finish(false)); // Ctrl+C
    rl.on('close', () => finish(false)); // la entrada se cerro (ej: Ctrl+D o fin de archivo)
  });
}
