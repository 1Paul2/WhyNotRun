// Lee archivos .env del disco y devuelve SOLO los nombres de las variables, nunca sus valores.
// La regla para entender cada renglon esta en shared/project-files.ts, que tambien usa la pagina web:
// aca solo se lee el archivo.
//
// Regla de seguridad del proyecto: whynotrun jamas muestra, guarda ni devuelve el valor de una
// variable de entorno (pueden ser contrasenas o tokens). La unica excepcion es readPortValue.

import { readFileSync } from 'node:fs';
import { envNamesFromText, portFromText } from '../shared/project-files.js';

// El PORT del archivo, solo si es un numero de puerto valido (null si no hay o no existe el archivo)
export function readPortValue(filePath: string): number | null {
  const text = readText(filePath);
  return text === null ? null : portFromText(text);
}

// Devuelve los nombres en el orden del archivo (sin repetir), o null si el archivo no existe
export function readEnvNames(filePath: string): string[] | null {
  const text = readText(filePath);
  return text === null ? null : envNamesFromText(text);
}

// El texto del archivo, o null si no existe o no se pudo leer
export function readText(filePath: string): string | null {
  try {
    return readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}
