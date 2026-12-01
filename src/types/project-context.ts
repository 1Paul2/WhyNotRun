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

// Frameworks que reconocemos por las dependencias del proyecto
// - 'nextjs':     Next.js (aplicaciones React con servidor)
// - 'vite-react': React con Vite como herramienta de desarrollo
// - 'vite':       Vite con otra libreria (Vue, Svelte) o sin ninguna
// - 'express':    servidor web con Express
export type FrameworkId = 'nextjs' | 'vite-react' | 'vite' | 'express';

// Archivos que cada gestor escribe dentro de node_modules al terminar de instalar.
// La fecha de ese archivo dice cuando fue la ultima instalacion.
export type InstallMarker =
  | '.package-lock.json' // npm
  | '.modules.yaml' // pnpm
  | '.yarn-integrity' // yarn 1
  | '.yarn-state.yml'; // yarn 2 en adelante

// Un archivo de variables de entorno y los NOMBRES que define. Nunca se guardan los valores.
export interface EnvFileNames {
  file: string; // ej: '.env.example' o '.env.local'
  names: string[]; // ej: ['DATABASE_URL', 'PORT']
}

// Archivos donde un proyecto indica que version de Node usa el equipo (los lee nvm y otras herramientas)
export type NodeVersionFileName = '.nvmrc' | '.node-version';

export interface NodeVersionFile {
  file: NodeVersionFileName;
  value: string; // lo que dice el archivo, ej: '22', 'v22.12.0' o 'lts/*'
}

export interface ProjectContext {
  rootPath: string; // ruta absoluta de la carpeta analizada
  packageJson: PackageJson | null; // null si no existe o esta roto
  packageJsonStatus: PackageJsonStatus;
  lockfiles: Lockfile[]; // los lockfiles encontrados (puede haber ninguno o varios)
  nodeVersionFiles: NodeVersionFile[]; // .nvmrc y .node-version que existan (y no esten vacios)
  frameworks: FrameworkId[]; // puede haber varios (ej: Express + React con Vite) o ninguno
  hasGit: boolean; // existe la carpeta .git
  gitignore: string[] | null; // renglones del .gitignore de la raiz (null si no existe)
  hasDocker: boolean; // existe un Dockerfile o un archivo de docker compose
  dockerFiles: string[]; // cuales de esos archivos existen (ej: ['Dockerfile', 'compose.yaml'])
  hasEnvExample: boolean; // existe .env.example o .env.template
  envExample: EnvFileNames | null; // el archivo de ejemplo (.env.example, .env.template o .env.sample)
  envFiles: EnvFileNames[]; // los .env con valores reales que existan (.env, .env.local, ...)
  envUsages: string[]; // nombres usados en el codigo con process.env.X o import.meta.env.X
  envPort: number | null; // valor de PORT en los .env, solo si es un numero de puerto valido
  hasNodeModules: boolean; // existe node_modules (se corrio npm install)
  // Dependencias de package.json que no estan en node_modules (vacio si node_modules no existe)
  missingDependencies: string[];
  // Fecha de ultima modificacion (en milisegundos) de cada lockfile y de cada marca de instalacion
  lockfileTimes: Partial<Record<Lockfile, number>>;
  installMarkerTimes: Partial<Record<InstallMarker, number>>;
  // Solo npm: si lo instalado coincide con package-lock.json (null si no se puede saber)
  npmInstallMatchesLock: boolean | null;
}
