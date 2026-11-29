import { describe, expect, it } from 'vitest';

import { classifyFriendships, escapeLikePrefix, type FriendshipRow } from './friendships';

const ME = 'bbbbbbbb-0000-0000-0000-000000000000';
const LOW = 'aaaaaaaa-0000-0000-0000-000000000000'; // sorts before me: I am user_b
const HIGH = 'cccccccc-0000-0000-0000-000000000000'; // sorts after me: I am user_a
const OTHER = 'dddddddd-0000-0000-0000-000000000000';

function row(other: string, patch: Partial<FriendshipRow>): FriendshipRow {
  const [userA, userB] = [ME, other].sort() as [string, string];
  return {
    user_a: userA,
    user_b: userB,
    requested_by: ME,
    status: 'pending',
    created_at: '2026-11-01T00:00:00Z',
    accepted_at: null,
    ...patch,
  };
}

describe('classifyFriendships', () => {
  it('returns three empty lists for no rows', () => {
    expect(classifyFriendships([], ME)).toEqual({ incoming: [], outgoing: [], friends: [] });
  });

  it('a pending request I sent is outgoing, whichever side of the pair I am', () => {
    const rows = [row(LOW, { requested_by: ME }), row(HIGH, { requested_by: ME })];
    expect(classifyFriendships(rows, ME)).toEqual({
      incoming: [],
      outgoing: [LOW, HIGH],
      friends: [],
    });
  });

  it('a pending request sent to me is incoming, whichever side of the pair I am', () => {
    const rows = [row(LOW, { requested_by: LOW }), row(HIGH, { requested_by: HIGH })];
    expect(classifyFriendships(rows, ME).incoming).toEqual([LOW, HIGH]);
  });

  it('an accepted row is a friend, whoever asked', () => {
    const rows = [
      row(LOW, { status: 'accepted', requested_by: LOW, accepted_at: '2026-11-02T00:00:00Z' }),
      row(HIGH, { status: 'accepted', requested_by: ME, accepted_at: '2026-11-02T00:00:00Z' }),
    ];
    expect(classifyFriendships(rows, ME)).toEqual({
      incoming: [],
      outgoing: [],
      friends: [LOW, HIGH],
    });
  });

  it('sorts each list newest first: requests by created_at, friends by accepted_at', () => {
    const rows = [
      row(LOW, { requested_by: LOW, created_at: '2026-11-01T00:00:00Z' }),
      row(HIGH, { requested_by: HIGH, created_at: '2026-11-03T00:00:00Z' }),
      row(OTHER, { requested_by: OTHER, created_at: '2026-11-02T00:00:00Z' }),
    ];
    expect(classifyFriendships(rows, ME).incoming).toEqual([HIGH, OTHER, LOW]);

    const friends = [
      // Requested first but accepted last, so it is the newest friend.
      row(LOW, {
        status: 'accepted',
        created_at: '2026-11-01T00:00:00Z',
        accepted_at: '2026-11-09T00:00:00Z',
      }),
      row(HIGH, {
        status: 'accepted',
        created_at: '2026-11-05T00:00:00Z',
        accepted_at: '2026-11-06T00:00:00Z',
      }),
    ];
    expect(classifyFriendships(friends, ME).friends).toEqual([LOW, HIGH]);
  });

  it('ignores rows I am not part of', () => {
    const stray: FriendshipRow = { ...row(LOW, {}), user_a: LOW, user_b: OTHER, requested_by: LOW };
    expect(classifyFriendships([stray], ME)).toEqual({ incoming: [], outgoing: [], friends: [] });
  });
});

describe('escapeLikePrefix', () => {
  it('escapes the LIKE wildcards, since _ is legal in usernames', () => {
    expect(escapeLikePrefix('a_b%')).toBe('a\\_b\\%');
  });

  it('escapes the escape character itself', () => {
    expect(escapeLikePrefix('a\\b')).toBe('a\\\\b');
  });

  it('leaves plain text alone', () => {
    expect(escapeLikePrefix('alice42')).toBe('alice42');
  });
});
