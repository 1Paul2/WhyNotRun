// Detector de puertos: revisa que el puerto donde va a abrir la app este libre.
// Si otro programa lo ocupa (muchas veces, una copia vieja de la misma app que quedo abierta),
// la app falla con EADDRINUSE o arranca en otro puerto sin que la persona lo note.

import { FRAMEWORKS } from '../core/frameworks.js';
import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';
import { isPortInUse, type PortChecker } from '../utils/port.js';

interface PortToCheck {
  port: number;
  source: string; // de donde sale, para mostrarlo: 'PORT in .env' o "Vite's default port"
}

export function createPortsDetector(
  isInUse: PortChecker = isPortInUse,
  platform: NodeJS.Platform = process.platform,
): Detector {
  return async function portsDetector(ctx: ProjectContext): Promise<Diagnostic[]> {
    const results: Diagnostic[] = [];
    for (const { port, source } of portsToCheck(ctx)) {
      results.push((await isInUse(port)) ? portBusy(port, source, platform) : portFree(port, source));
    }
    return results;
  };
}

// El detector listo para usar, con la revision real de puertos
export const portsDetector = createPortsDetector();

function portsToCheck(ctx: ProjectContext): PortToCheck[] {
  const list: PortToCheck[] = [];
  const add = (port: number, source: string) => {
    if (!list.some((p) => p.port === port)) list.push({ port, source });
  };

  if (ctx.envPort !== null) {
    add(ctx.envPort, 'PORT in .env');
  }
  for (const id of ctx.frameworks) {
    const { name, defaultPort } = FRAMEWORKS[id];
    // Next.js usa PORT si esta definido; Vite usa su propio puerto aunque exista PORT
    if (defaultPort === null || (id === 'nextjs' && ctx.envPort !== null)) continue;
    add(defaultPort, `${name}'s default port`);
  }
  return list;
}

function portFree(port: number, source: string): Diagnostic {
  return { id: 'ports.free', severity: 'ok', title: `Port ${port} is free (${source})` };
}

function portBusy(port: number, source: string, platform: NodeJS.Platform): Diagnostic {
  const windows = platform === 'win32';
  return {
    id: 'ports.in-use',
    severity: 'warning',
    title: `Port ${port} is already in use`,
    evidence: `Something is already listening on port ${port} (${source})`,
    explanation:
      'Another program is using it, often a copy of this same app that is still running in another terminal. The app may fail with EADDRINUSE or open on a different port.',
    solution: windows
      ? 'If it is this app in another terminal, use that one. If not, find the program (the last number in the line is its PID) and close it:'
      : 'If it is this app in another terminal, use that one. If not, find the program (see the PID column) and close it:',
    commands: windows
      ? [`netstat -ano | findstr :${port}`, 'taskkill /PID <PID> /F']
      : [`lsof -i :${port}`, 'kill <PID>'],
  };
}
