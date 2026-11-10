// Pure module: no React Native or Expo imports, so Vitest can run it in Node.

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

type Slot = 'a' | 'b';
type Pointer = { slot: Slot; n: number };

/** The longest UTF-8 encoding of one code point. A chunk must fit at least that. */
const MAX_CODE_POINT_BYTES = 4;
const encoder = new TextEncoder();

/** SecureStore keys may contain only alphanumeric characters, `.`, `-` and `_`. */
function sanitizeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

function parsePointer(raw: string): Pointer | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { slot, n } = value as Record<string, unknown>;
    if (slot !== 'a' && slot !== 'b') return null;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) return null;
    return { slot, n };
  } catch {
    return null;
  }
}

/** Splits text into pieces of at most `maxBytes` UTF-8 bytes, never inside a code point. */
function splitByBytes(text: string, maxBytes: number): string[] {
  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  // for...of walks code points, so a surrogate pair always stays together.
  for (const char of text) {
    const size = encoder.encode(char).length;
    if (currentBytes + size > maxBytes) {
      chunks.push(current);
      current = '';
      currentBytes = 0;
    }
    current += char;
    currentBytes += size;
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Stores large values (the Supabase session) across several SecureStore entries, because some
 * iOS releases refuse values above about 2,048 bytes.
 *
 * Layout: `<key>` holds a pointer `{"slot":"a"|"b","n":<chunks>}`, and the chunks live at
 * `<key>.<slot>.<i>`. A write goes to the inactive slot and then flips the pointer, so a crash
 * or error part-way through leaves the previous value readable. A value that cannot be read
 * whole is cleared and reads as null: the user signs in again and never gets half a session.
 */
export function createChunkedStorage(kv: KeyValueStore, chunkBytes = 1_800): KeyValueStore {
  if (chunkBytes < MAX_CODE_POINT_BYTES) {
    throw new Error(`chunkBytes must be at least ${MAX_CODE_POINT_BYTES}`);
  }
  const chunkKey = (base: string, slot: Slot, index: number) => `${base}.${slot}.${index}`;

  /** Deletes a slot's chunks from `from` upward, until an index is missing. */
  async function clearSlot(base: string, slot: Slot, from = 0): Promise<void> {
    for (let i = from; (await kv.getItem(chunkKey(base, slot, i))) !== null; i += 1) {
      await kv.removeItem(chunkKey(base, slot, i));
    }
  }

  async function readPointer(base: string): Promise<Pointer | null> {
    const raw = await kv.getItem(base);
    return raw === null ? null : parsePointer(raw);
  }

  async function removeAll(base: string): Promise<void> {
    const pointer = await readPointer(base);
    // Drop the pointer first: without it, leftover chunks can never be read as a value.
    await kv.removeItem(base);
    for (const slot of ['a', 'b'] as const) {
      // Chunks below the pointer's count are deleted even across a gap, then anything beyond.
      const known = pointer?.slot === slot ? pointer.n : 0;
      for (let i = 0; i < known; i += 1) await kv.removeItem(chunkKey(base, slot, i));
      await clearSlot(base, slot, known);
    }
  }

  return {
    async getItem(key) {
      const base = sanitizeKey(key);
      const raw = await kv.getItem(base);
      if (raw === null) return null;
      const pointer = parsePointer(raw);
      if (!pointer) {
        await removeAll(base);
        return null;
      }
      let value = '';
      for (let i = 0; i < pointer.n; i += 1) {
        const chunk = await kv.getItem(chunkKey(base, pointer.slot, i));
        if (chunk === null) {
          await removeAll(base);
          return null;
        }
        value += chunk;
      }
      return value;
    },

    async setItem(key, value) {
      const base = sanitizeKey(key);
      const current = await readPointer(base);
      const target: Slot = current?.slot === 'a' ? 'b' : 'a';
      const chunks = splitByBytes(value, chunkBytes);

      for (const [i, chunk] of chunks.entries()) await kv.setItem(chunkKey(base, target, i), chunk);
      // Leftovers of an earlier interrupted write to this slot, beyond the new chunks.
      await clearSlot(base, target, chunks.length);
      const pointer: Pointer = { slot: target, n: chunks.length };
      await kv.setItem(base, JSON.stringify(pointer));

      if (current) {
        for (let i = 0; i < current.n; i += 1) {
          await kv.removeItem(chunkKey(base, current.slot, i));
        }
      }
    },

    async removeItem(key) {
      await removeAll(sanitizeKey(key));
    },
  };
}
