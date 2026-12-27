import type { LucideIcon } from 'lucide-react';
import { CalendarDays, ClockAlert, Heart, Hourglass, UserMinus } from 'lucide-react';
import { readyMadeList, type ReadyMadeId } from '@/lib/results/ready-made';
import { LIST_VISUALS, type ListId } from './list-visuals';

const ICONS: Record<ReadyMadeId, LucideIcon> = {
  notBackOver3y: Hourglass,
  closeNotBack: Heart,
  notBackLast30d: CalendarDays,
  unfollowedStillFollows: UserMinus,
  followerOver3y: Hourglass,
  followerLast30d: CalendarDays,
  pendingOver1y: ClockAlert,
  followedLast30d: CalendarDays,
  followedOver5y: Hourglass,
};

/** Where the parent's colour would say less: close friends have their own, "Unfollowed" is grey. */
const COLOR_OF: Partial<Record<ReadyMadeId, ListId>> = {
  closeNotBack: 'close',
  unfollowedStillFollows: 'notFollowedBack',
};

export function readyMadeVisual(id: ReadyMadeId): { icon: LucideIcon; colorClass: string } {
  const { colorClass } = LIST_VISUALS[COLOR_OF[id] ?? readyMadeList(id).parent];
  return { icon: ICONS[id], colorClass };
}
