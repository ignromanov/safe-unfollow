import { vi } from 'vitest';
import type { BadgeKey } from '@/core/types';
import { BADGE_ORDER } from '@/core/badges';
import type { ListPickerProps } from '@/components/results/use-list-entry';

export const listCounts = (overrides: Partial<Record<BadgeKey, number>> = {}) => ({
  ...(Object.fromEntries(BADGE_ORDER.map(badge => [badge, 0])) as Record<BadgeKey, number>),
  notFollowingBack: 150,
  unfollowed: 80,
  notFollowedBack: 60,
  mutuals: 40,
  pending: 20,
  followers: 500,
  following: 600,
  ...overrides,
});

export const listPickerProps = (overrides: Partial<ListPickerProps> = {}): ListPickerProps => ({
  openList: 'notFollowingBack',
  counts: listCounts(),
  totalCount: 1180,
  truncated: 'not-applicable',
  onChoose: vi.fn(),
  readyMade: { selected: null, counts: null, onChoose: vi.fn() },
  ...overrides,
});
