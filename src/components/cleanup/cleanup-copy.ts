import {
  Ban,
  Clock,
  Ghost,
  MailX,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import type { TFunction } from 'i18next';

import type { CleanupAction, CleanupCountsByState } from '@/hooks/useCleanupQueue';
import { CLEANUP_MARK_STATES, type CleanupMarkState } from '@/lib/cleanup/marks-db';

/** The cleanup queue's own page, without the language prefix. */
export const CLEANUP_PATH = '/cleanup';

/** One label and one icon per answer, shared by the queue card, return sheet and marked rows. */
export const ACTION_LABEL_KEYS = {
  unfollowed: 'cleanup.actions.unfollowed',
  removed: 'cleanup.actions.removed',
  followed: 'cleanup.actions.followed',
  cancelled: 'cleanup.actions.requestCancelled',
  blocked: 'cleanup.actions.blocked',
  kept: 'cleanup.actions.keep',
  gone: 'cleanup.actions.accountGone',
  later: 'cleanup.actions.later',
} as const satisfies Record<CleanupAction, string>;

export const ACTION_ICONS: Record<CleanupAction, LucideIcon> = {
  unfollowed: UserMinus,
  removed: UserX,
  followed: UserPlus,
  cancelled: MailX,
  blocked: Ban,
  kept: UserCheck,
  gone: Ghost,
  later: Clock,
};

const COUNT_KEYS = {
  unfollowed: 'cleanup.listBar.unfollowedCount',
  removed: 'cleanup.listBar.removedCount',
  followed: 'cleanup.listBar.followedCount',
  cancelled: 'cleanup.listBar.cancelledCount',
  blocked: 'cleanup.listBar.blockedCount',
  kept: 'cleanup.listBar.keptCount',
  gone: 'cleanup.listBar.goneCount',
} as const satisfies Record<CleanupMarkState, string>;

/** "11 unfollowed · 3 kept · 1 gone" — non-zero states only, in display order. */
export function markBreakdown(t: TFunction<'results'>, counts: CleanupCountsByState): string {
  return CLEANUP_MARK_STATES.filter(state => counts[state] > 0)
    .map(state => t(COUNT_KEYS[state], { count: counts[state] }))
    .join(' · ');
}
