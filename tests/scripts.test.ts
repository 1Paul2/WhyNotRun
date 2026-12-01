// Tests del detector de scripts (como arrancar el proyecto).

import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { scriptsDetector } from '../src/detectors/scripts.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { createTempProject } from './helpers/temp-project.js';

function check(packageJson: object, extraFiles: Record<string, string> = {}) {
  const root = createTempProject({ 'package.json': JSON.stringify(packageJson), ...extraFiles });
  return scriptsDetector(scanProject(root)) as Diagnostic[];
}

const viteReact = { dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^7.0.0' } };

describe('scripts detector', () => {
  it('shows how to start the app and where it opens', () => {
    const [result] = check({ scripts: { dev: 'vite', build: 'vite build' }, ...viteReact });

    expect(result).toEqual({
      id: 'scripts.start',
      severity: 'info',
      title: 'How to start the app',
      explanation: 'This is a React + Vite project. It usually opens at http://localhost:5173',
      solution: 'Run:',
      commands: ['npm run dev'],
    });
  });

  it('prefers dev over start, and uses start when there is no dev', () => {
    expect(check({ scripts: { dev: 'x', start: 'y' } })[0]?.commands).toEqual(['npm run dev']);
    expect(check({ scripts: { start: 'node index.js' } })[0]?.commands).toEqual(['npm start']);
  });

  it('writes the command the way each package manager expects', () => {
    const scripts = { dev: 'x' };

    expect(check({ scripts }, { 'pnpm-lock.yaml': '' })[0]?.commands).toEqual(['pnpm dev']);
    expect(check({ scripts }, { 'yarn.lock': '' })[0]?.commands).toEqual(['yarn dev']);
    expect(check({ scripts }, { 'bun.lock': '' })[0]?.commands).toEqual(['bun run dev']);
    expect(check({ scripts: { start: 'x' } }, { 'yarn.lock': '' })[0]?.commands).toEqual(['yarn start']);
  });

  it('mentions the Next.js port', () => {
    const [result] = check({ scripts: { dev: 'next dev' }, dependencies: { next: '15.0.0' } });

    expect(result?.explanation).toContain('http://localhost:3000');
  });

  it('suggests the framework command when there is no dev or start script', () => {
    const [result] = check({ scripts: { build: 'vite build', 'test:watch': 'vitest' }, ...viteReact });

    expect(result?.id).toBe('scripts.no-start');
    expect(result?.evidence).toBe('Scripts in package.json: build, test:watch');
    expect(result?.commands).toEqual(['npx vite']);
  });

  it('points to the main file for Express and to the README when it knows nothing', () => {
    const [express] = check({ dependencies: { express: '^5.0.0' } });
    const [unknown] = check({ name: 'plain' });

    expect(express?.solution).toContain('node index.js');
    expect(express?.commands).toBeUndefined();
    expect(unknown?.solution).toBe('Check the README for how to start it.');
    expect(unknown?.evidence).toBe('package.json has no scripts');
  });

  it('never shows script names that look strange, and never what the scripts run', () => {
    const [result] = check({
      scripts: { build: 'echo SECRET_COMMAND', '\u001b[31mevil': 'x', 'has space': 'y' },
    });

    expect(result?.evidence).toBe('Scripts in package.json: build');
    expect(JSON.stringify(result)).not.toContain('SECRET_COMMAND');
  });

  it('says nothing without a valid package.json', () => {
    expect(scriptsDetector(scanProject(createTempProject({})))).toEqual([]);
  });
});
