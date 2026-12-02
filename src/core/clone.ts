// Descarga un repositorio con `git clone`, para revisarlo despues con doctor.
//
// Es lo unico de whynotrun que usa internet, y solo cuando la persona pasa un link:
// - descarga solo la ultima version (--depth 1): es mas rapido y alcanza para revisar el proyecto
// - nunca ejecuta nada del repositorio (git clone no corre scripts ni hooks del repo descargado)
// - si Git necesitaria pedir usuario y contrasena, falla enseguida en vez de quedarse esperando
// - si la carpeta ya existe y es el mismo repositorio, no lo vuelve a descargar

import { existsSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gitNotInstalled } from '../detectors/git.js';
import type { Diagnostic } from '../types/diagnostic.js';
import { isSameRepo, parseRepoLink, type RepoLink } from '../utils/repo-link.js';
import { runCommand, type CommandRunner } from '../utils/run.js';

export type CloneError = 'git-missing' | 'folder-taken' | 'not-found' | 'network' | 'timeout' | 'failed';

export type CloneResult =
  | { status: 'cloned'; path: string } // se descargo ahora
  | { status: 'existing'; path: string } // ya estaba descargado en esa carpeta
  | { status: 'error'; error: CloneError; path: string };

const CLONE_TIMEOUT_MS = 5 * 60_000; // proyectos grandes con internet lento pueden tardar

// Errores de Git (en ingles, porque le pedimos los mensajes sin traducir con LC_ALL=C)
const NOT_FOUND =
  /repository not found|not found|authentication failed|could not read username|terminal prompts disabled|permission denied \(publickey\)|does not appear to be a git repository|returned error: 40[134]/i;
const NETWORK =
  /could not resolve host|failed to connect|connection timed out|network is unreachable|connection refused|unable to access|could not connect/i;

export function cloneRepo(link: RepoLink, parentDir: string, run: CommandRunner = runCommand): CloneResult {
  const path = join(parentDir, link.folderName);

  if (existsSync(path)) {
    return isClonedFrom(path, link, run) ? { status: 'existing', path } : { status: 'error', error: 'folder-taken', path };
  }

  const result = run(
    'git',
    // protocol.ext.allow=never: aunque el link ya se valido, Git tampoco acepta links que ejecutan programas
    ['-c', 'protocol.ext.allow=never', 'clone', '--depth', '1', '--quiet', '--', link.cloneUrl, link.folderName],
    {
      cwd: parentDir,
      timeoutMs: CLONE_TIMEOUT_MS,
      env: {
        GIT_TERMINAL_PROMPT: '0', // no preguntar usuario y contrasena en la terminal
        GCM_INTERACTIVE: 'never', // ni abrir la ventana de inicio de sesion en Windows
        LC_ALL: 'C', // mensajes en ingles, para poder reconocerlos
        // Con SSH, que no pregunte nada (si la persona ya configuro su propio comando, se respeta)
        ...(process.env.GIT_SSH_COMMAND ? {} : { GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' }),
      },
    },
  );

  if (result.ok) {
    return { status: 'cloned', path };
  }
  if (result.notFound) {
    return { status: 'error', error: 'git-missing', path };
  }
  if (result.timedOut) {
    // Si lo cortamos a la mitad queda una carpeta incompleta. La creamos nosotros recien, asi que
    // la borramos para que la proxima vez se pueda descargar de nuevo.
    rmSync(path, { recursive: true, force: true });
    return { status: 'error', error: 'timeout', path };
  }
  if (NOT_FOUND.test(result.stderr)) {
    return { status: 'error', error: 'not-found', path };
  }
  if (NETWORK.test(result.stderr)) {
    return { status: 'error', error: 'network', path };
  }
  return { status: 'error', error: 'failed', path };
}

// La carpeta ya existe: es una descarga anterior del mismo repositorio?
function isClonedFrom(path: string, link: RepoLink, run: CommandRunner): boolean {
  // Sin su propia carpeta .git, git config leeria la configuracion de algun repositorio de mas arriba
  if (!statSync(path).isDirectory() || !existsSync(join(path, '.git'))) {
    return false;
  }
  const origin = run('git', ['config', '--get', 'remote.origin.url'], { cwd: path });
  if (!origin.ok) {
    return false;
  }
  const parsed = parseRepoLink(origin.stdout);
  return parsed.ok && isSameRepo(parsed.link, link);
}

// El problema explicado para la persona, con el mismo formato que los resultados de doctor
export function describeCloneError(
  error: CloneError,
  link: RepoLink,
  path: string,
  platform: NodeJS.Platform = process.platform,
): Diagnostic {
  switch (error) {
    case 'git-missing':
      return {
        ...gitNotInstalled(platform),
        id: 'clone.git-missing',
        severity: 'error',
        explanation: 'whynotrun uses Git to download the project, and Git is not installed (or not in the PATH).',
      };
    case 'folder-taken':
      return {
        id: 'clone.folder-taken',
        severity: 'error',
        title: `There is already a folder called ${link.folderName} here`,
        evidence: `Folder: ${path}`,
        explanation: 'It is not a download of this repository, so whynotrun will not touch it.',
        solution: 'Run the command from another folder, or rename or move the existing one.',
      };
    case 'not-found':
      return {
        id: 'clone.not-found',
        severity: 'error',
        title: `Could not download ${link.name}`,
        explanation: 'The repository does not exist, the link has a typo, or it is private and needs your login.',
        solution: 'Open the link in your browser to check it. If it is private, download it yourself (Git will ask for your login), then check the folder:',
        commands: [`git clone ${link.cloneUrl}`, `cd ${link.folderName}`, 'npx whynotrun'],
      };
    case 'network':
      return {
        id: 'clone.network',
        severity: 'error',
        title: `Could not connect to ${link.host}`,
        explanation: 'There seems to be no internet connection, or a firewall or proxy is blocking Git.',
        solution: 'Check your connection and try again.',
      };
    case 'timeout':
      return {
        id: 'clone.timeout',
        severity: 'error',
        title: `Downloading ${link.name} took too long`,
        explanation: 'The project is very big or the connection is slow, so whynotrun stopped after 5 minutes.',
        solution: 'Download it yourself, then check the folder:',
        commands: [`git clone ${link.cloneUrl}`, `cd ${link.folderName}`, 'npx whynotrun'],
      };
    case 'failed':
      return {
        id: 'clone.failed',
        severity: 'error',
        title: `Git could not download ${link.name}`,
        solution: 'Try downloading it yourself to see the full error message:',
        commands: [`git clone ${link.cloneUrl}`],
      };
  }
}
