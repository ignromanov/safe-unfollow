import { AccountItem } from 'safe-unfollow';

// Real containing card from AccountList.tsx: `bg-card rounded-4xl border
// border-border shadow-sm overflow-hidden`. AccountItem itself only owns its
// own row — it needs this wrapper to look real.
//
// Width is `max-w-2xl`: the real containing card is `flex-grow` inside the
// results page's content column, which runs that wide or wider on desktop.

export function MutualFollow() {
  return (
    <div className="max-w-2xl bg-card rounded-4xl border border-border shadow-sm overflow-hidden">
      <AccountItem
        account={{
          username: 'sara.wanders',
          badges: { following: true, followers: true, mutuals: true },
        }}
        index={0}
        totalCount={1}
      />
    </div>
  );
}

// A rare badge, drawn as a word at the end of the row.
export function RecentlyUnfollowed() {
  return (
    <div className="max-w-2xl bg-card rounded-4xl border border-border shadow-sm overflow-hidden">
      <AccountItem
        account={{
          username: 'mike_creates',
          badges: { following: true, unfollowed: 1732147200 },
        }}
        index={0}
        totalCount={1}
      />
    </div>
  );
}

export function CloseFriendNotFollowingBack() {
  return (
    <div className="max-w-2xl bg-card rounded-4xl border border-border shadow-sm overflow-hidden">
      <AccountItem
        account={{
          username: 'devon.codes',
          badges: { following: true, notFollowingBack: true, close: true },
        }}
        index={0}
        totalCount={1}
      />
    </div>
  );
}

// Multiple stacked rows — the only way to show the hairline between rows.
export function ListRows() {
  return (
    <div className="max-w-2xl bg-card rounded-4xl border border-border shadow-sm overflow-hidden">
      <AccountItem
        account={{
          username: 'ln.travel_journal',
          badges: { followers: true, notFollowedBack: true },
        }}
        index={0}
        totalCount={3}
      />
      <AccountItem
        account={{ username: 'priya.designs', badges: { following: true, pending: true } }}
        index={1}
        totalCount={3}
      />
      <AccountItem
        account={{
          username: 'noah.builds',
          badges: { following: true, followers: true, mutuals: true, restricted: true },
        }}
        index={2}
        totalCount={3}
      />
    </div>
  );
}
