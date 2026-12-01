// Tests de las variables de entorno: lectura de nombres y detector.

import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readEnvNames } from '../src/core/env-files.js';
import { scanProject } from '../src/core/scanner.js';
import { createEnvDetector } from '../src/detectors/env.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { createTempProject } from './helpers/temp-project.js';

function check(files: Record<string, string>, platform: NodeJS.Platform = 'win32') {
  return createEnvDetector(platform)(scanProject(createTempProject(files))) as Diagnostic[];
}

describe('readEnvNames', () => {
  it('reads only the names, in order, ignoring comments and blank lines', () => {
    const root = createTempProject({
      '.env': [
        '# base de datos',
        'DATABASE_URL=postgresql://user:pass@localhost/db',
        '',
        'export API_KEY="abc123"',
        '  PORT = 3000',
        'VITE_PUBLIC.NAME=x',
        'DATABASE_URL=repeated',
        'not a variable',
      ].join('\r\n'),
    });

    expect(readEnvNames(join(root, '.env'))).toEqual(['DATABASE_URL', 'API_KEY', 'PORT', 'VITE_PUBLIC.NAME']);
  });

  it('returns null when the file does not exist', () => {
    expect(readEnvNames(join(createTempProject(), '.env'))).toBeNull();
  });

  it('never keeps a value anywhere in the project context', () => {
    const root = createTempProject({ '.env': 'SECRET_TOKEN=super-secret-value-123', '.env.example': 'SECRET_TOKEN=' });

    expect(JSON.stringify(scanProject(root))).not.toContain('super-secret-value-123');
  });
});

describe('env detector', () => {
  it('says nothing when there is no example file', () => {
    expect(check({ '.env': 'A=1' })).toEqual([]);
  });

  it('warns when .env does not exist, with the command to copy the example', () => {
    const [windows] = check({ '.env.example': 'DATABASE_URL=\nPORT=3000' }, 'win32');
    const [linux] = check({ '.env.example': 'DATABASE_URL=' }, 'linux');

    expect(windows?.id).toBe('env.file-missing');
    expect(windows?.severity).toBe('warning');
    expect(windows?.commands).toEqual(['copy .env.example .env']);
    expect(linux?.commands).toEqual(['cp .env.example .env']);
  });

  it('names the single missing variable in the title', () => {
    const [result] = check({ '.env.example': 'DATABASE_URL=\nPORT=', '.env': 'PORT=3000' });

    expect(result?.title).toBe('.env is missing DATABASE_URL');
    expect(result?.evidence).toBe('Missing: DATABASE_URL');
  });

  it('counts several missing variables and shows at most 5 names', () => {
    const example = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => `${n}=`).join('\n');
    const [result] = check({ '.env.template': example, '.env': 'A=1' });

    expect(result?.title).toBe('.env is missing 6 variables');
    expect(result?.evidence).toBe('Missing: B, C, D, E, F and 1 more');
    expect(result?.explanation).toContain('.env.template');
  });

  it('accepts variables defined in .env.local too', () => {
    const results = check({ '.env.example': 'A=\nB=', '.env': 'A=1', '.env.local': 'B=2' });

    expect(results).toEqual([
      { id: 'env.complete', severity: 'ok', title: '.env or .env.local has every variable from .env.example (2 variables)' },
    ]);
  });
});
