// Tests del detector de Node. Simulan distintas versiones de Node instaladas
// (con createNodeDetector) sin tocar el Node real de la maquina.

import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { createNodeDetector } from '../src/detectors/node.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { createTempProject } from './helpers/temp-project.js';

// Arma un proyecto temporal y corre el detector simulando la version y el sistema indicados
// (`as Diagnostic[]`: un Detector puede devolver una Promise, pero el de Node responde al instante)
function check(files: Record<string, string>, version = 'v24.19.0', platform: NodeJS.Platform = 'win32') {
  const ctx = scanProject(createTempProject(files));
  return createNodeDetector(version, platform)(ctx) as Diagnostic[];
}

const engines = (node: string) => ({ 'package.json': JSON.stringify({ engines: { node } }) });

describe('node detector', () => {
  it('shows the Node.js version when the project asks for nothing', () => {
    expect(check({})).toEqual([{ id: 'node.version', severity: 'ok', title: 'Node.js 24.19.0' }]);
  });

  it('passes when the version matches engines.node', () => {
    const results = check(engines('>=22.12'));

    expect(results).toHaveLength(1);
    expect(results[0]?.severity).toBe('ok');
  });

  it('reports an error when engines.node is not met, with the commands to fix it', () => {
    const [result] = check(engines('>=22.12'), 'v20.11.0');

    expect(result?.id).toBe('node.version-mismatch');
    expect(result?.severity).toBe('error');
    expect(result?.evidence).toBe('You have 20.11.0\npackage.json (engines.node) asks for >=22.12');
    expect(result?.commands).toEqual(['nvm install 22', 'nvm use 22']);
  });

  it('suggests the exact version when the latest of that major would not fit', () => {
    const [result] = check(engines('>=18 <18.5'));

    expect(result?.commands).toEqual(['nvm install 18.0.0', 'nvm use 18.0.0']);
  });

  it('gives no commands when the range does not point to a version', () => {
    const [result] = check(engines('<22.5'));

    expect(result?.severity).toBe('error');
    expect(result?.commands).toBeUndefined();
    expect(result?.solution).toContain('<22.5');
  });

  it('only warns when the version differs from .nvmrc (a recommendation, not a requirement)', () => {
    const [result] = check({ '.nvmrc': '22\n' });

    expect(result?.severity).toBe('warning');
    expect(result?.evidence).toBe('You have 24.19.0\n.nvmrc asks for 22');
    expect(result?.commands).toEqual(['nvm install 22', 'nvm use 22']);
  });

  it('lists every source that does not match in a single result', () => {
    const results = check({ '.nvmrc': '22', ...engines('>=22 <23') });

    expect(results).toHaveLength(1);
    expect(results[0]?.severity).toBe('error'); // engines es un requisito, asi que manda el error
    expect(results[0]?.evidence).toContain('.nvmrc asks for 22');
    expect(results[0]?.evidence).toContain('package.json (engines.node) asks for >=22 <23');
  });

  it('says it cannot check names like lts/* instead of guessing', () => {
    const results = check({ '.nvmrc': 'lts/*' });

    expect(results.map((r) => r.severity)).toEqual(['ok', 'info']);
    expect(results[1]?.id).toBe('node.version-unknown');
    expect(results[1]?.evidence).toBe('.nvmrc says "lts/*"');
  });

  it('suggests winget on Windows and the nvm website on macOS and Linux', () => {
    const [windows] = check(engines('>=26'), 'v24.19.0', 'win32');
    const [linux] = check(engines('>=26'), 'v24.19.0', 'linux');

    expect(windows?.solution).toContain('winget install nvm-windows');
    expect(linux?.solution).toContain('https://github.com/nvm-sh/nvm');
    expect(linux?.solution).not.toContain('winget');
  });
});
