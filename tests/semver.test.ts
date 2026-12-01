// Tests de las funciones para comparar versiones.

import { describe, expect, it } from 'vitest';
import {
  cleanVersion,
  majorOf,
  minVersionOf,
  satisfiesRange,
  suggestedInstallVersion,
} from '../src/utils/semver.js';

describe('cleanVersion', () => {
  it('removes the leading v and spaces', () => {
    expect(cleanVersion('v24.19.0')).toBe('24.19.0');
    expect(cleanVersion('  22.12.0\n')).toBe('22.12.0');
  });

  it('returns null for text that is not a version', () => {
    expect(cleanVersion('lts/*')).toBeNull();
    expect(cleanVersion('')).toBeNull();
  });
});

describe('satisfiesRange', () => {
  it('handles the common range formats', () => {
    expect(satisfiesRange('24.19.0', '>=22.12')).toBe(true);
    expect(satisfiesRange('18.19.0', '>=22.12')).toBe(false);
    expect(satisfiesRange('20.11.1', '^20.11')).toBe(true);
    expect(satisfiesRange('21.0.0', '^20.11')).toBe(false);
    expect(satisfiesRange('20.11.9', '~20.11.0')).toBe(true);
  });

  it('handles "or" ranges and ranges with an upper limit', () => {
    expect(satisfiesRange('24.1.0', '^20 || >=22')).toBe(true);
    expect(satisfiesRange('21.5.0', '^20 || >=22')).toBe(false);
    expect(satisfiesRange('23.0.0', '>=20 <23')).toBe(false);
  });

  it('treats a bare major like "22" (as in .nvmrc) as any 22.x', () => {
    expect(satisfiesRange('22.12.0', '22')).toBe(true);
    expect(satisfiesRange('22.12.0', '22.x')).toBe(true);
    expect(satisfiesRange('24.0.0', '22')).toBe(false);
  });

  it('accepts versions with a leading v on both sides', () => {
    expect(satisfiesRange('v24.19.0', 'v24.19.0')).toBe(true);
  });

  it('returns null (unknown) instead of guessing', () => {
    expect(satisfiesRange('24.19.0', 'lts/*')).toBeNull();
    expect(satisfiesRange('24.19.0', 'node')).toBeNull();
    expect(satisfiesRange('not-a-version', '>=22')).toBeNull();
  });
});

describe('minVersionOf', () => {
  it('returns the lowest version that fits the range', () => {
    expect(minVersionOf('>=22.12')).toBe('22.12.0');
    expect(minVersionOf('^20.11 || >=22')).toBe('20.11.0');
    expect(minVersionOf('22')).toBe('22.0.0');
  });

  it('returns null for a range it does not understand', () => {
    expect(minVersionOf('lts/iron')).toBeNull();
  });
});

describe('suggestedInstallVersion', () => {
  it('suggests just the major when its latest release will fit', () => {
    expect(suggestedInstallVersion('>=22.12')).toBe('22');
    expect(suggestedInstallVersion('22')).toBe('22');
    expect(suggestedInstallVersion('^20.11 || >=22')).toBe('20');
  });

  it('suggests the exact version when the latest of that major would not fit', () => {
    expect(suggestedInstallVersion('>=18 <18.5')).toBe('18.0.0');
    expect(suggestedInstallVersion('v22.12.0')).toBe('22.12.0');
  });

  it('returns null when the range does not point to a usable version', () => {
    expect(suggestedInstallVersion('<22.5')).toBeNull();
    expect(suggestedInstallVersion('lts/*')).toBeNull();
  });
});

describe('majorOf', () => {
  it('returns the major number', () => {
    expect(majorOf('v22.12.0')).toBe(22);
    expect(majorOf('nope')).toBeNull();
  });
});
