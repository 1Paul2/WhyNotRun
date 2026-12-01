// Catalogo de errores comunes de la terminal y su explicacion en lenguaje simple.
// Lo usa `whynotrun explain "<error>"`: la persona pega un error y le decimos que significa.
//
// Seguridad: el texto pegado no es confiable y puede tener secretos (ej: una URL de base de datos con
// contrasena). Por eso NUNCA repetimos el texto: solo extraemos piezas chicas con un formato estricto
// (un numero de puerto, un nombre de modulo, el nombre de un comando) y las validamos antes de usarlas.

import type { Diagnostic } from '../types/diagnostic.js';

interface ErrorPattern {
  id: string;
  match: RegExp;
  explain: (match: RegExpMatchArray, platform: NodeJS.Platform) => Omit<Diagnostic, 'id' | 'severity'>;
}

// Formatos permitidos para las piezas que si mostramos
const SAFE_PORT = /^\d{1,5}$/;
const SAFE_NAME = /^[@\w./-]{1,80}$/; // nombres de modulos y comandos: react, @types/node, ./utils
const SAFE_HOST = /^[\w.-]{1,100}$/; // nombres de servidores: db.example.com

const safe = (value: string | undefined, format: RegExp) => (value && format.test(value) ? value : undefined);

// Programas conocidos que suelen escuchar en ciertos puertos (para ECONNREFUSED)
const KNOWN_SERVICES: Record<string, string> = {
  '5432': 'PostgreSQL',
  '3306': 'MySQL',
  '27017': 'MongoDB',
  '6379': 'Redis',
  '1433': 'SQL Server',
};

