// Un Diagnostic es un resultado de un chequeo: algo que esta bien, un aviso o un problema.
// Todos los detectores devuelven este mismo formato, asi el reporte los muestra igual.

import type { ProjectContext } from './project-context.js';

// Que tan grave es el resultado:
// - 'error':   el proyecto no va a correr hasta que se arregle (✖)
// - 'warning': puede traer problemas, conviene revisarlo (⚠)
// - 'info':    dato util, no es un problema (ℹ)
// - 'ok':      el chequeo paso bien (✔)
export type Severity = 'error' | 'warning' | 'info' | 'ok';

export interface Diagnostic {
  id: string; // identificador estable, ej: 'node.version-mismatch'
  severity: Severity;
  title: string; // ej: 'Node.js version mismatch'
  explanation?: string; // por que pasa, en lenguaje simple
  evidence?: string; // dato seguro, NUNCA un secreto (ej: 'You have 18.19.0, project needs >=20')
  solution?: string; // que hacer para arreglarlo
  commands?: string[]; // comandos para copiar (whynotrun nunca los ejecuta solo)
}

// Un detector es una funcion que revisa una cosa puntual del proyecto (Node, Git, etc.).
// Recibe la foto del proyecto y devuelve sus resultados. No imprime nada: de eso se encarga el reporte.
// Puede ser asincrona (Promise) si necesita esperar algo, como revisar si un puerto esta ocupado.
export type Detector = (ctx: ProjectContext) => Promise<Diagnostic[]> | Diagnostic[];
