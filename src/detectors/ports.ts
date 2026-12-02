// Detector de puertos: revisa que el puerto donde va a abrir la app este libre.
// Si otro programa lo ocupa (muchas veces, una copia vieja de la misma app que quedo abierta),
// la app falla con EADDRINUSE o arranca en otro puerto sin que la persona lo note.

import { FRAMEWORKS } from '../shared/frameworks.js';
import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';
import { isPortInUse, type PortChecker } from '../utils/port.js';
import { runCommand, type CommandRunner } from '../utils/run.js';
import { findPortOwner, type PortOwner } from '../utils/windows-processes.js';

// PIDs de Windows mismo (0 = proceso inactivo, 4 = System). Nunca sugerimos cerrarlos.
const MAX_SYSTEM_PID = 4;

interface PortToCheck {
  port: number;
  source: string; // de donde sale, para mostrarlo: 'PORT in .env' o "Vite's default port"
}

export function createPortsDetector(
  isInUse: PortChecker = isPortInUse,
  platform: NodeJS.Platform = process.platform,
  run: CommandRunner = runCommand,
): Detector {
  return async function portsDetector(ctx: ProjectContext): Promise<Diagnostic[]> {
    const results: Diagnostic[] = [];
    for (const { port, source } of portsToCheck(ctx)) {
      if (!(await isInUse(port))) {
        results.push(portFree(port, source));
        continue;
      }
      // En Windows intentamos averiguar que programa es, para dar el comando exacto
      const owner = platform === 'win32' ? findPortOwner(port, run) : null;
      results.push(owner ? portBusyByKnownProgram(port, source, owner) : portBusy(port, source, platform));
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

// Windows, cuando sabemos que programa ocupa el puerto: comando exacto, sin <PID> para reemplazar
function portBusyByKnownProgram(port: number, source: string, owner: PortOwner): Diagnostic {
  const program = owner.name ? `${owner.name} (PID ${owner.pid})` : `the program with PID ${owner.pid}`;
  const base = {
    id: 'ports.in-use',
    severity: 'warning' as const,
    title: `Port ${port} is already in use`,
    evidence: `Port ${port} (${source}) is used by ${program}`,
  };

  if (owner.pid <= MAX_SYSTEM_PID) {
    return {
      ...base,
      explanation: 'Windows itself is using this port, so it should not be closed.',
      solution: `Use another port for the app. For example, add PORT=${port + 1} to .env (if the app reads PORT) or change it in its settings.`,
    };
  }

  return {
    ...base,
    explanation:
      'Often it is a copy of this same app that is still running in another terminal. The app may fail with EADDRINUSE or open on a different port.',
    solution: 'If it is this app in another terminal, use that one. If not, close the program with:',
    commands: [`taskkill /PID ${owner.pid} /F`],
  };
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
