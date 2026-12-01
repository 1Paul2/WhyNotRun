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

// Que version conviene sugerir para instalar con nvm, garantizando que cumpla con el rango:
// - '>=22.12' → '22': nvm instala la ultima 22.x, que es mayor que 22.12 y por lo tanto sirve.
// - '>=18 <18.5' → '18.0.0': la ultima 18.x NO serviria, asi que sugerimos la version exacta.
// - '<22.5' → null: el rango no dice que version usar (la minima seria 0.0.0, que no tiene sentido).
export function suggestedInstallVersion(range: string): string | null {
  const validRange = semver.validRange(range.trim());
  const min = validRange ? semver.minVersion(validRange) : null;
  if (!validRange || !min || min.major === 0) {
    return null;
  }

  // ¿Sirven todas las versiones desde la minima hasta el final de esa major (ej: 22.12.0 a 22.x.x)?
  const restOfMajor = `>=${min.version} <${min.major + 1}.0.0-0`;
  return semver.subset(restOfMajor, validRange) ? String(min.major) : min.version;
}

// El numero principal de una version: '22.12.0' → 22. Sirve para comandos como `nvm install 22`.
export function majorOf(version: string): number | null {
  const cleaned = cleanVersion(version);
  return cleaned ? semver.major(cleaned) : null;
}
