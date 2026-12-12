/** In-memory stand-in for a Workers KV namespace, with expiry on the (mockable) Date clock. */
type Entry = { value: string; expiresAt?: number; metadata?: unknown };
export function memoryKv() {
  const entries = new Map<string, Entry>();
  const live = (key: string) => {
    const entry = entries.get(key);
    if (entry?.expiresAt !== undefined && entry.expiresAt <= Date.now() / 1000) { entries.delete(key); return undefined; }
    return entry;
  };
  return {
    entries,
    async get(key: string, options?: unknown) {
      const entry = live(key);
      if (!entry) return null;
      const type = typeof options === 'string' ? options : (options as { type?: string } | undefined)?.type;
      return type === 'json' ? JSON.parse(entry.value) : entry.value;
    },
    async getWithMetadata(key: string, options?: unknown) {
      return { value: await this.get(key, options), metadata: live(key)?.metadata ?? null };
    },
    async put(key: string, value: string, options: { expirationTtl?: number; expiration?: number; metadata?: unknown } = {}) {
      if (typeof value !== 'string') throw new TypeError('memoryKv stores strings only');
      const expiresAt = options.expiration ?? (options.expirationTtl ? Date.now() / 1000 + options.expirationTtl : undefined);
      entries.set(key, { value, expiresAt, metadata: options.metadata });
    },
    async delete(key: string) { entries.delete(key); },
    async list(options: { prefix?: string; limit?: number; cursor?: string } = {}) {
      const names = [...entries.keys()].filter(key => live(key) && key.startsWith(options.prefix ?? '')).sort();
      const start = options.cursor ? Number(options.cursor) : 0;
      const limit = options.limit ?? 1000;
      const page = names.slice(start, start + limit);
      const done = start + limit >= names.length;
      return { keys: page.map(name => ({ name, expiration: entries.get(name)?.expiresAt, metadata: entries.get(name)?.metadata })),
        list_complete: done, ...(done ? {} : { cursor: String(start + limit) }) };
    },
  };
}
