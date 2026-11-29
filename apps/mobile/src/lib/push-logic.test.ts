import { describe, expect, it } from 'vitest';

import { isExpoPushToken, matchIdOf, notificationRoute, readEasProjectId } from './push-logic';

describe('notificationRoute', () => {
  const ID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

  it('allows the routes the server sends', () => {
    expect(notificationRoute({ url: '/friends' })).toBe('/friends');
    for (const url of [`/challenge/${ID}`, `/match/${ID}`, `/match/${ID}/results`]) {
      expect(notificationRoute({ url })).toBe(url);
    }
    expect(notificationRoute({ url: `/match/${ID.toUpperCase()}` })).toBe(
      `/match/${ID.toUpperCase()}`,
    );
  });

  it('follows a match route only when it is exactly a match id', () => {
    const bad = [
      '/match/../debug',
      '/match/',
      '/match/abc',
      `/match/${ID}/`,
      `/match/${ID}/results?x=1`,
      `/match/${ID}/results/extra`,
      `/match/${ID}#x`,
      `/match/${ID}/../../debug`,
      `/challenge/${ID}/results`,
      `/challenges/${ID}`,
      `https://evil.example/match/${ID}`,
      `//evil.example/match/${ID}`,
      ` /match/${ID}`,
      `/match/${ID}\n`,
      `/match/${ID}x`,
    ];
    for (const url of bad) expect(notificationRoute({ url }), url).toBeNull();
  });

  it('returns null for anything else: a push can never open an arbitrary link', () => {
    const bad: unknown[] = [
      undefined,
      null,
      'friends',
      {},
      { url: 42 },
      { url: '/profile' },
      { url: '/friends/../rules' },
      { url: 'https://evil.example/friends' },
      { url: 'versus://i/0123456789' },
      { URL: '/friends' },
    ];
    for (const data of bad) expect(notificationRoute(data), JSON.stringify(data)).toBeNull();
  });
});

describe('matchIdOf', () => {
  const ID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

  it('finds the match id in a challenge or match route', () => {
    expect(matchIdOf(`/challenge/${ID}`)).toBe(ID);
    expect(matchIdOf(`/match/${ID}`)).toBe(ID);
    expect(matchIdOf(`/match/${ID}/results`)).toBe(ID);
  });

  it('is null for a route without one', () => {
    expect(matchIdOf('/friends')).toBeNull();
    expect(matchIdOf('/match/not-an-id')).toBeNull();
  });
});

describe('readEasProjectId', () => {
  it('prefers extra.eas.projectId, then the EAS config', () => {
    expect(readEasProjectId({ eas: { projectId: 'from-extra' } }, { projectId: 'from-eas' })).toBe(
      'from-extra',
    );
    expect(readEasProjectId({}, { projectId: 'from-eas' })).toBe('from-eas');
    expect(readEasProjectId(undefined, { projectId: 'from-eas' })).toBe('from-eas');
  });

  it('returns null when no project id is configured (task 0.7 not done yet)', () => {
    for (const [extra, eas] of [
      [undefined, undefined],
      [{}, null],
      [{ eas: {} }, {}],
      [{ eas: { projectId: '' } }, { projectId: '' }],
      [{ eas: { projectId: 7 } }, undefined],
    ] as [unknown, unknown][]) {
      expect(readEasProjectId(extra, eas)).toBeNull();
    }
  });
});

describe('isExpoPushToken', () => {
  it('matches the shape the push_tokens table accepts', () => {
    expect(isExpoPushToken('ExponentPushToken[abc123]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[abc123]')).toBe(true);
    for (const bad of [
      '',
      'abc',
      'ExponentPushToken[]',
      'ExponentPushToken[abc',
      `ExponentPushToken[${'x'.repeat(250)}]`,
    ]) {
      expect(isExpoPushToken(bad), bad.slice(0, 30)).toBe(false);
    }
  });
});
