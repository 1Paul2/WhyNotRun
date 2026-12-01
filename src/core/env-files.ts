// Lee archivos .env y devuelve SOLO los nombres de las variables, nunca sus valores.
//
// Regla de seguridad del proyecto: whynotrun jamas muestra, guarda ni devuelve el valor de una
// variable de entorno (pueden ser contrasenas o tokens). Por eso esta funcion descarta el valor
// apenas lee cada renglon: ni siquiera sale de aca.

import { readFileSync } from 'node:fs';

// Un renglon como `DATABASE_URL=...` o `export API_KEY="..."`.
// Solo capturamos el nombre (grupo 1); lo que va despues del = no se captura.
const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.]*)\s*=/;

// Devuelve los nombres en el orden del archivo (sin repetir), o null si el archivo no existe
export function readEnvNames(filePath: string): string[] | null {
  let text: string;
  try {
    text = readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }

  const names = new Set<string>();
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = ENV_LINE.exec(line);
    if (match) {
      names.add(match[1]!);
    }
  }
  return [...names];
}
