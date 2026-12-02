// Tests del reconocimiento de links de repositorios.

import { describe, expect, it } from 'vitest';
import { isSameRepo, looksLikeRepoLink, parseRepoLink, REPO_LINK_ERRORS, type RepoLinkResult } from '../src/utils/repo-link.js';

function link(result: RepoLinkResult) {
  if (!result.ok) throw new Error(`expected a valid link, got "${result.error}"`);
  return result.link;
}

describe('parseRepoLink', () => {
  it('reads a GitHub link, with or without .git, a slash at the end, or a page inside the repo', () => {
    for (const text of [
      'https://github.com/facebook/react',
      'https://github.com/facebook/react.git',
      'https://github.com/facebook/react/',
      'https://github.com/facebook/react/tree/main/packages',
      'https://github.com/facebook/react?tab=readme#install',
      '  github.com/facebook/react  ',
      'http://github.com/facebook/react',
    ]) {
      const result = link(parseRepoLink(text));
      expect(result.name).toBe('facebook/react');
      expect(result.folderName).toBe('react');
      expect(result.cloneUrl).toMatch(/^https:\/\/github\.com\/facebook\/react(\.git)?$/);
    }
  });

  it('reads GitLab links with groups, and cuts the pages after /-/', () => {
    const result = link(parseRepoLink('https://gitlab.com/my-group/sub.group/app/-/tree/main'));

    expect(result).toEqual({
      cloneUrl: 'https://gitlab.com/my-group/sub.group/app',
      host: 'gitlab.com',
      name: 'my-group/sub.group/app',
      folderName: 'app',
    });
  });

  it('reads Bitbucket, SSH links and other Git servers', () => {
    expect(link(parseRepoLink('https://bitbucket.org/team/api/src/main/')).cloneUrl).toBe('https://bitbucket.org/team/api');
    expect(link(parseRepoLink('git@github.com:owner/my_app.git'))).toEqual({
      cloneUrl: 'git@github.com:owner/my_app.git',
      host: 'github.com',
      name: 'owner/my_app',
      folderName: 'my_app',
    });
    expect(link(parseRepoLink('https://git.example.com:8443/tools/app.git')).folderName).toBe('app');
  });

  it('rejects Git link types that could run programs, and local paths', () => {
    for (const text of [
      'ext::sh -c touch% /tmp/pwned',
      'file:///C:/Users/me/repo',
      'ssh://git@github.com/owner/repo',
      'git://github.com/owner/repo',
      'fd::17/foo',
      'C:\\Users\\me\\repo',
      './my-app',
    ]) {
      expect(parseRepoLink(text)).toEqual({ ok: false, error: 'unsupported' });
    }
  });

  it('rejects links with a user, password or token, and the message never repeats them', () => {
    const result = parseRepoLink('https://ghp_SECRET123@github.com/owner/repo');

    expect(result).toEqual({ ok: false, error: 'has-credentials' });
    expect(Object.values(REPO_LINK_ERRORS).join(' ')).not.toContain('SECRET');
  });

  it('rejects links that do not point to a repository', () => {
    expect(parseRepoLink('https://github.com/facebook')).toEqual({ ok: false, error: 'incomplete' });
    expect(parseRepoLink('https://gitlab.com/group')).toEqual({ ok: false, error: 'incomplete' });
  });

  it('rejects names with characters that could change the command or leave the folder', () => {
    for (const text of [
      'https://github.com/owner/repo%20&%20calc',
      'https://github.com/owner/..',
      'https://github.com/owner/-repo',
      'https://git.example.com/a/b%2F..%2F..',
      'git@github.com:owner/re po.git',
      'https://exa$mple.com/a/b',
    ]) {
      expect(parseRepoLink(text).ok).toBe(false);
    }
  });
});

describe('isSameRepo', () => {
  it('matches the same repository through https or SSH, ignoring upper case', () => {
    const https = link(parseRepoLink('https://github.com/Facebook/React'));
    const ssh = link(parseRepoLink('git@github.com:facebook/react.git'));
    const other = link(parseRepoLink('https://gitlab.com/facebook/react'));

    expect(isSameRepo(https, ssh)).toBe(true);
    expect(isSameRepo(https, other)).toBe(false);
  });
});

describe('looksLikeRepoLink', () => {
  it('tells links apart from folder paths', () => {
    expect(looksLikeRepoLink('https://github.com/a/b')).toBe(true);
    expect(looksLikeRepoLink('git@github.com:a/b.git')).toBe(true);
    expect(looksLikeRepoLink('github.com/a/b')).toBe(true);
    // Lo peligroso tambien "parece un link", para que llegue a parseRepoLink y se rechace con un mensaje
    expect(looksLikeRepoLink('ext::sh -c x')).toBe(true);

    expect(looksLikeRepoLink('C:\\Users\\me\\app')).toBe(false);
    expect(looksLikeRepoLink('./app')).toBe(false);
    expect(looksLikeRepoLink('my-app')).toBe(false);
  });
});
