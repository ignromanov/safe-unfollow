import { describe, expect, it } from 'vitest';

import { lockedListSize } from '@/lib/results/ready-made-lock';

describe('lockedListSize', () => {
  it('should lock a list of more than 30 for a reader without Pro', () => {
    expect(lockedListSize('notBackOver3y', { notBackOver3y: 31 }, false)).toBe(31);
  });

  it('should open a list of up to 30 whole', () => {
    expect(lockedListSize('notBackOver3y', { notBackOver3y: 30 }, false)).toBeNull();
  });

  it('should lock nothing with Pro, in a main list, or while the sizes are unknown', () => {
    expect(lockedListSize('notBackOver3y', { notBackOver3y: 500 }, true)).toBeNull();
    expect(lockedListSize(null, { notBackOver3y: 500 }, false)).toBeNull();
    expect(lockedListSize('notBackOver3y', null, false)).toBeNull();
  });
});
