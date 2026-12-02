// Tests de la descarga de repositorios. Git se simula: los tests no usan internet.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cloneRepo, describeCloneError, type CloneError } from '../src/core/clone.js';
import { parseRepoLink, type RepoLink } from '../src/utils/repo-link.js';
import type { CommandRunner, RunResult } from '../src/utils/run.js';
import { fakeRun, notFound, ok } from './helpers/fake-run.js';
import { createTempProject } from './helpers/temp-project.js';

const parsed = parseRepoLink('https://github.com/owner/app');
if (!parsed.ok) throw new Error('test link should be valid');
const link: RepoLink = parsed.link;

const CLONE = 'git -c protocol.ext.allow=never clone --depth 1 --quiet -- https://github.com/owner/app app';

const gitError = (stderr: string): RunResult => ({ ok: false, notFound: false, timedOut: false, exitCode: 128, stdout: '', stderr });

describe('cloneRepo', () => {
  it('downloads only the latest version into the current folder, without asking for a login', () => {
    const parent = createTempProject();
    const { run, calls } = fakeRun({ [CLONE]: ok('') });

    expect(cloneRepo(link, parent, run)).toEqual({ status: 'cloned', path: join(parent, 'app') });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.options?.cwd).toBe(parent);
    expect(calls[0]?.options?.env).toMatchObject({ GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', LC_ALL: 'C' });
  });

  it('does not download again when the folder is already a copy of the same repository', () => {
    const parent = createTempProject({ 'app/.git/config': '', 'app/package.json': '{}' });
    const { run, calls } = fakeRun({ 'git config --get remote.origin.url': ok('git@github.com:Owner/App.git') });

    expect(cloneRepo(link, parent, run)).toEqual({ status: 'existing', path: join(parent, 'app') });
    expect(calls.map((c) => c.command)).not.toContain(CLONE);
  });

  it('does not touch a folder with the same name that is something else', () => {
    const notARepo = createTempProject({ 'app/notes.txt': 'mine' });
    const otherRepo = createTempProject({ 'app/.git/config': '' });
    const { run, calls } = fakeRun({ 'git config --get remote.origin.url': ok('https://github.com/someone/else') });

    expect(cloneRepo(link, notARepo, run)).toMatchObject({ status: 'error', error: 'folder-taken' });
    expect(cloneRepo(link, otherRepo, run)).toMatchObject({ status: 'error', error: 'folder-taken' });
    expect(calls.map((c) => c.command)).not.toContain(CLONE);
    expect(existsSync(join(notARepo, 'app', 'notes.txt'))).toBe(true);
  });

  it('recognizes why Git failed', () => {
    const cases: [RunResult, CloneError][] = [
      [notFound, 'git-missing'],
      [gitError("remote: Repository not found.\nfatal: repository 'https://github.com/owner/app/' not found"), 'not-found'],
      [gitError("fatal: could not read Username for 'https://github.com': terminal prompts disabled"), 'not-found'],
      [gitError('git@github.com: Permission denied (publickey).'), 'not-found'],
      [gitError("fatal: unable to access 'https://github.com/owner/app/': Could not resolve host: github.com"), 'network'],
      [gitError('fatal: something unexpected'), 'failed'],
    ];
    for (const [response, expected] of cases) {
      const { run } = fakeRun({ [CLONE]: response });
      expect(cloneRepo(link, createTempProject(), run)).toMatchObject({ status: 'error', error: expected });
    }
  });

  it('removes the half-downloaded folder when it takes too long', () => {
    const parent = createTempProject();
    // Simula a Git creando la carpeta y quedandose a la mitad
    const run: CommandRunner = () => {
      mkdirSync(join(parent, 'app', '.git'), { recursive: true });
      writeFileSync(join(parent, 'app', 'partial.js'), '');
      return { ok: false, notFound: false, timedOut: true, exitCode: null, stdout: '', stderr: '' };
    };

    expect(cloneRepo(link, parent, run)).toMatchObject({ status: 'error', error: 'timeout' });
    expect(existsSync(join(parent, 'app'))).toBe(false);
  });
});

describe('describeCloneError', () => {
  const errors: CloneError[] = ['git-missing', 'folder-taken', 'not-found', 'network', 'timeout', 'failed'];

  it('explains every error as a blocking problem with a way out', () => {
    for (const error of errors) {
      const result = describeCloneError(error, link, '/somewhere/app', 'win32');
      expect(result.severity).toBe('error');
      expect(result.id).toBe(`clone.${error}`);
      expect(result.title.length).toBeGreaterThan(0);
      expect(result.solution).toBeTruthy();
    }
  });

  it('gives the install command for the system, and the manual steps for private repositories', () => {
    expect(describeCloneError('git-missing', link, '', 'win32').commands).toEqual(['winget install Git.Git']);
    expect(describeCloneError('not-found', link, '', 'linux').commands).toEqual([
      'git clone https://github.com/owner/app',
      'cd app',
      'npx whynotrun',
    ]);
  });
});
