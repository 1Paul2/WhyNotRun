// Reconoce el link de un repositorio (GitHub, GitLab, Bitbucket u otro servidor de Git) y lo
// convierte en lo que necesita `git clone`.
//
// Es la puerta de entrada de un texto que escribe la persona, asi que es estricta:
// - solo acepta https:// y SSH (git@servidor:ruta). Git tiene otras formas de link, como ext::,
//   que pueden ejecutar programas en la computadora: esas se rechazan.
// - cada parte de la ruta solo puede tener letras, numeros y . _ - (lo que permiten GitHub y GitLab)
// - rechaza links con usuario y contrasena o token adentro, y nunca los repite en un mensaje

export interface RepoLink {
  cloneUrl: string; // lo que se le pasa a git clone
  host: string; // el servidor, ej: "github.com"
  name: string; // para mostrar, ej: "facebook/react"
  folderName: string; // la carpeta que crea git clone, ej: "react"
}

export type RepoLinkError = 'unsupported' | 'has-credentials' | 'incomplete' | 'invalid';

export type RepoLinkResult = { ok: true; link: RepoLink } | { ok: false; error: RepoLinkError };

// Servidores conocidos donde el repositorio siempre es "duenio/nombre" y lo que sigue
// (/tree/main, /blob/...) es una pagina dentro del repo
const OWNER_REPO_HOSTS = new Set(['github.com', 'bitbucket.org']);
// Se aceptan sin https:// adelante, como cuando se copia de la barra de direcciones
const KNOWN_HOSTS = ['github.com', 'gitlab.com', 'bitbucket.org'];

const SEGMENT = /^[A-Za-z0-9._-]+$/;
const HOST = /^[A-Za-z0-9.-]+(:\d{1,5})?$/;
const SSH_LINK = /^git@([A-Za-z0-9.-]+):(.+)$/;
// Cualquier cosa que parezca un link: protocolo://, protocolo:: de Git, git@ o un servidor conocido
const LOOKS_LIKE_LINK = /^(?:[a-z][a-z0-9+.-]*:\/\/|[a-z][a-z0-9+.-]*::|git@)/i;

// Para que el CLI decida si recibio un link o una carpeta
export function looksLikeRepoLink(text: string): boolean {
  const trimmed = text.trim();
  return LOOKS_LIKE_LINK.test(trimmed) || KNOWN_HOSTS.some((host) => trimmed.toLowerCase().startsWith(`${host}/`));
}

export function parseRepoLink(text: string): RepoLinkResult {
  let input = text.trim();
  if (KNOWN_HOSTS.some((host) => input.toLowerCase().startsWith(`${host}/`))) {
    input = `https://${input}`;
  }

  const ssh = SSH_LINK.exec(input);
  if (ssh) {
    return build('ssh', ssh[1]!, ssh[2]!);
  }

  if (!/^https?:\/\//i.test(input)) {
    return { ok: false, error: 'unsupported' };
  }
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, error: 'invalid' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'has-credentials' };
  }
  // http:// se pasa a https://: los servidores de Git lo aceptan y asi nada viaja sin cifrar
  return build('https', url.host, decodeURIComponent(url.pathname));
}

function build(kind: 'https' | 'ssh', rawHost: string, rawPath: string): RepoLinkResult {
  const host = rawHost.toLowerCase();
  if (!HOST.test(host)) {
    return { ok: false, error: 'invalid' };
  }

  let segments = rawPath.split('/').filter((part) => part !== '');
  if (OWNER_REPO_HOSTS.has(host)) {
    if (segments.length < 2) return { ok: false, error: 'incomplete' };
    segments = segments.slice(0, 2);
  } else {
    // En GitLab, /-/ separa el repositorio de sus paginas: gitlab.com/grupo/repo/-/tree/main
    const pagesStart = segments.indexOf('-');
    if (pagesStart !== -1) segments = segments.slice(0, pagesStart);
    if (segments.length < (host === 'gitlab.com' ? 2 : 1)) return { ok: false, error: 'incomplete' };
  }

  if (!segments.every((part) => SEGMENT.test(part) && part !== '.' && part !== '..')) {
    return { ok: false, error: 'invalid' };
  }

  const last = segments[segments.length - 1]!;
  const folderName = last.replace(/\.git$/i, '');
  if (folderName === '' || folderName === '.' || folderName === '..' || folderName.startsWith('-')) {
    return { ok: false, error: 'invalid' };
  }

  const path = segments.join('/');
  return {
    ok: true,
    link: {
      cloneUrl: kind === 'ssh' ? `git@${host}:${path}` : `https://${host}/${path}`,
      host,
      name: segments.map((part) => part.replace(/\.git$/i, '')).join('/'),
      folderName,
    },
  };
}

// Si dos links apuntan al mismo repositorio, aunque uno sea https y el otro SSH, o cambien las
// mayusculas (GitHub no distingue Facebook/React de facebook/react)
export function isSameRepo(a: RepoLink, b: RepoLink): boolean {
  return a.host === b.host && a.name.toLowerCase() === b.name.toLowerCase();
}

// Mensajes para la persona. Nunca incluyen el link original, por si traia un token.
export const REPO_LINK_ERRORS: Record<RepoLinkError, string> = {
  unsupported: 'Only https:// links (like https://github.com/owner/project) and SSH links (git@github.com:owner/project.git) are supported.',
  'has-credentials': 'The link has a user name, password or token in it. Remove it and try again: Git will ask for your login if it needs it.',
  incomplete: 'The link does not point to a repository. Copy the address of the project page, like https://github.com/owner/project',
  invalid: 'The link has characters that a repository name cannot have. Copy it again from the project page.',
};
