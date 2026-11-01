export const UPDATE_ORIGIN = 'https://railatlas-6ae4931a.gongziming2025.chatgpt.site';
export const NATIVE_VERSION = 'native-4';

export function validateRelease(value, builtin) {
  if (!value || value.schemaVersion !== 1 || value.nativeVersion !== builtin) throw new Error('Incompatible native release');
  if (!/^[a-f0-9]{64}$/.test(value.version) || !/^[a-f0-9]{64}$/.test(value.sha256)) throw new Error('Invalid release digest');
  const url = new URL(value.url, UPDATE_ORIGIN);
  if (url.origin !== UPDATE_ORIGIN || url.pathname !== `/updates/${value.sha256}.zip` || url.search || url.hash) throw new Error('Untrusted bundle URL');
  if (!Number.isSafeInteger(value.bytes) || value.bytes <= 0 || value.bytes > 25 * 1024 * 1024) throw new Error('Invalid bundle size');
  return { ...value, url: url.href };
}

export async function stageRelease({ release, updater, localVersion, builtin, flush }) {
  const next = validateRelease(release, builtin);
  const current = await updater.current();
  if (next.version === current.bundle.version || (current.bundle.id === 'builtin' && next.version === localVersion)) return 'current';
  const { bundles } = await updater.list();
  if (bundles.some(b => b.version === next.version && b.status === 'error')) return 'failed-before';
  const pending = await updater.getNextBundle();
  if (pending?.version === next.version) return 'staged';
  const cached = bundles.find(b => b.version === next.version && ['success', 'pending'].includes(b.status));
  const bundle = cached || await updater.download({ url: next.url, version: next.version, checksum: next.sha256 });
  await flush();
  await updater.next({ id: bundle.id });
  return 'downloaded';
}
