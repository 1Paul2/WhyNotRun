// Busca en el codigo del proyecto que variables de entorno usa: process.env.X (Node) e
// import.meta.env.X (Vite). Devuelve solo los NOMBRES.
//
// Para no tardar ni leer de mas:
// - salta carpetas que no son codigo propio (node_modules, dist, build, .next, .git...) y los tests
// - no sigue accesos directos (symlinks), que podrian llevar fuera del proyecto
// - revisa como maximo MAX_FILES archivos y saltea los de mas de MAX_FILE_SIZE

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const SKIP_FOLDERS = new Set([
  'node_modules',
  'dist',
  'build',
  'out',
  'coverage',
  '.git',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.vercel',
  '.turbo',
  '.cache',
  // Los tests suelen tener nombres inventados dentro de textos de prueba, y una variable que solo
  // usan los tests no impide que la aplicacion arranque
  'test',
  'tests',
  '__tests__',
]);

// Archivos de test sueltos: app.test.ts, utils.spec.js...
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;

const CODE_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.mts', '.cts', '.vue', '.svelte']);

const MAX_FILES = 2000;
const MAX_FILE_SIZE = 500 * 1024; // 500 KB: archivos mas grandes suelen ser generados, no escritos a mano

const USAGE = /\b(?:process\.env|import\.meta\.env)\.([A-Za-z_][A-Za-z0-9_]*)/g;

// Comentarios: /* ... */ y // hasta el final del renglon. El // tiene que ir al principio o despues
// de un espacio, para no cortar direcciones como "http://localhost" que estan dentro de textos.
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//g;
const LINE_COMMENT = /(^|\s)\/\/.*$/gm;

export function findEnvUsages(rootPath: string): string[] {
  const names = new Set<string>();
  let filesRead = 0;

  // Recorremos carpeta por carpeta con una lista de pendientes (sin recursion, para no pasarnos
  // del limite de llamadas anidadas en proyectos muy profundos)
  const pending = [rootPath];
  while (pending.length > 0 && filesRead < MAX_FILES) {
    const folder = pending.pop()!;
    let entries;
    try {
      entries = readdirSync(folder, { withFileTypes: true });
    } catch {
      continue; // sin permiso o borrada mientras leiamos
    }

    for (const entry of entries) {
      const fullPath = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_FOLDERS.has(entry.name)) pending.push(fullPath);
      } else if (
        entry.isFile() &&
        CODE_EXTENSIONS.has(extname(entry.name)) &&
        !TEST_FILE.test(entry.name) &&
        filesRead < MAX_FILES
      ) {
        filesRead++;
        collectUsages(fullPath, names);
      }
      // los symlinks no son ni isDirectory() ni isFile() con withFileTypes: se saltean solos
    }
  }
  return [...names].sort();
}

function collectUsages(filePath: string, names: Set<string>): void {
  try {
    if (statSync(filePath).size > MAX_FILE_SIZE) return;
    // Sacamos los comentarios: un ejemplo como "// usa process.env.X" no es un uso real
    const text = readFileSync(filePath, 'utf8').replace(BLOCK_COMMENT, '').replace(LINE_COMMENT, '$1');
    for (const match of text.matchAll(USAGE)) {
      names.add(match[1]!);
    }
  } catch {
    // archivo que no se pudo leer: lo salteamos
  }
}
