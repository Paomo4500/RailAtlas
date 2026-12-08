// A synchronous view for the existing UI, backed by ordered native writes.
export const storageKeys = ['railatlas-favorites', 'railatlas-favorites-v2', 'railatlas-compare'];

export async function createStorage(preferences, fallback, onError = console.error) {
  const values = new Map();
  let pending = Promise.resolve();
  function persist(key, value) {
    pending = pending.then(() => preferences.set({ key, value })).catch(onError);
  }
  await Promise.all(storageKeys.map(async key => {
    // A bridge read failure must not turn existing native favorites into an empty list.
    const { value } = await preferences.get({ key });
    let current = value;
    if (current === null) {
      try { current = fallback.getItem(key); } catch { /* native store remains authoritative */ }
      if (current !== null) persist(key, current);
    }
    if (current !== null) values.set(key, current);
  }));
  return {
    getItem: key => values.get(key) ?? null,
    setItem(key, value) {
      if (!storageKeys.includes(key)) throw new Error('Unsupported storage key: ' + key);
      value = String(value);
      values.set(key, value);
      try { fallback.setItem(key, value); } catch { /* native persistence still works */ }
      persist(key, value);
    },
    flush: () => pending,
  };
}
