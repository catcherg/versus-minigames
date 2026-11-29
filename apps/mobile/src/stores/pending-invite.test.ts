import { describe, expect, it } from 'vitest';

import type { KeyValueStore } from '../lib/chunked-storage';

import { createPendingInviteStore, PENDING_INVITE_KEY } from './pending-invite';

function memoryKv(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const kv: KeyValueStore = {
    getItem: (key) => Promise.resolve(data.get(key) ?? null),
    setItem: (key, value) => {
      data.set(key, value);
      return Promise.resolve();
    },
    removeItem: (key) => {
      data.delete(key);
      return Promise.resolve();
    },
  };
  return { kv, data };
}

const CODE = '0123456789';

describe('pending invite store', () => {
  it('is empty at first', async () => {
    expect(await createPendingInviteStore(memoryKv().kv).get()).toBeNull();
  });

  it('remembers a code, also for a new store on the same storage (app restart)', async () => {
    const { kv, data } = memoryKv();
    const store = createPendingInviteStore(kv);
    await store.set(CODE);
    expect(await store.get()).toBe(CODE);
    expect(data.get(PENDING_INVITE_KEY)).toBe(CODE);
    expect(await createPendingInviteStore(kv).get()).toBe(CODE);
  });

  it('clear forgets the code in memory and in storage', async () => {
    const { kv, data } = memoryKv();
    const store = createPendingInviteStore(kv);
    await store.set(CODE);
    await store.clear();
    expect(await store.get()).toBeNull();
    expect(data.size).toBe(0);
  });

  it('ignores and removes a stored value that is not an invite code', async () => {
    const { kv, data } = memoryKv({ [PENDING_INVITE_KEY]: 'not a code' });
    expect(await createPendingInviteStore(kv).get()).toBeNull();
    expect(data.size).toBe(0);
  });

  it('refuses to store something that is not an invite code', async () => {
    const { kv, data } = memoryKv();
    await createPendingInviteStore(kv).set('nope');
    expect(data.size).toBe(0);
  });

  it('still works for this session when storage fails', async () => {
    const broken: KeyValueStore = {
      getItem: () => Promise.reject(new Error('keychain locked')),
      setItem: () => Promise.reject(new Error('keychain locked')),
      removeItem: () => Promise.reject(new Error('keychain locked')),
    };
    const store = createPendingInviteStore(broken);
    await store.set(CODE);
    expect(await store.get()).toBe(CODE);
    await store.clear();
    expect(await store.get()).toBeNull();
  });

  it('uses a key SecureStore allows', () => {
    expect(PENDING_INVITE_KEY).toMatch(/^[A-Za-z0-9._-]+$/);
  });
});