const PATTERNS: ErrorPattern[] = [
  {
    id: 'explain.port-in-use',
    match: /EADDRINUSE[^\n]*?:(\d{1,5})\b/,
    explain: (m, platform) => {
      const port = safe(m[1], SAFE_PORT) ?? '<PORT>';
      return {
        title: `Port ${port} is already in use (EADDRINUSE)`,
        explanation:
          'The app tried to open a port that another program is already using. Often it is a copy of the same app still running in another terminal.',
        solution: 'Close the other program, or use a different port. To find the program:',
        commands:
          platform === 'win32'
            ? [`netstat -ano | findstr :${port}`, 'taskkill /PID <PID> /F']
            : [`lsof -i :${port}`, 'kill <PID>'],
      };
    },
  },
  {
    id: 'explain.connection-refused',
    match: /ECONNREFUSED[^\n]*?:(\d{1,5})\b/,
    explain: (m) => {
      const port = safe(m[1], SAFE_PORT);
      const service = port ? KNOWN_SERVICES[port] : undefined;
      return {
        title: `Connection refused${port ? ` on port ${port}` : ''} (ECONNREFUSED)`,
        explanation: service
          ? `The app tried to connect to ${service}, but nothing is answering on port ${port}. ${service} is probably not running.`
          : 'The app tried to connect to another program (a database, an API...), but nothing is answering on that port.',
        solution: service
          ? `Start ${service} (or its Docker container) and try again. Check that the port in your .env matches.`
          : 'Start the program it connects to, and check that the host and port in your .env are correct.',
      };
    },
  },
  {
    id: 'explain.module-not-found',
    match: /Cannot find (?:module|package) '([^']+)'/,
    explain: (m) => {
      const name = safe(m[1], SAFE_NAME);
      const isLocalFile = name?.startsWith('.') || name?.startsWith('/');
      if (isLocalFile) {
        return {
          title: `A file of the project was not found: ${name}`,
          explanation:
            'The code imports a file that does not exist at that path. Common causes: a typo, a different upper/lower case (Windows ignores it, Linux does not), or a missing file extension.',
          solution: 'Check that the file exists with exactly that name and path.',
        };
      }
      return {
        title: `A library is missing${name ? `: ${name}` : ''} (MODULE_NOT_FOUND)`,
        explanation: 'The code uses a library that is not installed in node_modules.',
        solution: 'Install the dependencies. If it still fails, the library may be missing from package.json:',
        commands: name ? ['npm install', `npm install ${name}`] : ['npm install'],
      };
    },
  },
  {
    id: 'explain.command-not-found',
    // cmd: "'x' is not recognized as an internal or external command" (tambien en espanol)
    // PowerShell: "The term 'x' is not recognized" / "El termino 'x' no se reconoce"
    // bash: "bash: x: command not found" / zsh: "zsh: command not found: x"
    // (en el de bash, "(?!:)" evita confundir el de zsh, donde despues de "command not found" sigue ": x")
    match:
      /['"]?([\w.-]+)['"]? (?:is not recognized as an internal or external command|no se reconoce como un comando interno o externo)|(?:The term|El t[ée]rmino) '([\w.-]+)' (?:is not recognized|no se reconoce)|([\w.-]+): command not found(?!:)|command not found: ([\w.-]+)/i,
    explain: (m) => {
      const command = safe(m[1] ?? m[2] ?? m[3] ?? m[4], SAFE_NAME);
      const tool = command?.replace(/\.(exe|cmd)$/i, '').toLowerCase();

      if (tool === 'node' || tool === 'npm' || tool === 'npx') {
        return {
          // Correccion - Poll: decia "not in the PATH" (jerga); ahora lo dice en palabras simples
          title: `${tool} is not installed, or the terminal cannot find it`,
          explanation: 'The terminal cannot find Node.js. npm and npx come with it.',
          solution: 'Install Node.js from https://nodejs.org (the LTS version), then close and open the terminal again.',
        };
      }
      if (tool === 'git') {
        return {
          title: 'git is not installed, or the terminal cannot find it',
          explanation: 'The terminal cannot find Git.',
          solution: 'Install Git, then close and open the terminal again. On Windows: winget install Git.Git',
        };
      }
      if (tool === 'pnpm' || tool === 'yarn') {
        return {
          title: `${tool} is not installed`,
          explanation: `The terminal cannot find ${tool}.`,
          solution: 'Turn on Corepack, which comes with Node.js and installs it for you:',
          commands: ['corepack enable'],
        };
      }
      return {
        title: `The terminal cannot find the command${command ? ` "${command}"` : ''}`,
        explanation:
          'It is not installed, or it is a tool of the project (like vite or next) that only exists inside node_modules.',
        solution:
          'If it is a project tool, install the dependencies and run it through a script (npm run dev) or with npx:',
        commands: ['npm install', ...(command ? [`npx ${command}`] : [])],
      };
    },
  },
  {
    id: 'explain.require-esm',
    match: /ERR_REQUIRE_ESM/,
    explain: () => ({
      // Correccion - Poll: el titulo hablaba de "ES module" (jerga); ahora dice que pasa
      title: 'A library only works with import, not require() (ERR_REQUIRE_ESM)',
      explanation:
        'The code uses require() to load a library that only works with import. Many libraries (like chalk 5 or node-fetch 3) changed to this newer format.',
      solution:
        'Use import instead of require (and "type": "module" in package.json), or install the last version of the library that still supported require().',
    }),
  },
  {
    id: 'explain.permission-denied',
    match: /EACCES/,
    explain: () => ({
      title: 'Permission denied (EACCES)',
      explanation:
        'The system did not let the program do something: usually write to a protected folder (like a global npm install) or open a port below 1024.',
      solution:
        'Do not use sudo with npm. Use a port above 1024 (like 3000), and for global installs use nvm, which installs Node.js in your user folder.',
    }),
  },
  {
    id: 'explain.host-not-found',
    match: /ENOTFOUND\s+([\w.-]+)/,
    explain: (m) => {
      const host = safe(m[1], SAFE_HOST);
      return {
        title: `Server not found${host ? `: ${host}` : ''} (ENOTFOUND)`,
        explanation: 'The name of the server could not be found. There may be no internet connection, or the address is misspelled.',
        solution: 'Check your internet connection and the address (often in .env). If you use a VPN or proxy, check it too.',
      };
    },
  },
  {
    id: 'explain.docker-not-running',
    match: /Cannot connect to the Docker daemon|docker daemon is not running|error during connect/i,
    explain: (_m, platform) => ({
      title: 'Docker is not running',
      explanation: 'Docker is installed, but its engine is not started.',
      solution:
        platform === 'linux'
          ? 'Start the Docker service:'
          : 'Open Docker Desktop and wait until it says "Engine running". Then try again.',
      commands: platform === 'linux' ? ['sudo systemctl start docker'] : undefined,
    }),
  },
  {
    id: 'explain.openssl-legacy',
    match: /ERR_OSSL_EVP_UNSUPPORTED/,
    explain: (_m, platform) => ({
      title: 'Old build tools with a new Node.js (ERR_OSSL_EVP_UNSUPPORTED)',
      explanation:
        'The project uses an old version of webpack (for example, react-scripts 4) that does not work with Node.js 17 or newer.',
      solution:
        'Best fix: update the build tools (for example, react-scripts 5). Quick fix: use Node.js 16 with nvm, or allow the old encryption for this terminal:',
      commands: [
        platform === 'win32'
          ? '$env:NODE_OPTIONS="--openssl-legacy-provider"'
          : 'export NODE_OPTIONS=--openssl-legacy-provider',
      ],
    }),
  },
];

// Devuelve una explicacion por cada error conocido que aparezca en el texto (puede haber varios).
// Si no reconoce ninguno, devuelve una lista vacia.
export function explainError(text: string, platform: NodeJS.Platform = process.platform): Diagnostic[] {
  const results: Diagnostic[] = [];
  for (const pattern of PATTERNS) {
    const match = text.match(pattern.match);
    if (match) {
      results.push({ id: pattern.id, severity: 'error', ...pattern.explain(match, platform) });
    }
  }
  return results;
}
