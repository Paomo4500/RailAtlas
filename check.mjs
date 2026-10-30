import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const data = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const storage = new Map();
const context = {
  window: { RA: data }, document: { getElementById: () => ({}), documentElement: {} },
  localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) },
  URLSearchParams, Date, Set, CSS: { escape: s => s }
};
vm.createContext(context);
const source = fs.readFileSync('app.js', 'utf8').split('  var trayCollapsed =')[0];
vm.runInContext(source + '\nwindow.testAPI = { filterModels, searchModels, favorites, comparisons, seriesCountries, seriesTypes, buildDiscoverOrder, pageCompare, pageExplore };})();', context);
const api = context.window.testAPI;
let count = 0;
function check(name, fn) { fn(); count++; console.log('PASS', name); }
const empty = () => ({countries:[], types:[], mfrs:[], ops:[], active:false});
check('exact variant ranks first', () => assert.equal(api.searchModels('CR400AF-A')[0].m.s, 'cr400af-a'));
check('partial model search finds related variants', () => assert.ok(api.searchModels('CR400').length >= 4));
check('English manufacturer alias is searchable', () => assert.ok(api.searchModels('Siemens').some(x => x.m.mf.some(m => m[0] === 'siemens-mobility'))));
check('Chinese manufacturer search works', () => assert.ok(api.searchModels('西门子').length));
check('English name search works', () => assert.ok(api.searchModels('ICE 4').length));
check('minor typo is tolerated', () => assert.equal(api.searchModels('CR400AX')[0].reason, '近似拼写'));
check('related branding search works', () => assert.ok(api.searchModels('复兴号').some(x => x.m.s === 'cr400af')));
check('unmatched search stays empty', () => assert.equal(api.searchModels('zzzz-no-such-train').length, 0));
check('series has correct primary class', () => assert.equal(api.seriesTypes(data.series.find(s => s.s === 'cr400af'))[0], 'emu'));
check('operator IDs match name-based original data', () => {
  const items = api.filterModels({...empty(),ops:['db-cargo']});
  assert.ok(items.length); assert.ok(items.every(m => m.op.some(o => o[0] === '德国铁路货运公司')));
});
check('OR inside country; AND across country and type', () => {
  const items = api.filterModels({...empty(),countries:['CN','DE'],types:['loco'], mfrs:['siemens-mobility']});
  assert.ok(items.length); assert.ok(items.every(m => m.mf.some(mf => mf[0] === 'siemens-mobility') && m.cat.includes('locomotive')));
});
check('active filter excludes retired stock', () => assert.ok(api.filterModels({...empty(),active:true}).every(m => ['in_service','limited'].includes(m.st))));
check('all 47 series appear once in discovery', () => {
  const list=api.buildDiscoverOrder(data.series,{strategy:'legacy-mixed'},'2026-10-30','test');
  assert.equal(list.length,47); assert.equal(new Set(list.map(s=>s.s)).size,47);
});
check('daily ordering policy can be changed independently', () => {
  const first=api.buildDiscoverOrder(data.series,{strategy:'daily'},'2026-10-30','a');
  const second=api.buildDiscoverOrder(data.series,{strategy:'daily'},'2026-10-30','b');
  assert.equal(JSON.stringify(first),JSON.stringify(second));
});
check('legacy model favorites migrate to one series', () => {
  storage.set('railatlas-favorites',JSON.stringify(['cr400af','cr400af-a','ice-4']));
  const list=api.favorites(); assert.equal(list.length,2); assert.equal(list[0].id,'ice');
});
check('favorites are ordered by saved time', () => {
  storage.set('railatlas-favorites',JSON.stringify([{id:'cr400af',addedAt:2},{id:'ice',addedAt:5}]));
  assert.equal(api.favorites()[0].id,'ice');
});
check('saved comparison validates IDs, uniqueness and limit', () => {
  storage.set('railatlas-compare',JSON.stringify(['cr400af','bad-id','cr400af','ice-4','br-101','cr400bf']));
  const list=api.comparisons(); assert.equal(list.length,3); assert.equal(new Set(list).size,3);
});
check('comparison renders full parameter definitions', () => {
  const html=api.pageCompare(new URLSearchParams()); assert.ok(html.includes('转向架')); assert.ok(html.includes('车轮直径')); assert.ok(html.includes('仅看差异'));
});
check('explore country + type AND logic', () => {
  const html=api.pageExplore(new URLSearchParams('country=DE&type=loco'));
  const ids=[...html.matchAll(/data-series="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(ids.length); assert.ok(ids.every(id=>api.seriesCountries(data.series.find(s=>s.s===id)).includes('DE') && api.seriesTypes(data.series.find(s=>s.s===id)).includes('loco')));
});
check('unknown filters produce honest empty result', () => assert.ok(api.pageExplore(new URLSearchParams('country=XX')).includes('暂无符合条件')));
console.log(`${count} logic checks passed.`);
