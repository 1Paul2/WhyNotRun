// Tests de los pasos numerados para correr un proyecto recien descargado.

import { describe, expect, it } from 'vitest';
import { summarize } from '../src/core/diagnostics.js';
import { formatReport } from '../src/core/report.js';
import { buildSetupSteps } from '../src/core/setup-steps.js';
import type { Diagnostic } from '../src/types/diagnostic.js';

const nodeMismatch: Diagnostic = {
  id: 'node.version-mismatch',
  severity: 'error',
  title: 'Node.js 18.19.0, but the project needs >=20',
  solution: 'Install the right version:',
  commands: ['nvm install 20', 'nvm use 20'],
};
const noDeps: Diagnostic = {
  id: 'dependencies.not-installed',
  severity: 'error',
  title: 'Dependencies are not installed',
  solution: 'Install them with npm:',
  commands: ['npm install'],
};
const envMissing: Diagnostic = {
  id: 'env.variables-missing',
  severity: 'warning',
  title: '.env is missing 2 variables',
  solution: 'Add them to .env.',
};
const gitIdentity: Diagnostic = {
  id: 'git.identity-missing',
  severity: 'warning',
  title: "Git doesn't know who you are",
  commands: ['git config --global user.name "Your Name"'],
};
const start: Diagnostic = {
  id: 'scripts.start',
  severity: 'info',
  title: 'How to start the app',
  evidence: 'This is a Vite project. It usually opens at http://localhost:5173',
  commands: ['npm run dev'],
};
const ok: Diagnostic = { id: 'git.version', severity: 'ok', title: 'Git 2.54.0' };

describe('buildSetupSteps', () => {
  it('goes into the folder, fixes each problem in order, and ends by starting the app', () => {
    const steps = buildSetupSteps([ok, nodeMismatch, noDeps, envMissing, start], 'my-app');

    expect(steps).toEqual([
      { title: 'Go into the project folder', commands: ['cd my-app'] },
      { title: 'Node.js 18.19.0, but the project needs >=20', commands: ['nvm install 20', 'nvm use 20'] },
      { title: 'Dependencies are not installed', commands: ['npm install'] },
      { title: '.env is missing 2 variables', commands: [], note: 'Add them to .env.' },
      { title: 'Start the app', commands: ['npm run dev'], note: 'This is a Vite project. It usually opens at http://localhost:5173' },
    ]);
  });

  it('leaves out problems that do not stop the project from running', () => {
    const steps = buildSetupSteps([gitIdentity, noDeps]);

    expect(steps.map((s) => s.title)).toEqual(['Dependencies are not installed']);
  });

  it('quotes a folder with spaces in the cd', () => {
    expect(buildSetupSteps([], 'my projects/app')[0]?.commands).toEqual(['cd "my projects/app"']);
  });

  it('points to the README when there is no start script', () => {
    const noStart: Diagnostic = {
      id: 'scripts.no-start',
      severity: 'info',
      title: 'No start script found',
      solution: 'Check the README for how to start it.',
    };

    expect(buildSetupSteps([noStart]).at(-1)).toEqual({
      title: 'Start the app',
      note: 'Check the README for how to start it.',
      commands: [],
    });
  });
});

describe('report with steps', () => {
  it('shows the numbered steps before the summary, and nothing when there are none', () => {
    const diagnostics = [noDeps, start];
    const run = { diagnostics, summary: summarize(diagnostics) };

    const withSteps = formatReport('/x/my-app', run, { color: false, steps: buildSetupSteps(diagnostics, 'my-app') });
    expect(withSteps).toContain(
      [
        '▶ To run this project:',
        '  1. Go into the project folder',
        '     cd my-app',
        '  2. Dependencies are not installed',
        '     npm install',
        '  3. Start the app',
        '     npm run dev',
        '     This is a Vite project. It usually opens at http://localhost:5173',
        '',
        '1 error. Fix it and run: whynotrun verify',
      ].join('\n'),
    );

    expect(formatReport('/x/my-app', run, { color: false })).not.toContain('To run this project');
  });
});
