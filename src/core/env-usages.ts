// Busca en el codigo del proyecto que variables de entorno necesita: process.env.X (Node) e
// import.meta.env.X (Vite). Devuelve solo los NOMBRES.
//
// "Necesita" quiere decir que el codigo la usa sin plan B. No cuentan:
// - lo que esta en comentarios o dentro de textos entre comillas ('...' o "...")
// - las variables con valor por defecto o que se revisan antes de usarse:
//   process.env.PORT || 3000, process.env.X ?? 'a', process.env.X ? a : b, if (process.env.X)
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

// Lo que viene justo despues del nombre y muestra que la variable es opcional:
// ?? valor, || valor, && ..., o ? a : b (pero no ?. , que solo es un acceso seguro)
const OPTIONAL_AFTER = /^\s*(?:\?\?|\|\||&&|\?(?![.?]))/;
// Lo que viene justo antes: if (process.env.X) ... (con !, en cambio, suele ser "si falta, error")
const CHECKED_BEFORE = /\bif\s*\(\s*$/;

export function findEnvUsages(rootPath: string): string[] {
  const required = new Set<string>();
  const optional = new Set<string>();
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
        collectUsages(fullPath, required, optional);
      }
      // los symlinks no son ni isDirectory() ni isFile() con withFileTypes: se saltean solos
    }
  }
  // Si en algun lugar del proyecto la variable tiene plan B, el codigo ya cuenta con que puede faltar
  return [...required].filter((name) => !optional.has(name)).sort();
}

// Correccion - Poll: no contar textos entre comillas ni variables con valor por defecto
function collectUsages(filePath: string, required: Set<string>, optional: Set<string>): void {
  try {
    if (statSync(filePath).size > MAX_FILE_SIZE) return;
    const code = keepOnlyCode(readFileSync(filePath, 'utf8'));
    for (const match of code.matchAll(USAGE)) {
      const name = match[1]!;
      const end = match.index + match[0].length;
      const before = code.slice(Math.max(0, match.index - 20), match.index);
      const after = code.slice(end, end + 40);
      if (OPTIONAL_AFTER.test(after) || CHECKED_BEFORE.test(before)) {
        optional.add(name);
      } else {
        required.add(name);
      }
    }
  } catch {
    // archivo que no se pudo leer: lo salteamos
  }
}

type Mode = 'code' | 'line-comment' | 'block-comment' | 'single-quote' | 'double-quote' | 'template';

// Deja solo el codigo: cambia por espacios los comentarios y el contenido de los textos entre
// comillas, asi "process.env.X" escrito dentro de un texto o un comentario no cuenta.
// Conserva los saltos de linea y el largo del texto.
// En los template strings (`...`) lo que va dentro de ${ } es codigo, y se conserva.
// Exportada para los tests.
export function keepOnlyCode(text: string): string {
  const out: string[] = [];
  // Una entrada por cada ${ } abierto: cuantas llaves { normales hay abiertas adentro
  const openTemplates: number[] = [];
  let mode: Mode = 'code';

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const next = text[i + 1];

    if (mode === 'code') {
      if (ch === '/' && next === '/') {
        mode = 'line-comment';
        out.push(' ');
      } else if (ch === '/' && next === '*') {
        mode = 'block-comment';
        out.push(' ', ' ');
        i++;
      } else {
        if (ch === "'") mode = 'single-quote';
        else if (ch === '"') mode = 'double-quote';
        else if (ch === '`') mode = 'template';
        else if (openTemplates.length > 0 && ch === '{') openTemplates[openTemplates.length - 1]!++;
        else if (openTemplates.length > 0 && ch === '}') {
          if (openTemplates[openTemplates.length - 1] === 0) {
            openTemplates.pop(); // se cierra el ${ }: volvemos al texto del template
            mode = 'template';
          } else {
            openTemplates[openTemplates.length - 1]!--;
          }
        }
        out.push(ch);
      }
    } else if (mode === 'line-comment') {
      if (ch === '\n') mode = 'code';
      out.push(ch === '\n' ? '\n' : ' ');
    } else if (mode === 'block-comment') {
      if (ch === '*' && next === '/') {
        mode = 'code';
        out.push(' ', ' ');
        i++;
      } else {
        out.push(ch === '\n' ? '\n' : ' ');
      }
    } else if (mode === 'single-quote' || mode === 'double-quote') {
      const quote = mode === 'single-quote' ? "'" : '"';
      if (ch === '\\') {
        out.push(' ', next === '\n' ? '\n' : ' ');
        i++;
      } else if (ch === quote) {
        mode = 'code';
        out.push(ch);
      } else if (ch === '\n') {
        // Un texto con ' o " no puede seguir en otra linea: si llegamos aca, esa comilla no abria
        // un texto (por ejemplo, el apostrofe de "Don't" en el HTML de un componente)
        mode = 'code';
        out.push('\n');
      } else {
        out.push(' ');
      }
    } else {
      // template string
      if (ch === '\\') {
        out.push(' ', next === '\n' ? '\n' : ' ');
        i++;
      } else if (ch === '`') {
        mode = 'code';
        out.push(ch);
      } else if (ch === '$' && next === '{') {
        openTemplates.push(0);
        mode = 'code';
        out.push('$', '{');
        i++;
      } else {
        out.push(ch === '\n' ? '\n' : ' ');
      }
    }
  }
  return out.join('');
}
