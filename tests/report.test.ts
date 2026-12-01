// Tests del reporte: que el texto salga con el formato esperado.
// Se usan sin colores ({ color: false }) para comparar el texto limpio.

import { describe, expect, it } from 'vitest';
import { summarize, type DiagnosticRun } from '../src/core/diagnostics.js';
import { exitCodeFor, formatReport } from '../src/core/report.js';
import type { Diagnostic } from '../src/types/diagnostic.js';

const ROOT = 'C:\\Users\\poll\\mi app';

function runOf(diagnostics: Diagnostic[]): DiagnosticRun {
  return { diagnostics, summary: summarize(diagnostics) };
}

describe('formatReport', () => {
  it('prints the header and a message when no checks ran', () => {
    const text = formatReport(ROOT, runOf([]), { color: false });

    expect(text).toBe(['🩺 whynotrun: checking C:\\Users\\poll\\mi app', '', 'No checks ran.'].join('\n'));
  });

  it('prints the full report with icons, details, commands and summary', () => {
    const text = formatReport(
      ROOT,
      runOf([
        { id: 'node.ok', severity: 'ok', title: 'Node.js 22.12.0' },
        {
          id: 'deps.missing',
          severity: 'error',
          title: 'Dependencies are not installed',
          explanation: "node_modules doesn't exist, so the app can't find its libraries.",
          solution: 'Install them with npm (detected from package-lock.json):',
          commands: ['npm install'],
        },
        {
          id: 'node.version',
          severity: 'warning',
          title: 'Node.js version mismatch',
          evidence: 'You have 18.19.0, project needs >=22',
        },
        { id: 'scripts.info', severity: 'info', title: 'Start the app with: npm run dev' },
      ]),
      { color: false },
    );

    expect(text).toBe(
      [
        '🩺 whynotrun: checking C:\\Users\\poll\\mi app',
        '',
        '✔ Node.js 22.12.0',
        '✖ Dependencies are not installed',
        "   Why:      node_modules doesn't exist, so the app can't find its libraries.",
        '   Fix:      Install them with npm (detected from package-lock.json):',
        '             npm install',
        '⚠ Node.js version mismatch',
        '   Found:    You have 18.19.0, project needs >=22',
        'ℹ Start the app with: npm run dev',
        '',
        '1 error, 1 warning. Fix them and run: whynotrun verify',
      ].join('\n'),
    );
  });

  it('aligns the extra lines of a multi-line explanation', () => {
    const text = formatReport(
      ROOT,
      runOf([{ id: 'x', severity: 'warning', title: 'Title', explanation: 'First line\nSecond line' }]),
      { color: false },
    );

    expect(text).toContain('   Why:      First line\n             Second line');
  });

  it('uses plurals and says when everything is fine', () => {
    const twoErrors = formatReport(
      ROOT,
      runOf([
        { id: 'a', severity: 'error', title: 'A' },
        { id: 'b', severity: 'error', title: 'B' },
      ]),
      { color: false },
    );
    const allGood = formatReport(
      ROOT,
      runOf([
        { id: 'a', severity: 'ok', title: 'A' },
        { id: 'b', severity: 'ok', title: 'B' },
      ]),
      { color: false },
    );

    const oneWarning = formatReport(ROOT, runOf([{ id: 'a', severity: 'warning', title: 'A' }]), { color: false });

    expect(twoErrors).toContain('2 errors. Fix them');
    expect(oneWarning).toContain('1 warning. Fix it and run: whynotrun verify');
    expect(allGood).toContain('All good: 2 checks passed.');
  });

  it('adds color codes only when color is on', () => {
    const run = runOf([{ id: 'a', severity: 'error', title: 'A' }]);
    const ansiCode = '\u001b[';

    expect(formatReport(ROOT, run, { color: true })).toContain(ansiCode);
    expect(formatReport(ROOT, run, { color: false })).not.toContain(ansiCode);
  });
});

describe('exitCodeFor', () => {
  it('returns 1 only when there is at least one error', () => {
    expect(exitCodeFor({ error: 1, warning: 0, info: 0, ok: 0 })).toBe(1);
    expect(exitCodeFor({ error: 0, warning: 3, info: 1, ok: 5 })).toBe(0);
  });
});
