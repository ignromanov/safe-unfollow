export type BadgeKey =
  | 'following' // User follows this account
  | 'followers' // This account follows the user
  | 'pending' // Outgoing follow request is pending
  | 'permanent' // Listed in recent_follow_requests: a request sent lately, accepted or not
  | 'restricted' // Account has restricted profile
  | 'close' // Account is marked as close friend
  | 'unfollowed' // Account was recently unfollowed
  | 'dismissed' // Account suggestion was dismissed
  | 'notFollowingBack' // User follows but account doesn't follow back
  | 'notFollowedBack' // Account follows but user doesn't follow back
  | 'mutuals'; // Both user and account follow each other

// Combined badge map: time-based badges store Unix timestamps, boolean badges store `true`
export type BadgeMap = Partial<Record<BadgeKey, number | true>>;

export interface AccountBadges {
  username: string;
  badges: BadgeMap;
}

// Which clock a stored follow date was recorded against: 'utc' dates are shown as the source's
// own calendar day, 'local' dates in the viewer's zone.
export type DateZone = 'utc' | 'local';
export type DateZones = Partial<Record<BadgeKey, DateZone>>;
export type DateSources = Partial<Record<BadgeKey, DateZone | 'mixed'>>;
