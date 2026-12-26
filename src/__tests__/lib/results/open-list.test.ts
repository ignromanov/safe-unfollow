import { describe, expect, it } from 'vitest';
import type { BadgeKey } from '@/core/types';
import { openListOf } from '@/lib/results/open-list';

describe('openListOf', () => {
  it('is everyone when no filter is set', () => {
    expect(openListOf(new Set())).toBe('all');
  });

  it('is the badge of a single filter', () => {
    expect(openListOf(new Set<BadgeKey>(['pending']))).toBe('pending');
  });

  it('is no list when filters are combined', () => {
    expect(openListOf(new Set<BadgeKey>(['pending', 'close']))).toBeNull();
  });
});
