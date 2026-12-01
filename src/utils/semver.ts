// Comparar versiones (ej: tu Node 24.19.0 contra lo que pide el proyecto, ">=22.12").
// Por dentro usa el paquete `semver`, el mismo que usa npm, que entiende todos los formatos.
// Esta capa existe para que el resto del codigo use funciones simples y nunca falle:
// si un texto no se entiende, la respuesta es null ("no se"), nunca un error falso.

import semver from 'semver';

// Normaliza una version: 'v24.19.0' → '24.19.0'. Devuelve null si no es una version valida.
export function cleanVersion(version: string): string | null {
  return semver.clean(version.trim());
}

// ¿La version cumple con el rango?
// - true:  si cumple
// - false: no cumple
// - null:  no se puede saber (version o rango con un formato que no se entiende, ej: 'lts/*')
export function satisfiesRange(version: string, range: string): boolean | null {
  const cleaned = cleanVersion(version);
  const validRange = semver.validRange(range.trim());
  if (!cleaned || !validRange) {
    return null;
  }
  return semver.satisfies(cleaned, validRange);
}

// La version mas baja que cumple con el rango: '>=22.12' → '22.12.0', '^20 || >=22' → '20.0.0'.
// Sirve para sugerir que version instalar. Devuelve null si el rango no se entiende.
export function minVersionOf(range: string): string | null {
  const validRange = semver.validRange(range.trim());
  if (!validRange) {
    return null;
  }
  return semver.minVersion(validRange)?.version ?? null;
}

// El numero principal de una version: '22.12.0' → 22. Sirve para comandos como `nvm install 22`.
export function majorOf(version: string): number | null {
  const cleaned = cleanVersion(version);
  return cleaned ? semver.major(cleaned) : null;
}
