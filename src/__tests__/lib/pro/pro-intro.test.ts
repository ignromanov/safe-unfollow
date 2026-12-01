import { beforeEach, describe, expect, it } from 'vitest';

import { claimProIntro } from '@/lib/pro/pro-intro';

describe('claimProIntro', () => {
  beforeEach(() => sessionStorage.clear());

  it('grants the intro once per tab session', () => {
    expect(claimProIntro()).toBe(true);
    expect(claimProIntro()).toBe(false);
  });
});
