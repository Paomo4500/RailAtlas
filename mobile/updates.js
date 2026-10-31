import { CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { UPDATE_ORIGIN, stageRelease } from './update-policy.mjs';

// Injected by prepare-ios.mjs, identical for a native build and its downloadable bundle.
const localVersion = __RA_RELEASE__;
export async function enableUpdates() {
  // Only confirm health after data, storage and the actual page rendered successfully.
  if (!document.querySelector('#main')) throw new Error('Page has not rendered');
  await CapacitorUpdater.notifyAppReady();
  const builtin = (await CapacitorUpdater.getBuiltinVersion()).version;
  let running = false;
  let lastCheck = 0;
  async function check() {
    if (running || Date.now() - lastCheck < 60_000) return;
    running = true;
    lastCheck = Date.now();
    try {
      const response = await CapacitorHttp.get({
        url: `${UPDATE_ORIGIN}/updates/latest.json?t=${Date.now()}`,
        connectTimeout: 10000, readTimeout: 15000, responseType: 'json',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (response.status !== 200) throw new Error('Update service unavailable');
      const release = typeof response.data === 'string' ? JSON.parse(response.data) : response.data;
      const result = await stageRelease({ release, updater: CapacitorUpdater, builtin, localVersion, flush: () => window.RAStorage.flush() });
      console.info('RailAtlas update:', result);
    } catch (error) {
      // Offline or invalid updates never block opening the installed content.
      console.info('RailAtlas retained current version:', error.message);
    } finally { running = false; }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  setInterval(() => { if (document.visibilityState === 'visible') check(); }, 5 * 60_000);
  check();
}
