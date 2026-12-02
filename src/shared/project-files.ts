// Entiende los archivos de un proyecto a partir de su TEXTO, sin leer el disco.
//
// Todo lo de src/shared/ funciona igual en Node (el CLI) y en el navegador (la pagina web): por eso
// aca no se importa nada de node:fs ni se ejecutan comandos. El CLI lee los archivos del disco y la
// pagina los trae de GitHub, y los dos le pasan el texto a estas funciones.
//
// Regla de seguridad: de los .env solo salen NOMBRES, nunca valores. La unica excepcion es PORT,
// y solo si es un numero de puerto valido.

import { z } from 'zod';
import type { EnvFileNames, Lockfile, NodeVersionFileName, PackageJson, PackageJsonStatus } from '../types/project-context.js';

// Orden fijo, para que el resultado sea siempre el mismo sin importar como lea el disco cada sistema
export const LOCKFILES: Lockfile[] = ['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'bun.lockb'];

export const DOCKER_FILES = ['Dockerfile', 'compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'];

export const ENV_EXAMPLE_FILES = ['.env.example', '.env.template', '.env.sample'];

// Archivos con los valores reales. Vite y Next.js leen tambien .env.local y los de "development".
export const ENV_FILES = ['.env', '.env.local', '.env.development', '.env.development.local'];

export const NODE_VERSION_FILES: NodeVersionFileName[] = ['.nvmrc', '.node-version'];

// ---------- package.json ----------

// Zod revisa que package.json tenga la forma esperada: por ejemplo, que "scripts" sea un objeto
// de textos y no un numero. Los campos que no nos interesan (private, workspaces, etc.) se ignoran.
// El tipo z.ZodType<PackageJson> garantiza que el esquema coincide con nuestra interfaz.
const stringMap = z.record(z.string(), z.string());

const packageJsonSchema: z.ZodType<PackageJson> = z.object({
  name: z.string().optional(),
  version: z.string().optional(),
  scripts: stringMap.optional(),
  dependencies: stringMap.optional(),
  devDependencies: stringMap.optional(),
  engines: stringMap.optional(),
  packageManager: z.string().optional(),
});

// text = null quiere decir que el archivo no existe
export function parsePackageJson(text: string | null): { packageJson: PackageJson | null; packageJsonStatus: PackageJsonStatus } {
  if (text === null) {
    return { packageJson: null, packageJsonStatus: 'missing' };
  }
  try {
    const parsed = packageJsonSchema.safeParse(JSON.parse(withoutBom(text)));
    return parsed.success ? { packageJson: parsed.data, packageJsonStatus: 'ok' } : { packageJson: null, packageJsonStatus: 'invalid' };
  } catch {
    // JSON mal escrito (una coma de mas, comillas que faltan)
    return { packageJson: null, packageJsonStatus: 'invalid' };
  }
}

// ---------- .nvmrc y .node-version ----------

// Largo maximo que guardamos de un .nvmrc: una version nunca es mas larga
const MAX_VERSION_TEXT = 50;

// La version es el primer renglon con contenido; lo que va despues de # es un comentario.
// Devuelve null si el archivo esta vacio.
export function parseNodeVersion(text: string): string | null {
  const value = withoutBom(text)
    .split(/\r?\n/)
    .map((line) => line.replace(/#.*/, '').trim())
    .find((line) => line !== '');
  if (!value) return null;

  // El archivo viene del proyecto (no confiable) y despues se muestra en pantalla:
  // dejamos solo caracteres visibles comunes y cortamos el largo.
  const safeValue = value.replace(/[^\x20-\x7E]/g, '').slice(0, MAX_VERSION_TEXT);
  return safeValue || null;
}

// ---------- .env ----------

// Un renglon como `DATABASE_URL=...` o `export API_KEY="..."`.
// Solo capturamos el nombre (grupo 1); lo que va despues del = no se captura.
const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.]*)\s*=/;

// UNICA excepcion a la regla de no leer valores: el de PORT, y solo si es un numero de puerto valido
// (1 a 65535). Hace falta para revisar si ese puerto esta ocupado, y un numero de puerto nunca es un
// secreto. Cualquier otro valor (texto, URL, vacio) se descarta y la funcion devuelve null.
const PORT_LINE = /^\s*(?:export\s+)?PORT\s*=\s*["']?(\d{1,5})["']?\s*(?:#.*)?$/;

// Los nombres en el orden del archivo, sin repetir. El valor se descarta apenas se lee cada renglon.
export function envNamesFromText(text: string): string[] {
  const names = new Set<string>();
  for (const line of withoutBom(text).split(/\r?\n/)) {
    const match = ENV_LINE.exec(line);
    if (match) {
      names.add(match[1]!);
    }
  }
  return [...names];
}

export function portFromText(text: string): number | null {
  for (const line of text.split(/\r?\n/)) {
    const match = PORT_LINE.exec(line);
    if (match) {
      const port = Number(match[1]);
      return port >= 1 && port <= 65535 ? port : null;
    }
  }
  return null;
}

// Los nombres de cada archivo de una lista que exista. read devuelve el texto, o null si no existe.
export function readEnvFileNames(files: string[], read: (file: string) => string | null): EnvFileNames[] {
  const found: EnvFileNames[] = [];
  for (const file of files) {
    const text = read(file);
    if (text !== null) {
      found.push({ file, names: envNamesFromText(text) });
    }
  }
  return found;
}

// Algunos editores de Windows (y PowerShell 5.1) guardan los archivos con una marca invisible al
// principio llamada BOM. JSON.parse falla con ella, asi que la quitamos antes.
// Se arma con su codigo (U+FEFF) para que se vea en el codigo: escrita tal cual seria invisible.
const BOM = new RegExp('^' + String.fromCharCode(0xfeff));

export function withoutBom(text: string): string {
  return text.replace(BOM, '');
}
