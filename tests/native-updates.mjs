import test from 'node:test';
import assert from 'node:assert/strict';
import { stageRelease, validateRelease, NATIVE_VERSION } from '../mobile/update-policy.mjs';
const hash = 'a'.repeat(64);
const release = { schemaVersion: 1, nativeVersion: NATIVE_VERSION, version: 'b'.repeat(64), sha256: hash, bytes: 100, url: `/updates/${hash}.zip` };
function fixture() {
  const events = [];
  const updater = {
    current: async () => ({ bundle: { id: 'builtin', version: NATIVE_VERSION } }),
    list: async () => ({ bundles: [] }), getNextBundle: async () => null,
    download: async options => { events.push(options); return { id: 'new' }; },
    next: async options => events.push(options),
  };
  return { updater, events, builtin: NATIVE_VERSION, release, localVersion: 'old', flush: async () => events.push('saved') };
}
test('a newer compatible bundle is checksum-verified and staged after saves finish', async () => {
  const f = fixture();
  assert.equal(await stageRelease(f), 'downloaded');
  assert.equal(f.events[0].checksum, hash);
  assert.deepEqual(f.events.slice(1), ['saved', { id: 'new' }]);
});
test('incompatible native versions cannot download or activate', async () => {
  const f = fixture(); f.builtin = 'old-native';
  await assert.rejects(stageRelease(f), /Incompatible/); assert.equal(f.events.length, 0);
});
test('cross-origin, HTTP, malformed hashes and oversized updates are rejected', () => {
  for (const mutation of [{ url: 'http://example.com/a.zip' }, { url: '//evil.example/a.zip' }, { sha256: 'bad' }, { bytes: 999999999 }]) {
    assert.throws(() => validateRelease({ ...release, ...mutation }, NATIVE_VERSION));
  }
});
test('the bundled version and an already active OTA version do not redownload', async () => {
  const f = fixture(); f.localVersion = release.version;
  assert.equal(await stageRelease(f), 'current');
  f.localVersion = 'old'; f.updater.current = async () => ({ bundle: { id: 'ota', version: release.version } });
  assert.equal(await stageRelease(f), 'current'); assert.equal(f.events.length, 0);
});
test('a failed version is not retried on every launch', async () => {
  const f = fixture(); f.updater.list = async () => ({ bundles: [{ version: release.version, status: 'error' }] });
  assert.equal(await stageRelease(f), 'failed-before'); assert.equal(f.events.length, 0);
});
test('an already queued update is not downloaded again', async () => {
  const f = fixture(); f.updater.getNextBundle = async () => ({ version: release.version });
  assert.equal(await stageRelease(f), 'staged'); assert.equal(f.events.length, 0);
});
test('a network or checksum failure never activates an update', async () => {
  const f = fixture(); f.updater.download = async () => { throw new Error('checksum mismatch'); };
  await assert.rejects(stageRelease(f), /checksum mismatch/); assert.equal(f.events.length, 0);
});
