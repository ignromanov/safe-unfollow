import { afterEach, describe, expect, it } from 'vitest';

import { hasProFlag } from '@/lib/pro/pro-flag';

describe('hasProFlag', () => {
  afterEach(() => {
    delete window.__suPro;
  });

  it('is false when nothing set the flag', () => {
    expect(hasProFlag()).toBe(false);
  });

  it('is true only for the boolean true', () => {
    window.__suPro = true;
    expect(hasProFlag()).toBe(true);
  });

  it.each([
    ['the string "true"', 'true'],
    ['the number 1', 1],
  ])('is false for %s', (_name, value) => {
    (window as unknown as Record<string, unknown>).__suPro = value;
    expect(hasProFlag()).toBe(false);
  });
});
