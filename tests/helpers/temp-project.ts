// Crea proyectos de prueba en una carpeta temporal y los borra al terminar cada test.
// Usamos carpetas temporales (y no carpetas fijas en tests/fixtures/) porque algunos casos
// necesitan .git o node_modules, y esas carpetas no se pueden guardar dentro del repositorio.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach } from 'vitest';

const createdDirs: string[] = [];

// Recibe un mapa { 'ruta/del/archivo': 'contenido' } y devuelve la ruta de la carpeta creada.
// Una ruta que termina en '/' crea una carpeta vacia (ej: 'node_modules/').
// El nombre de la carpeta lleva un espacio a proposito, para probar siempre rutas con espacios.
export function createTempProject(files: Record<string, string> = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'whynotrun test-'));
  createdDirs.push(root);

  for (const [relativePath, content] of Object.entries(files)) {
    const fullPath = join(root, relativePath);
    if (relativePath.endsWith('/')) {
      mkdirSync(fullPath, { recursive: true });
    } else {
      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, content);
    }
  }
  return root;
}

afterEach(() => {
  for (const dir of createdDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});
