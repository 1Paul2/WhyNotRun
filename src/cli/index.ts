#!/usr/bin/env node
// La linea de arriba (shebang) le indica al sistema que este archivo se ejecuta con Node.
// npm la usa para crear el comando `whynotrun` al instalar el paquete.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { Command } from 'commander';

// Leemos la version desde package.json para no tener que escribirla en dos lugares.
// Este archivo esta en src/cli/ (o dist/cli/ ya compilado): package.json queda dos carpetas arriba.
const packageJsonUrl = new URL('../../package.json', import.meta.url);
const { version } = JSON.parse(readFileSync(packageJsonUrl, 'utf8')) as { version: string };

const program = new Command();

program
  .name('whynotrun')
  .description("Find out why your project won't run, and how to fix it.")
  .version(version);

program
  .command('doctor')
  .description('Check the project and your environment for problems')
  .option('-p, --path <dir>', 'folder of the project to check', process.cwd())
  .action((options: { path: string }) => {
    // resolve() convierte rutas relativas (./app) en absolutas (C:\...\app)
    const projectPath = resolve(options.path);

    if (!existsSync(projectPath) || !statSync(projectPath).isDirectory()) {
      console.error(`✖ Folder not found: ${projectPath}`);
      process.exitCode = 1;
      return;
    }

    console.log(`🩺 whynotrun: checking ${projectPath}`);
    console.log('');
    console.log('No checks yet. They will be added in the next steps.');
  });

program.parse();
