import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createNavigation, tabs, isBackSwipe, canonicalRoute } from '../mobile/navigation.mjs';

// Exercise the actual shell with a deterministic animation clock and a native bridge.
function fixture(initial = '#/') {
  const frames = [], observers = [], listeners = {}, calls = [], states = [], completions = [];
  let revision = 1, anchorY = 100;
  const classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  const element = () => ({ style: { setProperty() {} }, classList, addEventListener() {},
    setAttribute() {}, querySelectorAll: () => [] });
  const app = element();
  const search = { getBoundingClientRect: () => ({x:20,y:anchorY,width:360,height:68}),
    querySelector: () => ({ value: '' }) };
  const bridge = {
    addListener: async (name, callback) => { listeners[name] = callback; },
    getLayout: async () => ({revision}),
    setState: async payload => { states.push(payload); return {bottomSafe:34,nativeBack:true}; },
    completeBack: async () => {completions.push(true);},
    setForms: async payload => { calls.push(payload); return {accepted:payload.revision === revision}; }
  };
  const document = {
    body: {...element(), append() {}}, documentElement: element(),
    getElementById: id => id === 'app' ? app : null,
    createElement: element, addEventListener() {},
    querySelector: selector => selector === '.unified-home .search-shell' ? search : null
  };
  const location = {hash:initial};
  const context = { document, console, performance, HashChangeEvent: class {},
    history: {replaceState: (_, __, route) => {location.hash = route;}}, createNavigation, tabs, isBackSwipe, canonicalRoute,
    location, matchMedia: () => ({matches:false}),
    Capacitor: {isNativePlatform: () => true, isPluginAvailable: () => true}, registerPlugin: () => bridge,
    window: {scrollY:0, addEventListener() {}, dispatchEvent() {}, scrollTo() {}}, requestAnimationFrame: cb => frames.push(cb),
    MutationObserver: class {observe() {}},
    ResizeObserver: class {constructor(cb) {observers.push(cb);} observe() {}},
  };
  const source = fs.readFileSync(new URL('../mobile/shell.js', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '').replace('export function', 'function');
  vm.createContext(context);
  vm.runInContext(source + '\ninstallMobileShell();', context);
  const tick = async () => { const batch = frames.splice(0); batch.forEach(cb=>cb()); await new Promise(setImmediate); };
  return {calls, listeners, observers, tick, states, completions, location, setRevision: n => revision = n, setY: n => anchorY = n};
}

test('startup measures native controls after two layout frames with the current native revision', async () => {
  const f = fixture();
  await f.tick(); // Listener and layout handshake completes, then schedules measurement.
  assert.equal(f.calls.length, 0);
  await f.tick();
  assert.equal(f.calls.length, 0);
  await f.tick();
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].revision, 1);
  assert.equal(f.calls[0].forms[0].rect.y, 100);
});

test('a safe-area change during startup is measured with the newer revision and anchor', async () => {
  const f = fixture();
  await f.tick();
  f.setRevision(2); f.setY(162);
  f.listeners.layout({revision:2});
  await f.tick(); await f.tick();
  assert.equal(f.calls[0].revision, 2);
  assert.equal(f.calls[0].forms[0].rect.y, 162);
});

test('rejected old coordinates are remeasured and body layout changes resync without a resize event', async () => {
  const f = fixture();
  await f.tick();
  f.setRevision(3); // Native layout changes before its notification reaches JS.
  await f.tick(); await f.tick();
  assert.equal(f.calls[0].revision, 1);
  await f.tick(); await f.tick();
  assert.equal(f.calls[1].revision, 3);
  f.setY(180);
  f.observers.forEach(cb=>cb());
  await f.tick(); await f.tick();
  assert.equal(f.calls.at(-1).forms[0].rect.y, 180);
});


test('native back removes the outgoing page button before releasing the native cover after form restoration', async () => {
  const f = fixture('#/series/ice-4');
  await f.tick(); await f.tick(); await f.tick();
  assert.equal(f.states.at(-1).previousRoute, '#/');
  assert.equal(f.states.at(-1).route, '#/series/ice-4');
  const back = f.listeners.back();
  assert.equal(f.location.hash, '#/');
  assert.equal(f.states.at(-1).previousRoute, undefined);
  assert.equal(f.completions.length, 0);
  await f.tick(); await f.tick();
  assert.equal(f.completions.length, 0, 'the native cover must stay until target controls and final paint');
  for (let i = 0; i < 6; i++) await f.tick();
  await back;
  assert.equal(f.completions.length, 1);
});
