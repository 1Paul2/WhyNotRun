// Lee archivos .env y devuelve SOLO los nombres de las variables, nunca sus valores.
//
// Regla de seguridad del proyecto: whynotrun jamas muestra, guarda ni devuelve el valor de una
// variable de entorno (pueden ser contrasenas o tokens). Por eso readEnvNames descarta el valor
// apenas lee cada renglon: ni siquiera sale de aca. La unica excepcion es readPortValue (ver abajo).

import { readFileSync } from 'node:fs';

// Un renglon como `DATABASE_URL=...` o `export API_KEY="..."`.
// Solo capturamos el nombre (grupo 1); lo que va despues del = no se captura.
const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.]*)\s*=/;

// UNICA excepcion a la regla de no leer valores: el de PORT, y solo si es un numero de puerto valido
// (1 a 65535). Hace falta para revisar si ese puerto esta ocupado, y un numero de puerto nunca es un
// secreto. Cualquier otro valor (texto, URL, vacio) se descarta y la funcion devuelve null.
const PORT_LINE = /^\s*(?:export\s+)?PORT\s*=\s*["']?(\d{1,5})["']?\s*(?:#.*)?$/;

export function readPortValue(filePath: string): number | null {
  let text: string;
  try {
    text = readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }

  for (const line of text.split(/\r?\n/)) {
    const match = PORT_LINE.exec(line);
    if (match) {
      const port = Number(match[1]);
      return port >= 1 && port <= 65535 ? port : null;
    }
  }
  return null;
}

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
