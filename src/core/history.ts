// Historial: guarda el resultado de la ultima revision de cada proyecto, para que `whynotrun verify`
// pueda decir que se arreglo desde la vez anterior.
//
// Regla del proyecto: no tocar la carpeta del proyecto analizado. Por eso el historial se guarda en
// la carpeta de cache de la persona (una por sistema operativo), con un archivo por proyecto.
// Solo se guarda el identificador, la gravedad y el titulo de cada resultado: nunca valores.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Diagnostic, Severity } from '../types/diagnostic.js';

export interface SavedResult {
  id: string;
  severity: Severity;
  title: string;
}

export interface SavedRun {
  path: string;
  savedAt: string; // fecha y hora en formato ISO (ej: 2026-12-01T15:03:29.000Z)
  results: SavedResult[];
}

export interface RunChanges {
  fixed: SavedResult[]; // problemas que estaban la vez anterior y ya no estan
  stillThere: SavedResult[]; // problemas que siguen
  newProblems: SavedResult[]; // problemas que no estaban la vez anterior
}

// Carpeta de cache segun el sistema. WHYNOTRUN_CACHE_DIR permite cambiarla (la usan los tests).
export function historyDir(platform: NodeJS.Platform = process.platform): string {
  if (process.env.WHYNOTRUN_CACHE_DIR) return process.env.WHYNOTRUN_CACHE_DIR;
  if (platform === 'win32') return join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'whynotrun');
  if (platform === 'darwin') return join(homedir(), 'Library', 'Caches', 'whynotrun');
  return join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'whynotrun');
}

// Un nombre de archivo por proyecto, sacado de su ruta (asi no hace falta guardar la ruta en el nombre)
function historyFile(rootPath: string, dir: string): string {
  const key = createHash('sha256').update(rootPath.toLowerCase()).digest('hex').slice(0, 16);
  return join(dir, `${key}.json`);
}

export function saveRun(rootPath: string, diagnostics: Diagnostic[], dir = historyDir()): void {
  const saved: SavedRun = {
    path: rootPath,
    savedAt: new Date().toISOString(),
    results: diagnostics.map(({ id, severity, title }) => ({ id, severity, title })),
  };
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(historyFile(rootPath, dir), JSON.stringify(saved, null, 2));
  } catch {
    // Si no se puede guardar (sin permisos, disco lleno), la revision igual sirve: no fallamos por esto
  }
}

export function loadPreviousRun(rootPath: string, dir = historyDir()): SavedRun | null {
  try {
    const saved = JSON.parse(readFileSync(historyFile(rootPath, dir), 'utf8')) as SavedRun;
    return Array.isArray(saved.results) ? saved : null;
  } catch {
    return null; // nunca se reviso este proyecto, o el archivo esta roto
  }
}

// Compara solo los problemas (errores y avisos). Un resultado es "el mismo" si tiene el mismo
// identificador y titulo: asi "Port 3000 is already in use" y "Port 5173 ..." cuentan como distintos.
export function compareRuns(previous: SavedRun, current: Diagnostic[]): RunChanges {
  const isProblem = (r: { severity: Severity }) => r.severity === 'error' || r.severity === 'warning';
  const key = (r: { id: string; title: string }) => `${r.id}|${r.title}`;

  const before = previous.results.filter(isProblem);
  const now = current.filter(isProblem).map(({ id, severity, title }) => ({ id, severity, title }));
  const nowKeys = new Set(now.map(key));
  const beforeKeys = new Set(before.map(key));

  return {
    fixed: before.filter((r) => !nowKeys.has(key(r))),
    stillThere: now.filter((r) => beforeKeys.has(key(r))),
    newProblems: now.filter((r) => !beforeKeys.has(key(r))),
  };
}
