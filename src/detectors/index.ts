// Lista de todos los detectores que corre `whynotrun doctor`, en el orden en que aparecen en el reporte.
// Para agregar un detector nuevo: crearlo en esta carpeta (ej: node.ts) y sumarlo a esta lista.

import type { Detector } from '../types/diagnostic.js';
import { dependenciesDetector } from './dependencies.js';
import { dockerDetector } from './docker.js';
import { envDetector } from './env.js';
import { gitDetector } from './git.js';
import { lockfilesDetector } from './lockfiles.js';
import { nodeDetector } from './node.js';
import { packageManagerDetector } from './package-manager.js';
import { portsDetector } from './ports.js';
import { scriptsDetector } from './scripts.js';

// El orden sigue lo que haria una persona: primero las herramientas (Node, Git, el gestor),
// despues el proyecto en si (lockfiles y dependencias) y al final como arrancarlo
export const allDetectors: Detector[] = [
  nodeDetector,
  gitDetector,
  packageManagerDetector,
  lockfilesDetector,
  dependenciesDetector,
  envDetector,
  portsDetector,
  dockerDetector,
  scriptsDetector,
];
