// Tests de las reglas de .gitignore y del aviso de .env sin proteger.

import { describe, expect, it } from 'vitest';
import { scanProject } from '../src/core/scanner.js';
import { createEnvDetector } from '../src/detectors/env.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { isIgnored } from '../src/utils/gitignore.js';
import { createTempProject } from './helpers/temp-project.js';

describe('isIgnored', () => {
  it('matches exact names, names from the root and wildcards', () => {
    expect(isIgnored('.env', ['.env'])).toBe(true);
    expect(isIgnored('.env', ['/.env'])).toBe(true);
    expect(isIgnored('.env.local', ['.env*'])).toBe(true);
    expect(isIgnored('.env.local', ['*.local'])).toBe(true); // regla que trae Vite por defecto
    expect(isIgnored('.env', ['*.env'])).toBe(true); // '*' tambien puede ser texto vacio
  });

  it('does not match other names', () => {
    expect(isIgnored('.env', ['node_modules', 'dist', '.envrc'])).toBe(false);
    expect(isIgnored('.env', [])).toBe(false);
  });

  it('ignores comments, folder-only rules and rules for subfolders', () => {
    expect(isIgnored('.env', ['# .env'])).toBe(false);
    expect(isIgnored('.env', ['.env/'])).toBe(false);
    expect(isIgnored('.env', ['config/.env'])).toBe(false);
  });

  it('lets a later "!" rule include the file again', () => {
    expect(isIgnored('.env.example', ['.env*', '!.env.example'])).toBe(false);
    expect(isIgnored('.env', ['.env*', '!.env.example'])).toBe(true);
  });
});

describe('env detector (.gitignore)', () => {
  function check(files: Record<string, string>) {
    return createEnvDetector('win32')(scanProject(createTempProject(files))) as Diagnostic[];
  }

  it('warns when .env is not ignored in a Git repository', () => {
    const [result] = check({ '.git/HEAD': '', '.env': 'A=1', '.gitignore': 'node_modules\r\n' });

    expect(result?.id).toBe('env.not-ignored');
    expect(result?.severity).toBe('warning');
    expect(result?.title).toBe('.env is not in .gitignore');
    expect(result?.solution).toContain('\n.env');
  });

  it('lists every unprotected file, even when there is no .gitignore', () => {
    const [result] = check({ '.git/HEAD': '', '.env': 'A=1', '.env.local': 'B=2' });

    expect(result?.title).toBe('.env, .env.local are not in .gitignore');
  });

  it('says nothing when the files are ignored', () => {
    expect(check({ '.git/HEAD': '', '.env': 'A=1', '.env.local': 'B=2', '.gitignore': '.env\n*.local' })).toEqual([]);
  });

  it('says nothing outside a Git repository', () => {
    expect(check({ '.env': 'A=1' })).toEqual([]);
  });

  it('shows the .gitignore warning before the comparison with the example', () => {
    const results = check({ '.git/HEAD': '', '.env': 'A=1', '.env.example': 'A=\nB=' });

    expect(results.map((r) => r.id)).toEqual(['env.not-ignored', 'env.variables-missing']);
  });
});
