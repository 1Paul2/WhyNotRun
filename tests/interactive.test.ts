// Tests del modo interactivo (volver a revisar con Enter).

import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { RECHECK_PROMPT, shouldOfferRecheck, waitForEnter } from '../src/cli/interactive.js';

const withProblems = { error: 1, warning: 0, info: 0, ok: 3 };
const allGood = { error: 0, warning: 0, info: 1, ok: 5 };
const person = { json: false, interactive: true, isTTY: true, ci: false };

describe('shouldOfferRecheck', () => {
  it('offers to check again when there are problems and a person at the terminal', () => {
    expect(shouldOfferRecheck(withProblems, person)).toBe(true);
    expect(shouldOfferRecheck({ ...allGood, warning: 2 }, person)).toBe(true);
  });

  it('does not offer it when everything is fine (info lines do not count)', () => {
    expect(shouldOfferRecheck(allGood, person)).toBe(false);
  });

  it('turns itself off with --json, --no-interactive, in CI, or without a terminal', () => {
    expect(shouldOfferRecheck(withProblems, { ...person, json: true })).toBe(false);
    expect(shouldOfferRecheck(withProblems, { ...person, interactive: false })).toBe(false);
    expect(shouldOfferRecheck(withProblems, { ...person, ci: true })).toBe(false);
    expect(shouldOfferRecheck(withProblems, { ...person, isTTY: false })).toBe(false);
  });
});

describe('waitForEnter', () => {
  it('shows the message and returns true when Enter is pressed', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    let shown = '';
    output.on('data', (chunk) => (shown += chunk));

    const answer = waitForEnter(input, output);
    input.write('\n');

    expect(await answer).toBe(true);
    expect(shown).toContain(RECHECK_PROMPT.trim());
  });

  it('returns false when the input closes (for example, Ctrl+D)', async () => {
    const input = new PassThrough();
    const answer = waitForEnter(input, new PassThrough());
    input.end();

    expect(await answer).toBe(false);
  });
});
