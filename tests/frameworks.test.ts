// Tests de la deteccion de frameworks por dependencias.

import { describe, expect, it } from 'vitest';
import { detectFrameworks, FRAMEWORKS } from '../src/shared/frameworks.js';
import { scanProject } from '../src/core/scanner.js';
import { createTempProject } from './helpers/temp-project.js';

describe('detectFrameworks', () => {
  it('recognizes Next.js (and does not also call it React + Vite)', () => {
    expect(detectFrameworks({ dependencies: { next: '15.0.0', react: '^19.0.0' } })).toEqual(['nextjs']);
  });

  it('recognizes React + Vite, with vite as a dev dependency', () => {
    expect(
      detectFrameworks({ dependencies: { react: '^19.0.0' }, devDependencies: { vite: '^7.0.0' } }),
    ).toEqual(['vite-react']);
  });

  it('recognizes Vite without React (for example with Vue)', () => {
    expect(detectFrameworks({ dependencies: { vue: '^3.5.0' }, devDependencies: { vite: '^7.0.0' } })).toEqual([
      'vite',
    ]);
  });

  it('recognizes Express, also next to a frontend', () => {
    expect(detectFrameworks({ dependencies: { express: '^5.0.0' } })).toEqual(['express']);
    expect(
      detectFrameworks({ dependencies: { express: '^5.0.0', react: '^19.0.0', vite: '^7.0.0' } }),
    ).toEqual(['vite-react', 'express']);
  });

  it('returns an empty list when there is nothing it knows, or no package.json', () => {
    expect(detectFrameworks({ dependencies: { lodash: '^4.0.0' } })).toEqual([]);
    expect(detectFrameworks(null)).toEqual([]);
  });

  it('knows the default port of each framework', () => {
    expect(FRAMEWORKS.nextjs.defaultPort).toBe(3000);
    expect(FRAMEWORKS['vite-react'].defaultPort).toBe(5173);
    expect(FRAMEWORKS.express.defaultPort).toBeNull();
  });

  it('is filled in by the scanner', () => {
    const root = createTempProject({ 'package.json': JSON.stringify({ dependencies: { next: '15.0.0' } }) });

    expect(scanProject(root).frameworks).toEqual(['nextjs']);
  });
});
