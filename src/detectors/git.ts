// Detector de Git: revisa que Git este instalado, si la carpeta es un repositorio
// y si Git sabe quien sos (user.name y user.email), que hace falta para guardar cambios (commits).

import type { Detector, Diagnostic } from '../types/diagnostic.js';
import type { ProjectContext } from '../types/project-context.js';
import { runCommand, type CommandRunner, type RunResult } from '../utils/run.js';

export function createGitDetector(
  run: CommandRunner = runCommand,
  platform: NodeJS.Platform = process.platform,
): Detector {
  return function gitDetector(ctx: ProjectContext): Diagnostic[] {
    const version = run('git', ['--version']);

    if (version.notFound) {
      // Sin Git no tiene sentido seguir revisando lo demas
      return [gitNotInstalled(platform)];
    }

    const results: Diagnostic[] = [gitVersion(version)];
    if (!ctx.hasGit) {
      results.push(notARepository());
    }
    results.push(gitIdentity(run, ctx.rootPath));
    return results;
  };
}

// El detector listo para usar, con los comandos reales
export const gitDetector = createGitDetector();

// Exportada para reusar los comandos de instalacion cuando hace falta Git para descargar un repo
export function gitNotInstalled(platform: NodeJS.Platform): Diagnostic {
  const install: Record<string, string> = {
    win32: 'winget install Git.Git',
    darwin: 'brew install git',
    linux: 'sudo apt install git',
  };
  const command = install[platform] ?? install.linux!;
  const note = platform === 'linux' ? ' (on Ubuntu or Debian; other systems use their own package manager)' : '';

  return {
    id: 'git.not-installed',
    severity: 'warning',
    title: 'Git is not installed',
    explanation:
      'Git keeps track of changes in a project. Without it you cannot download updates, save your work as commits, or install dependencies that come from Git.',
    solution: `Install it${note}, then open a new terminal:`,
    commands: [command],
  };
}

function gitVersion(version: RunResult): Diagnostic {
  // `git --version` responde algo como 'git version 2.54.0.windows.1': nos quedamos con 2.54.0
  const number = version.stdout.match(/\d+\.\d+\.\d+/)?.[0];
  return { id: 'git.version', severity: 'ok', title: number ? `Git ${number}` : 'Git is installed' };
}

function notARepository(): Diagnostic {
  return {
    id: 'git.not-a-repository',
    severity: 'info',
    title: 'This folder is not a Git repository',
    explanation:
      'Changes here are not being tracked. This is common if the project was downloaded as a ZIP file: it runs fine, but you cannot pull updates.',
    solution: 'If you want updates, clone the project instead of downloading it (use the URL from its page):',
    commands: ['git clone <project-url>'],
  };
}

// Correccion - Poll: el aviso "Couldn't read your Git settings" no explicaba que habia pasado
function gitIdentity(run: CommandRunner, projectPath: string): Diagnostic {
  // Se ejecuta dentro de la carpeta del proyecto, asi cuenta tanto la configuracion global
  // como la que el repositorio pueda tener solo para el.
  // `git config <clave>` termina con 0 si la clave existe, y con 1 si no esta configurada.
  const name = run('git', ['config', 'user.name'], { cwd: projectPath });
  const email = run('git', ['config', 'user.email'], { cwd: projectPath });

  const couldNotRead = [name, email].some((r) => r.exitCode !== 0 && r.exitCode !== 1);
  if (couldNotRead) {
    return {
      id: 'git.identity-unknown',
      severity: 'info',
      title: "Couldn't read your Git settings",
      explanation: 'Git gave an unexpected answer when asked for your name and email, so whynotrun cannot tell if they are set.',
      solution: 'Run this to see what Git says:',
      commands: ['git config user.name'],
    };
  }

  // A proposito NO mostramos el nombre ni el email: son datos personales y el reporte
  // se puede compartir (por ejemplo, la salida --json en la integracion continua).
  const commands: string[] = [];
  if (name.exitCode !== 0 || name.stdout === '') {
    commands.push('git config --global user.name "Your Name"');
  }
  if (email.exitCode !== 0 || email.stdout === '') {
    commands.push('git config --global user.email "you@example.com"');
  }

  if (commands.length === 0) {
    return { id: 'git.identity', severity: 'ok', title: 'Git knows who you are (user.name and user.email)' };
  }

  return {
    id: 'git.identity-missing',
    severity: 'warning',
    title: "Git doesn't know who you are",
    explanation:
      'Git needs your name and email to save changes. Without them, "git commit" fails with "Please tell me who you are".',
    solution: 'Set them once for your whole computer (use your own name and email):',
    commands,
  };
}
