// Crea un proyecto de ejemplo "roto" para grabar la demo de whynotrun.
//
// Uso:  node scripts/create-demo-project.mjs [carpeta]
// Por defecto lo crea en la carpeta temporal del sistema, en "whynotrun-demo".
//
// El proyecto simula un clon recien bajado de una app React + Vite:
// - sin node_modules (falta `npm install`)
// - con .env.example pero sin .env
// - con Git iniciado, para que el reporte no muestre "not a Git repository"
// No instala nada ni ejecuta ningun script: solo escribe archivos.

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const folder = resolve(process.argv[2] ?? join(tmpdir(), 'whynotrun-demo'));

rmSync(folder, { recursive: true, force: true });
mkdirSync(join(folder, 'src'), { recursive: true });

const files = {
  'package.json': JSON.stringify(
    {
      name: 'my-app',
      private: true,
      type: 'module',
      scripts: { dev: 'vite', build: 'vite build' },
      dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
      devDependencies: { vite: '^7.0.0', '@vitejs/plugin-react': '^5.0.0' },
    },
    null,
    2,
  ),
  // Un lockfile minimo: alcanza para que whynotrun detecte que el proyecto usa npm
  'package-lock.json': JSON.stringify({ name: 'my-app', lockfileVersion: 3, packages: {} }, null, 2),
  '.env.example': 'VITE_API_URL=http://localhost:4000\n',
  '.gitignore': 'node_modules\ndist\n.env\n',
  'src/main.jsx': "console.log('API:', import.meta.env.VITE_API_URL);\n",
};

for (const [name, content] of Object.entries(files)) {
  writeFileSync(join(folder, name), content);
}

try {
  execFileSync('git', ['init', '-q'], { cwd: folder });
} catch {
  // Sin Git igual sirve: el reporte solo mostrara una linea mas
}

console.log(`Demo project created in: ${folder}`);
console.log('Next: cd into that folder and run  npx whynotrun');
