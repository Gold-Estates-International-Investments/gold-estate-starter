/**
 * Short-lived memory cache on the server for data every visitor needs (article list, region
 * counts). Fresh for `ttl`; after that the stored value is still served at once while it is
 * refreshed in the background, so no visitor waits. Failed loads are not stored.
 */
const store = new Map<string, { value: unknown; at: number; refreshing?: Promise<unknown> }>();

export async function memo<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  const now = Date.now();
  if (hit && now - hit.at < ttlMs) return hit.value as T;
  if (hit) {
    if (!hit.refreshing)
      hit.refreshing = load()
        .then((value) => {
          if (value != null) store.set(key, { value, at: Date.now() });
        })
        .catch(() => {})
        .finally(() => {
          const cur = store.get(key);
          if (cur) delete cur.refreshing;
        });
    return hit.value as T;
  }
  const value = await load();
  if (value != null) store.set(key, { value, at: now });
  return value;
}
