import test from 'node:test';
import assert from 'node:assert/strict';
import { createStorage } from '../mobile/storage.mjs';

function fixture(initial = []) {
  const disk = new Map(initial);
  const preferences = {
    async get({ key }) { return { value: disk.get(key) ?? null }; },
    async set({ key, value }) { await new Promise(resolve => setTimeout(resolve, 1)); disk.set(key, value); },
  };
  const web = new Map();
  const fallback = { getItem: key => web.get(key) ?? null, setItem: (key, value) => web.set(key, value) };
  return { disk, web, preferences, fallback };
}

test('native favorites survive a client restart with cleared WebKit storage', async () => {
  const f = fixture();
  const first = await createStorage(f.preferences, f.fallback);
  first.setItem('railatlas-favorites-v2', '[{"id":"ice-4","addedAt":1}]');
  await first.flush();
  f.web.clear();
  const second = await createStorage(f.preferences, f.fallback);
  assert.equal(second.getItem('railatlas-favorites-v2'), '[{"id":"ice-4","addedAt":1}]');
});

test('rapid add/remove writes preserve the final state', async () => {
  const f = fixture();
  const storage = await createStorage(f.preferences, f.fallback);
  storage.setItem('railatlas-compare', '["ice-4"]');
  storage.setItem('railatlas-compare', '["ice-4","cr400af"]');
  storage.setItem('railatlas-compare', '[]');
  await storage.flush();
  assert.equal(f.disk.get('railatlas-compare'), '[]');
});

test('legacy storage migrates only when the native value is absent', async () => {
  const f = fixture([['railatlas-favorites-v2', '[]']]);
  f.web.set('railatlas-favorites-v2', '["stale"]');
  f.web.set('railatlas-favorites', '["ice"]');
  const storage = await createStorage(f.preferences, f.fallback);
  await storage.flush();
  assert.equal(storage.getItem('railatlas-favorites-v2'), '[]');
  assert.equal(f.disk.get('railatlas-favorites'), '["ice"]');
});

test('failed native reads prevent initialization and overwriting existing favorites', async () => {
  const f = fixture([['railatlas-favorites-v2', '["ice-4"]']]);
  f.preferences.get = async () => { throw new Error('bridge unavailable'); };
  await assert.rejects(createStorage(f.preferences, f.fallback), /bridge unavailable/);
  assert.equal(f.disk.get('railatlas-favorites-v2'), '["ice-4"]');
});

test('WebKit storage may be unavailable while native storage still works', async () => {
  const f = fixture();
  const denied = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const storage = await createStorage(f.preferences, denied);
  storage.setItem('railatlas-compare', '["ice-4"]');
  await storage.flush();
  assert.equal(f.disk.get('railatlas-compare'), '["ice-4"]');
});
