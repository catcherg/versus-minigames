import { describe, expect, it } from 'vitest';

import { createChunkedStorage, type KeyValueStore } from './chunked-storage';

/** In-memory store that counts writes and can fail after a number of them. */
function memoryStore() {
  const data = new Map<string, string>();
  let writes = 0;
  let failAfterWrites = Infinity;
  const kv: KeyValueStore = {
    getItem: (key) => Promise.resolve(data.get(key) ?? null),
    setItem: (key, value) => {
      if (writes >= failAfterWrites) return Promise.reject(new Error('disk gone'));
      writes += 1;
      data.set(key, value);
      return Promise.resolve();
    },
    removeItem: (key) => {
      data.delete(key);
      return Promise.resolve();
    },
  };
  return {
    kv,
    data,
    failAfter: (n: number) => {
      failAfterWrites = writes + n;
    },
    heal: () => {
      failAfterWrites = Infinity;
    },
  };
}

const bytes = (text: string) => new TextEncoder().encode(text).length;
const KEY = 'sb-test-auth-token';

describe('createChunkedStorage', () => {
  it('round-trips a 5 KB ASCII value in chunks of at most 1,800 bytes', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store.kv);
    const value = 'abcdefghij'.repeat(500);
    await storage.setItem(KEY, value);
    expect(await storage.getItem(KEY)).toBe(value);
    expect(store.data.size).toBeGreaterThan(3);
    for (const chunk of store.data.values()) expect(bytes(chunk)).toBeLessThanOrEqual(1_800);
  });

  it('round-trips multi-byte text without splitting a code point', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store.kv, 10);
    const value = 'héllo wörld 😀🎯 日本語 '.repeat(20);
    await storage.setItem(KEY, value);
    expect(await storage.getItem(KEY)).toBe(value);
    for (const [key, chunk] of store.data) {
      if (key === KEY) continue;
      expect(bytes(chunk)).toBeLessThanOrEqual(10);
      // A split surrogate pair would not survive an encode/decode round trip.
      expect(new TextDecoder().decode(new TextEncoder().encode(chunk))).toBe(chunk);
    }
  });

  it('round-trips an empty string', async () => {
    const storage = createChunkedStorage(memoryStore().kv);
    await storage.setItem(KEY, '');
    expect(await storage.getItem(KEY)).toBe('');
  });

  it('returns the newest value after several writes', async () => {
    const storage = createChunkedStorage(memoryStore().kv, 8);
    for (const value of ['first value', 'second, longer value', 'third']) {
      await storage.setItem(KEY, value);
      expect(await storage.getItem(KEY)).toBe(value);
    }
  });

  it("removes the old slot's chunks when a value shrinks", async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store.kv, 10);
    await storage.setItem(KEY, 'x'.repeat(95));
    await storage.setItem(KEY, 'short');
    expect(await storage.getItem(KEY)).toBe('short');
    expect(store.data.size).toBe(2); // the pointer and one chunk
  });

  it('removeItem deletes every key of the item', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store.kv, 10);
    await storage.setItem(KEY, 'x'.repeat(95));
    await storage.setItem(KEY, 'y'.repeat(45));
    await storage.removeItem(KEY);
    expect(store.data.size).toBe(0);
    expect(await storage.getItem(KEY)).toBeNull();
  });

  it('returns null for a missing item', async () => {
    expect(await createChunkedStorage(memoryStore().kv).getItem(KEY)).toBeNull();
  });

  it('keeps the previous value readable when a write fails part-way', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store.kv, 10);
    await storage.setItem(KEY, 'previous session value');
    store.failAfter(2);
    await expect(storage.setItem(KEY, 'n'.repeat(80))).rejects.toThrow('disk gone');
    expect(await storage.getItem(KEY)).toBe('previous session value');

    // And the next write still works, over the half-written slot.
    store.heal();
    await storage.setItem(KEY, 'after recovery');
    expect(await storage.getItem(KEY)).toBe('after recovery');
    expect(store.data.size).toBe(3); // pointer + two 10-byte chunks, no leftovers
  });

  it('clears the item when a chunk under the pointer is missing', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store.kv, 10);
    await storage.setItem(KEY, 'x'.repeat(35));
    const chunkKey = [...store.data.keys()].find((key) => key !== KEY && key.endsWith('.1'));
    expect(chunkKey).toBeDefined();
    store.data.delete(chunkKey as string);
    expect(await storage.getItem(KEY)).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it('clears the item when the pointer is not valid', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store.kv);
    for (const pointer of ['not json', '{"slot":"c","n":1}', '{"slot":"a","n":-1}', '[]']) {
      store.data.set(KEY, pointer);
      expect(await storage.getItem(KEY)).toBeNull();
      expect(store.data.size).toBe(0);
    }
  });

  it('keeps items with different keys apart', async () => {
    const storage = createChunkedStorage(memoryStore().kv, 10);
    await storage.setItem('one', 'value of the first item');
    await storage.setItem('two', 'value of the second item');
    await storage.removeItem('one');
    expect(await storage.getItem('one')).toBeNull();
    expect(await storage.getItem('two')).toBe('value of the second item');
  });

  it('only uses key characters SecureStore allows', async () => {
    const store = memoryStore();
    const storage = createChunkedStorage(store.kv, 10);
    await storage.setItem('sb-127.0.0.1:54321/auth token', 'x'.repeat(25));
    expect(await storage.getItem('sb-127.0.0.1:54321/auth token')).toBe('x'.repeat(25));
    for (const key of store.data.keys()) expect(key).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it('rejects a chunk size too small for one character', () => {
    expect(() => createChunkedStorage(memoryStore().kv, 3)).toThrow();
  });
});
