import { Preferences } from '@capacitor/preferences';
import { Browser } from '@capacitor/browser';
import { createStorage } from './storage.mjs';
import { enableUpdates } from './updates.js';
import { installMobileShell } from './shell.js';

async function start() {
  window.RAStorage = await createStorage(Preferences, window.localStorage, error => {
    console.error('Native storage failed', error);
    let notice = document.getElementById('native-save-error');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'native-save-error';
      notice.setAttribute('role', 'alert');
      document.body.append(notice);
    }
    notice.textContent = '收藏保存失败，请保留 App 并稍后重试。';
  });
  document.addEventListener('click', async event => {
    const link = event.target.closest('a[href]');
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (!['https:', 'http:'].includes(url.protocol)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    try { await Browser.open({ url: url.href, presentationStyle: 'pageSheet' }); }
    catch (error) { console.error('Cannot open reference', error); }
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') window.RAStorage.flush();
  });
  window.RANative = true;
  await import('../app.js');
  installMobileShell();
  enableUpdates().catch(error => console.error('Update initialization failed', error));
}

start().catch(error => {
  console.error('RailAtlas startup failed', error);
  const panel = document.createElement('main');
  panel.className = 'native-startup-error';
  const title = document.createElement('h1');
  title.textContent = '暂时无法读取收藏';
  const text = document.createElement('p');
  text.textContent = '请重新打开 App。已保存资料不会被覆盖。';
  const retry = document.createElement('button');
  retry.textContent = '重试';
  retry.onclick = () => location.reload();
  panel.append(title, text, retry);
  document.getElementById('app').replaceChildren(panel);
});
