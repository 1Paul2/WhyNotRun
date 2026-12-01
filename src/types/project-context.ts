// ProjectContext es la "foto" del proyecto analizado.
// El scanner la arma una sola vez leyendo la carpeta, y despues todos los detectores
// trabajan sobre esta foto en lugar de volver a leer el disco cada uno por su cuenta.

// Los campos de package.json que nos interesan. Todos son opcionales porque
// un package.json valido puede no tener ninguno de ellos.
export interface PackageJson {
  name?: string;
  version?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  engines?: Record<string, string>; // ej: { node: '>=20' }
  packageManager?: string; // ej: 'pnpm@9.1.0'
}

// Estado del package.json despues de intentar leerlo:
// - 'ok':      existe y es valido
// - 'missing': no existe (puede que no sea un proyecto Node)
// - 'invalid': existe pero esta roto (JSON mal escrito o campos con tipos incorrectos)
export type PackageJsonStatus = 'ok' | 'missing' | 'invalid';

// Archivos que fijan las versiones exactas de las dependencias.
// Cada gestor de paquetes usa el suyo, asi sabemos con cual se instalo el proyecto.
export type Lockfile =
  | 'package-lock.json' // npm
  | 'npm-shrinkwrap.json' // npm (variante para publicar)
  | 'yarn.lock' // yarn
  | 'pnpm-lock.yaml' // pnpm
  | 'bun.lock' // bun (formato de texto, actual)
  | 'bun.lockb'; // bun (formato binario, anterior)

export interface ProjectContext {
  rootPath: string; // ruta absoluta de la carpeta analizada
  packageJson: PackageJson | null; // null si no existe o esta roto
  packageJsonStatus: PackageJsonStatus;
  lockfiles: Lockfile[]; // los lockfiles encontrados (puede haber ninguno o varios)
  hasGit: boolean; // existe la carpeta .git
  hasDocker: boolean; // existe un Dockerfile o un archivo de docker compose
  hasEnvExample: boolean; // existe .env.example o .env.template
  hasNodeModules: boolean; // existe node_modules (se corrio npm install)
}
