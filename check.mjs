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
vm.runInContext(source + '\nwindow.testAPI = { searchModels, favorites, comparisons, seriesCountries, seriesTypes, buildDiscoverOrder, pageCompare, pageExplore, resolveSeriesTarget, migrateFavoriteEntries };})();', context);
const api = context.window.testAPI;
let count = 0;
function check(name, fn) { fn(); count++; console.log('PASS', name); }
check('exact variant ranks first', () => assert.equal(api.searchModels('CR400AF-A')[0].m.s, 'cr400af-a'));
check('partial model search finds related variants', () => assert.ok(api.searchModels('CR400').length >= 4));
check('English manufacturer alias is searchable', () => assert.ok(api.searchModels('Siemens').some(x => x.m.mf.some(m => m[0] === 'siemens-mobility'))));
check('Chinese manufacturer search works', () => assert.ok(api.searchModels('西门子').length));
check('English name search works', () => assert.ok(api.searchModels('ICE 4').length));
check('minor typo is tolerated', () => assert.equal(api.searchModels('CR400AX')[0].reason, '近似拼写'));
check('related branding search works', () => assert.ok(api.searchModels('复兴号').some(x => x.m.s === 'cr400af')));
check('unmatched search stays empty', () => assert.equal(api.searchModels('zzzz-no-such-train').length, 0));
check('series has correct primary class', () => assert.equal(api.seriesTypes(data.series.find(s => s.s === 'cr400af'))[0], 'emu'));
check('all distinct models appear once in discovery', () => {
  const list=api.buildDiscoverOrder(data.series,{strategy:'legacy-mixed'},'2026-10-30','test');
  assert.equal(list.length,data.models.length); assert.equal(new Set(list.map(s=>s.s)).size,data.models.length);
});
check('daily ordering policy can be changed independently', () => {
  const first=api.buildDiscoverOrder(data.series,{strategy:'daily'},'2026-10-30','a');
  const second=api.buildDiscoverOrder(data.series,{strategy:'daily'},'2026-10-30','b');
  assert.equal(JSON.stringify(first),JSON.stringify(second));
});
check('legacy model favorites remain independently saved', () => {
  storage.set('railatlas-favorites',JSON.stringify(['cr400af','cr400af-a','ice-4']));
  const list=api.favorites(); assert.equal(list.length,3); assert.equal(list[0].id,'ice-4');
});
check('favorites are ordered by saved time', () => {
  storage.set('railatlas-favorites',JSON.stringify([{id:'cr400af',addedAt:2},{id:'ice',addedAt:5}]));
  assert.equal(api.favorites()[0].id,'ice-1');
});
check('legacy family favorites retain every previously included model', () => {
  const migrated=api.migrateFavoriteEntries([{id:'ice',addedAt:42}]);
  assert.equal(migrated.length,7); assert.ok(migrated.every(x=>x.addedAt===42));
  assert.ok(migrated.some(x=>x.id==='ice-1')); assert.ok(migrated.some(x=>x.id==='ice-4'));
});
check('new favorites do not expand again after individual cancellation', () => {
  storage.set('railatlas-favorites-v2',JSON.stringify([{id:'cr400af',addedAt:10}]));
  assert.equal(api.favorites().length,1); assert.equal(api.favorites()[0].id,'cr400af');
  storage.set('railatlas-favorites-v2','[]'); assert.equal(api.favorites().length,0);
});
check('every original variant deep link resolves to its own page', () => {
  for(const [old,ids] of Object.entries(data.legacySeries)) for(const id of ids) assert.equal(api.resolveSeriesTarget(old,id),id);
  assert.equal(api.resolveSeriesTarget('ice',null),'ice-1');
});
check('all records have a unique independent page and correct photo', () => {
  assert.equal(data.series.length,data.models.length);
  for(const m of data.models){
    const entry=data.series.find(s=>s.s===m.sr);
    assert.equal(entry.s,m.s); assert.equal(entry.ms.length,1); assert.equal(entry.ms[0],m.s);
    assert.equal(entry.ct,m.md.length?(m.md[0][1]||m.md[0][0]):null);
  }
});
check('ICE generations appear separately in classification results', () => {
  const html=api.pageExplore(new URLSearchParams('country=DE&type=emu'));
  for(const id of ['ice-1','ice-2','ice-3','ice-4','ice-t','ice-td','ice-3-velaro-d']) assert.ok(html.includes('data-series="'+id+'"'));
  assert.ok(!html.includes('data-series="ice"'));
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
