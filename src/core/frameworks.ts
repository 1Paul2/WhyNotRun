// Reconoce el framework del proyecto mirando sus dependencias en package.json,
// y guarda datos utiles de cada uno (nombre para mostrar y puerto donde suele abrir).

import type { FrameworkId, PackageJson } from '../types/project-context.js';

export interface FrameworkInfo {
  name: string; // como se muestra en el reporte
  defaultPort: number | null; // puerto donde abre por defecto (null si depende del codigo del proyecto)
}

export const FRAMEWORKS: Record<FrameworkId, FrameworkInfo> = {
  nextjs: { name: 'Next.js', defaultPort: 3000 },
  'vite-react': { name: 'React + Vite', defaultPort: 5173 },
  vite: { name: 'Vite', defaultPort: 5173 },
  // Express no tiene un puerto por defecto: lo elige el codigo de cada proyecto (muchas veces 3000)
  express: { name: 'Express', defaultPort: null },
};

export function detectFrameworks(packageJson: PackageJson | null): FrameworkId[] {
  const deps = { ...packageJson?.dependencies, ...packageJson?.devDependencies };
  const has = (name: string) => name in deps;
  const found: FrameworkId[] = [];

  // Next.js ya incluye React, asi que si esta Next no hace falta mirar Vite
  if (has('next')) {
    found.push('nextjs');
  } else if (has('vite')) {
    found.push(has('react') ? 'vite-react' : 'vite');
  }

  // Express puede convivir con cualquiera de los anteriores (ej: un backend junto al frontend)
  if (has('express')) {
    found.push('express');
  }
  return found;
}
