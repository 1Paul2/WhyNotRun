// Tests de la busqueda de variables de entorno en el codigo.

import { describe, expect, it } from 'vitest';
import { findEnvUsages } from '../src/core/env-usages.js';
import { scanProject } from '../src/core/scanner.js';
import { createEnvDetector } from '../src/detectors/env.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { createTempProject } from './helpers/temp-project.js';

describe('findEnvUsages', () => {
  it('finds process.env and import.meta.env in code files, sorted and without repeats', () => {
    const root = createTempProject({
      'server.js': 'const url = process.env.DATABASE_URL;\nconst port = process.env.PORT || 3000;',
      'src/App.tsx': 'fetch(import.meta.env.VITE_API_URL); console.log(process.env.DATABASE_URL)',
      'src/deep/nested/config.mjs': 'export default process.env.SECRET_KEY',
    });

    expect(findEnvUsages(root)).toEqual(['DATABASE_URL', 'PORT', 'SECRET_KEY', 'VITE_API_URL']);
  });

  it('skips node_modules, build folders and files that are not code', () => {
    const root = createTempProject({
      'node_modules/lib/index.js': 'process.env.FROM_LIBRARY',
      'dist/bundle.js': 'process.env.FROM_BUILD',
      '.next/server.js': 'process.env.FROM_NEXT_BUILD',
      'README.md': 'Set process.env.FROM_DOCS',
      'index.js': 'process.env.REAL_ONE',
    });

    expect(findEnvUsages(root)).toEqual(['REAL_ONE']);
  });

  it('skips test folders and test files', () => {
    const root = createTempProject({
      'tests/app.ts': 'process.env.IN_TESTS_FOLDER',
      'src/__tests__/a.js': 'process.env.IN_JEST_FOLDER',
      'src/utils.test.ts': 'process.env.IN_TEST_FILE',
      'src/utils.spec.jsx': 'process.env.IN_SPEC_FILE',
      'src/utils.ts': 'process.env.REAL_ONE',
    });

    expect(findEnvUsages(root)).toEqual(['REAL_ONE']);
  });

  it('ignores usages inside comments, but not code next to a URL', () => {
    const root = createTempProject({
      'index.js': [
        '// Example: process.env.IN_LINE_COMMENT',
        '/* process.env.IN_BLOCK',
        '   comment */',
        "const url = 'http://localhost'; const key = process.env.REAL_ONE; // process.env.AFTER_CODE",
      ].join('\n'),
    });

    expect(findEnvUsages(root)).toEqual(['REAL_ONE']);
  });

  it('returns an empty list for a folder without code', () => {
    expect(findEnvUsages(createTempProject())).toEqual([]);
  });
});

describe('env detector (variables used in code)', () => {
  function check(files: Record<string, string>, systemEnv: string[] = [], platform: NodeJS.Platform = 'linux') {
    return createEnvDetector(platform, systemEnv)(scanProject(createTempProject(files))) as Diagnostic[];
  }

  it('reports variables used in code that are defined nowhere', () => {
    const [result] = check({ 'index.js': 'process.env.STRIPE_KEY; process.env.NODE_ENV' });

    expect(result?.id).toBe('env.used-not-defined');
    expect(result?.severity).toBe('info');
    expect(result?.title).toBe('The code uses STRIPE_KEY, but it is not in any .env file');
  });

  it('does not report variables defined in .env, .env.example or the terminal', () => {
    const results = check(
      { 'index.js': 'process.env.A; process.env.B; process.env.C', '.env': 'A=1', '.env.example': 'A=\nB=' },
      ['C'],
    );

    expect(results.map((r) => r.id)).not.toContain('env.used-not-defined');
  });

  it('ignores built-in variables and npm_ variables', () => {
    const results = check({ 'index.js': 'process.env.NODE_ENV; import.meta.env.DEV; process.env.npm_package_version' });

    expect(results).toEqual([]);
  });

  it('compares names without caring about upper or lower case on Windows', () => {
    expect(check({ 'index.js': 'process.env.PATHEXT' }, ['PathExt'], 'win32')).toEqual([]);
    expect(check({ 'index.js': 'process.env.PATHEXT' }, ['PathExt'], 'linux')).toHaveLength(1);
  });
});
