// Detector de Docker: solo revisa algo si el proyecto tiene archivos de Docker (Dockerfile o compose).
// Comprueba dos cosas:
// - que Docker este instalado (`docker --version`)
// - que el "motor" de Docker este corriendo (`docker info`). Docker Desktop puede estar instalado
//   pero cerrado, y entonces todo falla con "Cannot connect to the Docker daemon".

import { homedir } from 'node:os';
import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';
import { runCommand, type CommandRunner } from '../utils/run.js';

// Desde la carpeta personal: Docker no necesita nada de la carpeta del proyecto para responder esto
const QUERY_OPTIONS = { cwd: homedir() };

// `docker info` puede tardar si el motor esta arrancando: le damos un poco mas de tiempo
const INFO_TIMEOUT_MS = 15_000;

export function createDockerDetector(
  run: CommandRunner = runCommand,
  platform: NodeJS.Platform = process.platform,
): Detector {
  return function dockerDetector(ctx: ProjectContext): Diagnostic[] {
    if (ctx.dockerFiles.length === 0) {
      return []; // el proyecto no usa Docker
    }
    const found = `This project has ${ctx.dockerFiles.join(', ')}`;

    const version = run('docker', ['--version'], QUERY_OPTIONS);
    if (version.notFound) {
      return [notInstalled(found, platform)];
    }

    // 'Docker version 29.9.2, build a82e528' → '29.9.2'
    const number = version.stdout.match(/\d+\.\d+\.\d+/)?.[0];
    const info = run('docker', ['info'], { ...QUERY_OPTIONS, timeoutMs: INFO_TIMEOUT_MS });
    if (!info.ok) {
      return [notRunning(found, platform)];
    }

    return [{ id: 'docker.running', severity: 'ok', title: number ? `Docker ${number} (running)` : 'Docker is running' }];
  };
}

// El detector listo para usar, con los comandos reales
export const dockerDetector = createDockerDetector();

function notInstalled(found: string, platform: NodeJS.Platform): Diagnostic {
  const base = {
    id: 'docker.not-installed',
    severity: 'warning' as const,
    title: 'Docker is not installed',
    evidence: found,
    explanation:
      'The project includes Docker files. You may not need Docker to run it, but if the README uses docker or docker compose commands, they will not work.',
  };

  if (platform === 'win32') {
    return { ...base, solution: 'Install Docker Desktop, then restart your computer:', commands: ['winget install Docker.DockerDesktop'] };
  }
  if (platform === 'darwin') {
    return { ...base, solution: 'Install Docker Desktop:', commands: ['brew install --cask docker'] };
  }
  return { ...base, solution: 'Install Docker Engine following the guide for your Linux distribution: https://docs.docker.com/engine/install/' };
}

function notRunning(found: string, platform: NodeJS.Platform): Diagnostic {
  const desktop = platform === 'win32' || platform === 'darwin';
  return {
    id: 'docker.not-running',
    severity: 'warning',
    title: 'Docker is installed but not running',
    evidence: found,
    explanation:
      'Docker commands will fail with "Cannot connect to the Docker daemon" until Docker is started.',
    solution: desktop
      ? 'Open Docker Desktop and wait until it says "Engine running". Then check again.'
      : 'Start the Docker service:',
    commands: desktop ? undefined : ['sudo systemctl start docker'],
  };
}
