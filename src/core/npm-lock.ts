// Compara lo que pide package-lock.json con lo que npm dejo instalado.
//
// Cada vez que npm termina de instalar, guarda en node_modules/.package-lock.json la lista de lo
// que instalo. Si package-lock.json pide algo que no esta en esa lista (o en otra version), la
// instalacion quedo vieja: por ejemplo, despues de un "git pull" que trajo dependencias nuevas.
//
// Esto es mas confiable que comparar fechas: cambiar de rama con Git reescribe package-lock.json
// (cambia su fecha) aunque las dependencias sean exactamente las mismas.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

interface LockEntry {
  version?: string;
  optional?: boolean; // paquetes opcionales: npm los saltea si no sirven para este sistema
  devOptional?: boolean;
}

// true: coincide | false: falta algo o hay otra version | null: no se puede saber
// (no hay alguno de los dos archivos, o es un formato viejo de npm 6 sin la seccion "packages")
export function npmInstallMatchesLock(rootPath: string): boolean | null {
  const wanted = readPackages(join(rootPath, 'package-lock.json'));
  const installed = readPackages(join(rootPath, 'node_modules', '.package-lock.json'));
  if (!wanted || !installed) {
    return null;
  }

  for (const [path, entry] of Object.entries(wanted)) {
    // '' es el propio proyecto; las rutas que no empiezan con node_modules/ son subproyectos (workspaces)
    if (!path.startsWith('node_modules/')) continue;

    const actual = installed[path];
    if (!actual) {
      // Los opcionales que faltan son normales (ej: esbuild para otros sistemas operativos)
      if (entry.optional || entry.devOptional) continue;
      return false;
    }
    if (entry.version && actual.version && entry.version !== actual.version) {
      return false;
    }
  }
  return true;
}

function readPackages(filePath: string): Record<string, LockEntry> | null {
  try {
    const data: unknown = JSON.parse(readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
    if (typeof data === 'object' && data !== null && 'packages' in data) {
      const packages = (data as { packages: unknown }).packages;
      if (typeof packages === 'object' && packages !== null) {
        return packages as Record<string, LockEntry>;
      }
    }
    return null;
  } catch {
    return null; // no existe o esta roto
  }
}
