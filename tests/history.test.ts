// Tests del historial que usa `whynotrun verify`.

import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compareRuns, historyDir, loadPreviousRun, saveRun, type SavedRun } from '../src/core/history.js';
import { formatChanges } from '../src/core/report.js';
import type { Diagnostic } from '../src/types/diagnostic.js';
import { createTempProject } from './helpers/temp-project.js';

const deps: Diagnostic = { id: 'dependencies.not-installed', severity: 'error', title: 'Dependencies are not installed' };
const port3000: Diagnostic = { id: 'ports.in-use', severity: 'warning', title: 'Port 3000 is already in use' };
const port5173: Diagnostic = { id: 'ports.in-use', severity: 'warning', title: 'Port 5173 is already in use' };
const nodeOk: Diagnostic = { id: 'node.version', severity: 'ok', title: 'Node.js 24.19.0' };

const previous = (results: Diagnostic[]): SavedRun => ({
  path: 'C:\\app',
  savedAt: '2026-12-01T15:00:00.000Z',
  results: results.map(({ id, severity, title }) => ({ id, severity, title })),
});

describe('compareRuns', () => {
  it('separates fixed, still there and new problems', () => {
    const changes = compareRuns(previous([deps, port3000, nodeOk]), [port3000, port5173, nodeOk]);

    expect(changes.fixed.map((r) => r.title)).toEqual(['Dependencies are not installed']);
    expect(changes.stillThere.map((r) => r.title)).toEqual(['Port 3000 is already in use']);
    expect(changes.newProblems.map((r) => r.title)).toEqual(['Port 5173 is already in use']);
  });

  it('only compares problems, not results that were fine', () => {
    const changes = compareRuns(previous([nodeOk]), []);

    expect(changes).toEqual({ fixed: [], stillThere: [], newProblems: [] });
  });
});

describe('saveRun and loadPreviousRun', () => {
  it('saves the id, severity and title of each result, and reads them back', () => {
    const dir = createTempProject();
    saveRun('C:\\Users\\poll\\mi app', [{ ...deps, explanation: 'long text', commands: ['npm install'] }], dir);

    const loaded = loadPreviousRun('C:\\Users\\poll\\mi app', dir);
    expect(loaded?.results).toEqual([{ id: 'dependencies.not-installed', severity: 'error', title: 'Dependencies are not installed' }]);
    expect(loaded?.path).toBe('C:\\Users\\poll\\mi app');
  });

  it('keeps a separate history for each project', () => {
    const dir = createTempProject();
    saveRun('C:\\app-one', [deps], dir);

    expect(loadPreviousRun('C:\\app-two', dir)).toBeNull();
  });

  it('does not fail when the folder cannot be written', () => {
    const file = join(createTempProject({ 'not-a-folder': 'x' }), 'not-a-folder');

    expect(() => saveRun('C:\\app', [deps], file)).not.toThrow();
  });
});

describe('historyDir', () => {
  it('uses the usual cache folder of each system', () => {
    const saved = process.env.WHYNOTRUN_CACHE_DIR;
    delete process.env.WHYNOTRUN_CACHE_DIR;
    try {
      expect(historyDir('darwin')).toMatch(/Library[\\/]Caches[\\/]whynotrun$/);
      expect(historyDir('win32')).toMatch(/whynotrun$/);
    } finally {
      if (saved !== undefined) process.env.WHYNOTRUN_CACHE_DIR = saved;
    }
  });
});

describe('formatChanges', () => {
  it('lists fixed, new and still there problems', () => {
    const changes = compareRuns(previous([deps, port3000]), [port3000, port5173]);
    const text = formatChanges(changes, '1/12/2026 09:00', { color: false });

    expect(text).toBe(
      [
        'Since the last check (1/12/2026 09:00):',
        '  ✔ Fixed: Dependencies are not installed',
        '  ⚠ New: Port 5173 is already in use',
        '  • Still there: Port 3000 is already in use',
      ].join('\n'),
    );
  });

  it('says when nothing changed', () => {
    const text = formatChanges({ fixed: [], stillThere: [], newProblems: [] }, 'yesterday', { color: false });

    expect(text).toContain('Nothing changed.');
  });
});
