import type { LucideIcon } from 'lucide-react';
import {
  AlertCircle,
  ArrowLeftRight,
  Clock,
  Files,
  Heart,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  XCircle,
} from 'lucide-react';
import { BADGE_STYLES } from '@/constants/badge-styles';
import type { BadgeKey } from '@/core/types';

export type ListId = BadgeKey | 'all';

/** The text colour the badge already has on the account rows, without its tint and border. */
const badgeTextClass = (badge: BadgeKey): string =>
  (BADGE_STYLES[badge] ?? '')
    .split(' ')
    .filter(c => /^(dark:)?text-/.test(c))
    .join(' ');

export const LIST_VISUALS: Record<ListId, { icon: LucideIcon; colorClass: string }> = {
  notFollowingBack: { icon: UserX, colorClass: badgeTextClass('notFollowingBack') },
  unfollowed: { icon: UserMinus, colorClass: 'text-muted-foreground' },
  notFollowedBack: { icon: UserPlus, colorClass: badgeTextClass('notFollowedBack') },
  mutuals: { icon: ArrowLeftRight, colorClass: badgeTextClass('mutuals') },
  pending: { icon: Clock, colorClass: badgeTextClass('pending') },
  followers: { icon: Users, colorClass: badgeTextClass('followers') },
  following: { icon: UserCheck, colorClass: badgeTextClass('following') },
  all: { icon: Files, colorClass: 'text-muted-foreground' },
  permanent: { icon: Clock, colorClass: 'text-muted-foreground' },
  restricted: { icon: AlertCircle, colorClass: 'text-muted-foreground' },
  close: { icon: Heart, colorClass: 'text-pink-500 fill-current' },
  dismissed: { icon: XCircle, colorClass: 'text-muted-foreground' },
};

/** The list's own colour at 13%, on an element that carries its `colorClass`. */
export const LIST_TINT_CLASS = 'bg-[color-mix(in_oklab,currentColor_13%,transparent)]';

export const MAIN_LISTS = [
  'notFollowingBack',
  'unfollowed',
  'notFollowedBack',
  'mutuals',
  'pending',
] as const;
export const ACCOUNT_LISTS = ['followers', 'following', 'all'] as const;
