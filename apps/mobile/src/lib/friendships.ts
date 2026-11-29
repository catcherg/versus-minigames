// Pure module: no React Native or Expo imports, so Vitest can run it in Node.

/** A `friendships` row as the app reads it under RLS (only rows the user is part of). */
export type FriendshipRow = {
  user_a: string;
  user_b: string;
  requested_by: string;
  status: 'pending' | 'accepted';
  created_at: string;
  accepted_at: string | null;
};

export type ClassifiedFriendships = {
  /** People who asked me and wait for my answer. */
  incoming: string[];
  /** People I asked who have not answered yet. */
  outgoing: string[];
  friends: string[];
};

/**
 * Splits my friendship rows into the three lists the Friends tab shows. Each list holds the
 * other person's id, newest first: requests by when they were sent, friends by when accepted.
 */
export function classifyFriendships(rows: FriendshipRow[], myId: string): ClassifiedFriendships {
  const entries: { list: keyof ClassifiedFriendships; id: string; at: string }[] = [];
  for (const row of rows) {
    if (row.user_a !== myId && row.user_b !== myId) continue;
    const other = row.user_a === myId ? row.user_b : row.user_a;
    if (row.status === 'accepted') {
      entries.push({ list: 'friends', id: other, at: row.accepted_at ?? row.created_at });
    } else {
      const list = row.requested_by === myId ? 'outgoing' : 'incoming';
      entries.push({ list, id: other, at: row.created_at });
    }
  }
  // ISO timestamps from Postgres compare correctly as strings. The sort is stable.
  entries.sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0));

  const result: ClassifiedFriendships = { incoming: [], outgoing: [], friends: [] };
  for (const entry of entries) result[entry.list].push(entry.id);
  return result;
}

/**
 * Escapes text for the start of a LIKE pattern. `_` is legal in usernames and is a LIKE
 * wildcard, so `a_b` would otherwise also match `axb`.
 */
export function escapeLikePrefix(query: string): string {
  return query.replace(/[\\%_]/g, (char) => `\\${char}`);
}
