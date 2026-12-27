import type { ListId } from '@/components/results/list-visuals';
import type { BadgeKey, BadgeMap } from '@/core/types';
import { rowBadges } from '@/lib/results/row-badges';

const of = (...keys: BadgeKey[]) => Object.fromEntries(keys.map(k => [k, true])) as BadgeMap;

const notBack = of('following', 'notFollowingBack');
const fan = of('followers', 'notFollowedBack');
const mutual = of('following', 'followers', 'mutuals');

describe('rowBadges', () => {
  it.each<[ListId | null | undefined, BadgeMap]>([
    ['notFollowingBack', notBack],
    ['notFollowedBack', fan],
    ['mutuals', mutual],
    ['pending', of('following', 'pending')],
  ])('says nothing the open list %s already says', (openList, badges) => {
    const result = rowBadges(badges, openList);
    expect(result.relation).toBeNull();
    // `following` is not implied by Pending, so it stays a label there.
    expect(result.labels).toEqual(openList === 'pending' ? ['following'] : []);
  });

  it.each<[ListId | null | undefined]>([['all'], [null], [undefined]])(
    'states one relation and no word for it when the open list is %s',
    openList => {
      expect(rowBadges(notBack, openList)).toEqual({ relation: 'notFollowingBack', labels: [] });
      expect(rowBadges(fan, openList)).toEqual({ relation: 'notFollowedBack', labels: [] });
      expect(rowBadges(mutual, openList)).toEqual({ relation: 'mutuals', labels: [] });
    }
  );

  it.each<[ListId, BadgeMap, BadgeKey[]]>([
    ['followers', mutual, []],
    ['following', notBack, []],
    ['close', { ...mutual, close: true }, []],
    ['restricted', { ...fan, restricted: true }, []],
    ['permanent', { ...of('permanent'), ...fan }, []],
    ['dismissed', { ...notBack, dismissed: true }, []],
    ['unfollowed', { ...fan, unfollowed: true }, []],
  ])('keeps the relation in the list %s, which does not imply it', (openList, badges, labels) => {
    const result = rowBadges(badges, openList);
    expect(result.relation).not.toBeNull();
    expect(result.labels).toEqual(labels);
  });

  it('gives a pending account that is not followed back the pending relation and the other label', () => {
    expect(rowBadges({ ...fan, pending: true }, 'all')).toEqual({
      relation: 'pending',
      labels: ['notFollowedBack'],
    });
  });

  it('keeps plain following and followers when no relation says them', () => {
    expect(rowBadges(of('following', 'followers'), 'all')).toEqual({
      relation: null,
      labels: ['following', 'followers'],
    });
  });

  it('has only a label for an account that was only dismissed', () => {
    expect(rowBadges(of('dismissed'), 'all')).toEqual({ relation: null, labels: ['dismissed'] });
  });

  it('orders the labels as BADGE_ORDER does, whatever order the account lists them', () => {
    const badges = of('dismissed', 'close', 'restricted', 'unfollowed', 'following', 'mutuals');
    expect(rowBadges(badges, 'all').labels).toEqual([
      'restricted',
      'close',
      'unfollowed',
      'dismissed',
    ]);
  });

  it('counts a date as having the badge and false as not having it', () => {
    expect(rowBadges({ close: 1727654400, restricted: false }, 'all').labels).toEqual(['close']);
  });

  it('does not repeat what the open ready-made list says about every row', () => {
    const badges = of('following', 'notFollowingBack', 'close', 'restricted');
    expect(rowBadges(badges, 'notFollowingBack', ['close', 'notFollowingBack']).labels).toEqual([
      'restricted',
    ]);
    expect(rowBadges(badges, 'notFollowingBack').labels).toEqual(['restricted', 'close']);
  });
});
