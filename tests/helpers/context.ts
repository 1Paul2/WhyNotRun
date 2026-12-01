// Arma un ProjectContext de mentira para los tests que no necesitan una carpeta real.
// Trae valores por defecto (proyecto vacio) y cada test cambia solo lo que le importa:
//   fakeContext({ hasGit: true })
// Asi, cuando ProjectContext suma un campo nuevo, se agrega aca una sola vez.

import type { ProjectContext } from '../../src/types/project-context.js';

export function fakeContext(overrides: Partial<ProjectContext> = {}): ProjectContext {
  return {
    rootPath: 'C:\\Users\\poll\\mi app',
    packageJson: null,
    packageJsonStatus: 'missing',
    lockfiles: [],
    nodeVersionFiles: [],
    frameworks: [],
    hasGit: false,
    gitignore: null,
    hasDocker: false,
    dockerFiles: [],
    hasEnvExample: false,
    envExample: null,
    envFiles: [],
    envUsages: [],
    envPort: null,
    hasNodeModules: false,
    missingDependencies: [],
    lockfileTimes: {},
    installMarkerTimes: {},
    npmInstallMatchesLock: null,
    ...overrides,
  };
}
