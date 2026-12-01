// Tests del catalogo de errores, con mensajes reales de la terminal.

import { describe, expect, it } from 'vitest';
import { explainError } from '../src/explain/patterns.js';

const first = (text: string, platform: NodeJS.Platform = 'win32') => explainError(text, platform)[0];

describe('explainError', () => {
  it('explains EADDRINUSE with the port and commands for each system', () => {
    const text = 'Error: listen EADDRINUSE: address already in use :::3000\n    at Server.setupListenHandle';

    expect(first(text)?.title).toBe('Port 3000 is already in use (EADDRINUSE)');
    expect(first(text, 'win32')?.commands).toEqual(['netstat -ano | findstr :3000', 'taskkill /PID <PID> /F']);
    expect(first(text, 'linux')?.commands).toEqual(['lsof -i :3000', 'kill <PID>']);
  });

  it('recognizes the database behind ECONNREFUSED', () => {
    const result = first('Error: connect ECONNREFUSED 127.0.0.1:5432');

    expect(result?.title).toBe('Connection refused on port 5432 (ECONNREFUSED)');
    expect(result?.explanation).toContain('PostgreSQL');
  });

  it('tells a missing library from a missing project file', () => {
    const library = first("Error: Cannot find module 'express'\nRequire stack:");
    const file = first("Error: Cannot find module './utils/Helpers'");

    expect(library?.title).toBe('A library is missing: express (MODULE_NOT_FOUND)');
    expect(library?.commands).toEqual(['npm install', 'npm install express']);
    expect(file?.title).toBe('A file of the project was not found: ./utils/Helpers');
    expect(file?.commands).toBeUndefined();
  });

  it('understands "command not found" from cmd, PowerShell and bash, in English and Spanish', () => {
    const messages = [
      "'vite' is not recognized as an internal or external command,\noperable program or batch file.",
      "'vite' no se reconoce como un comando interno o externo,\nprograma o archivo por lotes ejecutable.",
      "vite : The term 'vite' is not recognized as the name of a cmdlet, function, script file",
      "vite : El término 'vite' no se reconoce como nombre de un cmdlet, función, archivo de script",
      'bash: vite: command not found',
      'zsh: command not found: vite',
    ];

    for (const message of messages) {
      expect(first(message)?.title).toBe('The terminal cannot find the command "vite"');
      expect(first(message)?.commands).toEqual(['npm install', 'npx vite']);
    }
  });

  it('gives a specific answer when node, git or pnpm are missing', () => {
    expect(first("'node' is not recognized as an internal or external command")?.title).toBe(
      'node is not installed, or the terminal cannot find it',
    );
    expect(first('bash: git: command not found')?.solution).toContain('winget install Git.Git');
    expect(first("'pnpm' is not recognized as an internal or external command")?.commands).toEqual(['corepack enable']);
  });

  it('explains ERR_REQUIRE_ESM, EACCES, ENOTFOUND, Docker and ERR_OSSL_EVP_UNSUPPORTED', () => {
    expect(first('Error [ERR_REQUIRE_ESM]: require() of ES Module')?.id).toBe('explain.require-esm');
    expect(first('Error: EACCES: permission denied, mkdir')?.id).toBe('explain.permission-denied');
    expect(first('Error: getaddrinfo ENOTFOUND db.example.com')?.title).toBe('Server not found: db.example.com (ENOTFOUND)');
    expect(first('Cannot connect to the Docker daemon at unix:///var/run/docker.sock')?.id).toBe('explain.docker-not-running');
    expect(first("Error: error:0308010C:digital envelope routines::unsupported\ncode: 'ERR_OSSL_EVP_UNSUPPORTED'")?.id).toBe(
      'explain.openssl-legacy',
    );
  });

  it('uses the PowerShell syntax on Windows to set NODE_OPTIONS', () => {
    const text = 'ERR_OSSL_EVP_UNSUPPORTED';

    expect(first(text, 'win32')?.commands).toEqual(['$env:NODE_OPTIONS="--openssl-legacy-provider"']);
    expect(first(text, 'darwin')?.commands).toEqual(['export NODE_OPTIONS=--openssl-legacy-provider']);
  });

  it('can recognize several errors in the same text', () => {
    const text = 'Error: connect ECONNREFUSED 127.0.0.1:27017\n...\nError: listen EADDRINUSE :::3000';

    expect(explainError(text).map((r) => r.id)).toEqual(['explain.port-in-use', 'explain.connection-refused']);
  });

  it('returns an empty list for text it does not know', () => {
    expect(explainError('Everything is fine')).toEqual([]);
  });

  it('never repeats secrets from the pasted text', () => {
    const text = [
      'Error: connect ECONNREFUSED 10.0.0.5:5432',
      'connection string: postgres://admin:SuperSecret123@10.0.0.5:5432/prod',
      "Error: Cannot find module 'token=ghp_FAKESECRET'",
    ].join('\n');

    const output = JSON.stringify(explainError(text));
    expect(output).not.toContain('SuperSecret123');
    expect(output).not.toContain('ghp_FAKESECRET');
  });
});
