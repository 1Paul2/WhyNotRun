// Ejecuta comandos de CONSULTA (ej: `node --version`, `git config user.name`) de forma segura.
// whynotrun nunca usa esto para instalar ni arreglar nada: solo para preguntar.

import { spawnSync } from 'node:child_process';

export interface RunResult {
  ok: boolean; // el comando termino bien (codigo de salida 0)
  notFound: boolean; // el programa no esta instalado (o no esta en el PATH)
  timedOut: boolean; // tardo demasiado y lo cortamos
  exitCode: number | null; // codigo de salida (null si no llego a terminar)
  stdout: string; // lo que imprimio, sin espacios ni saltos de linea al principio y al final
  stderr: string; // los mensajes de error que imprimio
}

export interface RunOptions {
  cwd?: string; // carpeta donde se ejecuta (ej: la del proyecto, para `git status`)
  timeoutMs?: number; // tiempo maximo antes de cortarlo
  // Variables de entorno extra, que se suman a las de la persona (ej: { COREPACK_ENABLE_NETWORK: '0' })
  env?: Record<string, string>;
}

// Cualquier funcion con la misma forma que runCommand. Los detectores la reciben como parametro
// para que los tests puedan pasarles una version de mentira.
export type CommandRunner = (command: string, args: string[], options?: RunOptions) => RunResult;

const DEFAULT_TIMEOUT_MS = 10_000;

// Solo letras, numeros y . _ - : / = @
// Como en Windows el comando pasa por la terminal (cmd.exe), caracteres como & | > " o espacios
// podrian encadenar otros comandos. Con esta lista blanca eso es imposible.
// Las rutas (que pueden tener espacios) no van como argumento: se pasan con la opcion `cwd`.
const SAFE_TOKEN = /^[A-Za-z0-9._:/=@-]+$/;

const isWindows = process.platform === 'win32';

export function runCommand(command: string, args: string[] = [], options: RunOptions = {}): RunResult {
  for (const token of [command, ...args]) {
    if (!SAFE_TOKEN.test(token)) {
      // Es un error de programacion nuestro, no del usuario: por eso lanza una excepcion.
      throw new Error(`Unsafe command token: ${JSON.stringify(token)}`);
    }
  }

  // En Windows, npm, pnpm y yarn son archivos .cmd y solo arrancan a traves de cmd.exe (shell).
  // Armamos el texto del comando nosotros mismos porque pasar `args` junto con `shell: true`
  // esta desaconsejado en Node 24. Es seguro porque cada parte ya paso la lista blanca.
  // En Linux y macOS no hace falta la shell: se ejecuta el programa directamente.
  const result = isWindows
    ? spawnSync([command, ...args].join(' '), { ...spawnOptions(options), shell: true })
    : spawnSync(command, args, spawnOptions(options));

  const errorCode = (result.error as NodeJS.ErrnoException | undefined)?.code;
  const timedOut = errorCode === 'ETIMEDOUT';
  // En Linux y macOS, si el programa no existe Node devuelve el error ENOENT.
  // En Windows, cmd.exe solo devuelve el codigo 1 con un mensaje en el idioma del sistema,
  // que no sirve para distinguirlo de otros fallos. Por eso, si fallo, preguntamos con `where`.
  const notFound =
    errorCode === 'ENOENT' || (isWindows && !timedOut && result.status !== 0 && !existsOnWindows(command));

  return {
    ok: result.status === 0 && !timedOut,
    notFound,
    timedOut,
    exitCode: result.status,
    stdout: (result.stdout ?? '').trim(),
    stderr: (result.stderr ?? '').trim(),
  };
}

// `where` es la herramienta de Windows que busca un programa en el PATH (incluye .exe y .cmd).
// Devuelve 0 si lo encuentra y 1 si no, sin importar el idioma del sistema.
// Es un .exe real, asi que se ejecuta sin shell.
function existsOnWindows(command: string): boolean {
  const result = spawnSync('where', [command], { stdio: 'ignore', timeout: 5_000, windowsHide: true });
  return result.status === 0;
}

function spawnOptions(options: RunOptions) {
  return {
    cwd: options.cwd,
    // Si no se pide nada extra, undefined hace que se usen las variables de la persona tal cual
    env: options.env ? { ...process.env, ...options.env } : undefined,
    timeout: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    encoding: 'utf8' as const,
    // 'ignore' en la entrada: si un comando pidiera escribir algo, no se queda esperando para siempre
    stdio: ['ignore', 'pipe', 'pipe'] as ['ignore', 'pipe', 'pipe'],
    windowsHide: true, // en Windows, no abre una ventana de consola extra
  };
}
