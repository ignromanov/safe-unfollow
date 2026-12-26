import { Heart, XCircle } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_LISTS, LIST_VISUALS, MAIN_LISTS } from '@/components/results/list-visuals';
import { BADGE_ORDER } from '@/core/badges';

describe('LIST_VISUALS', () => {
  it('has an entry for every badge and for "all"', () => {
    expect(Object.keys(LIST_VISUALS).sort()).toEqual([...BADGE_ORDER, 'all'].sort());
  });

  it('gives the eight lists eight different icons, none of them a heart or a cross', () => {
    const icons = [...MAIN_LISTS, ...ACCOUNT_LISTS].map(id => LIST_VISUALS[id].icon);

    expect(icons).toHaveLength(8);
    expect(new Set(icons).size).toBe(8);
    expect(icons).not.toContain(Heart);
    expect(icons).not.toContain(XCircle);
  });
});
