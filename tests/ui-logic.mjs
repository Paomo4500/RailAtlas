// Pure rendering/logic regression tests. Synthetic records exist only in memory.
// Real browser event handling and external-image availability need a separate smoke test.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const data = JSON.parse(fs.readFileSync(new URL('data.json', root), 'utf8'));
const appSource = fs.readFileSync(new URL('app.js', root), 'utf8');
const cut = appSource.indexOf('  var trayCollapsed =');
assert.ok(cut > 0, 'app.js VM extraction point must remain available');
const exported = [
  'pageSeries', 'pageExplore', 'pageSearch', 'pageVehicles', 'pageFavorites',
  'pageCompare', 'searchModels', 'favorites', 'comparisons', 'resolveSeriesTarget',
  'migrateFavoriteEntries', 'speedGroupOf', 'buildDiscoverOrder', 'buildBrowseFamilies', 'parameterDisplayText', 'specTable', 'specText'
];
function boot(database = data, stored = {}, unavailableStorage = false) {
  const storage = new Map(Object.entries(stored).map(([k, v]) => [k, JSON.stringify(v)]));
  const context = {
    window: { RA: database },
    document: { getElementById: () => ({}), documentElement: {} },
    localStorage: {
      getItem(key) {
        if (unavailableStorage) throw new Error('Storage disabled');
        return storage.get(key) ?? null;
      },
      setItem(key, value) {
        if (unavailableStorage) throw new Error('Storage disabled');
        storage.set(key, value);
      }
    },
    URLSearchParams, Date, Set, CSS: { escape: s => s }
  };
  vm.createContext(context);
  vm.runInContext(appSource.slice(0, cut) + `\nwindow.testAPI = { ${exported.join(', ')} };})();`, context);
  return { api: context.window.testAPI, storage };
}
const { api } = boot();
const params = value => new URLSearchParams(value);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[c]);
const idsInExplore = html => [...html.matchAll(/data-series="([^"]+)"/g)].map(m => m[1]);
let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS', name); }

check(`all ${data.models.length} detail pages render their stable ID, model name and source citations`, () => {
  for (const model of data.models) {
    const html = api.pageSeries(model.sr, params({ variant: model.s }));
    assert.ok(html.includes(`data-variant="${escape(model.s)}"`), model.s);
    assert.ok(html.includes(`<h2>${escape(model.n)}</h2>`), model.s);
    assert.ok(html.includes('技术参数') && html.includes('制造与运营'), model.s);
    for (const source of model.sc) {
      assert.ok(html.includes(escape(source[0].replace(/（原清单引文）/g, ''))), `${model.s}: source title`);
      assert.ok(html.includes(escape(source[1])), `${model.s}: source publisher`);
      if (source[2]) assert.ok(html.includes(`href="${escape(source[2])}" target="_blank" rel="noopener noreferrer"`), `${model.s}: source URL`);
    }
    if (model.md.length) {
      assert.ok(html.includes(`src="${escape(model.md[0][0])}"`), `${model.s}: hero image`);
      assert.ok(html.includes(escape(model.md[0][3])), `${model.s}: hero photo author`);
      assert.ok(html.includes(escape(model.md[0][4])), `${model.s}: hero photo license`);
      for (const photo of model.md) {
        assert.ok(html.includes(`src="${escape(photo[1] || photo[0])}"`), `${model.s}: gallery thumbnail`);
      }
    }
  }
});

check('photograph-free records render honest fallbacks even after all existing photos are completed', () => {
  let noImages = data.models.filter(m => !m.md.length);
  let noImageApi = api;
  if (!noImages.length) {
    const synthetic = structuredClone(data);
    const model = synthetic.models[0];
    assert.ok(model, 'database needs at least one model for the fallback scenario');
    model.md = [];
    const entry = synthetic.series.find(s => s.s === model.sr);
    entry.ct = entry.cu = null;
    noImages = [model];
    noImageApi = boot(synthetic).api;
  }
  for (const model of noImages) {
    const html = noImageApi.pageSeries(model.sr, params());
    assert.ok(html.includes('暂无照片'), model.s);
    assert.ok(!html.includes('id="hero-photo-img"'), model.s);
    assert.ok(html.includes('技术参数'), model.s);
  }
});

check('unknown detail route has a safe missing-page result', () => {
  assert.ok(api.pageSeries('does-not-exist', params()).includes('页面不存在'));
});

const categoryGroup = category => {
  if (['high-speed-emu', 'conventional-emu', 'power-concentrated-emu'].includes(category)) return 'emu';
  if (['electric-locomotive', 'diesel-locomotive', 'steam-locomotive'].includes(category)) return 'loco';
  if (category === 'passenger-coach') return 'coach';
  if (category === 'freight-wagon') return 'wagon';
  return 'other';
};
const speedBucket = model => {
  const speed = model.sp?.speed_operating?.[0];
  if (typeof speed !== 'number' || !Number.isFinite(speed) || speed <= 0) return 'unknown';
  if (speed < 120) return 'under-120';
  if (speed < 160) return '120-159';
  if (speed < 200) return '160-199';
  if (speed < 250) return '200-249';
  if (speed < 300) return '250-299';
  return '300-plus';
};
const speeds = ['under-120', '120-159', '160-199', '200-249', '250-299', '300-plus', 'unknown'];
check('country, type and speed filters intersect correctly for every existing combination', () => {
  for (const country of ['', ...data.countries.map(c => c.c), 'XX']) {
    for (const type of ['', 'emu', 'loco', 'coach', 'wagon', 'other']) {
      for (const speed of ['', ...speeds]) {
        const expected = data.models.filter(m =>
          (!country || m.ct.some(c => c[0] === country)) &&
          (!type || categoryGroup(m.cat) === type) &&
          (!speed || speedBucket(m) === speed)
        ).map(m => api.buildBrowseFamilies(data.models, data.series).byModel[m.sr].s).sort();
        const actual = idsInExplore(api.pageExplore(params({ country, type, speed }))).sort();
        assert.deepEqual(actual, [...new Set(expected)], `${country}/${type}/${speed}`);
      }
    }
  }
});

check('legacy country-name filter links equal country-code links', () => {
  for (const country of data.countries) {
    assert.deepEqual(
      idsInExplore(api.pageExplore(params({ country: country.n }))),
      idsInExplore(api.pageExplore(params({ country: country.c })))
    );
  }
});

check('speed boundaries and unknown speeds use operating speed, never design speed', () => {
  for (const value of [undefined, null, '', '350', 0, -1, 119, 120, 159, 160, 199, 200, 249, 250, 299, 300, 350]) {
    const model = { sp: { speed_design: [500], ...(value === undefined ? {} : { speed_operating: [value] }) } };
    assert.equal(api.speedGroupOf(model), speedBucket(model), String(value));
  }
});

check('each legacy series/variant deep link resolves to the same specific detail page', () => {
  for (const [legacy, ids] of Object.entries(data.legacySeries)) {
    for (const id of ids) {
      const model = data.models.find(m => m.s === id);
      const target = api.resolveSeriesTarget(legacy, id);
      assert.equal(target, model.sr);
      assert.ok(api.pageSeries(target, params({ variant: id })).includes(`data-variant="${escape(id)}"`));
    }
    assert.ok(data.series.some(s => s.s === api.resolveSeriesTarget(legacy, null)), legacy);
  }
});

check('legacy family favorites preserve all members, timestamps and valid detail links', () => {
  for (const [legacy, ids] of Object.entries(data.legacySeries)) {
    const legacyApi = boot(data, { 'railatlas-favorites': [{ id: legacy, addedAt: 321 }] }).api;
    assert.deepEqual(Array.from(legacyApi.favorites(), x => x.id).sort(), [...ids].sort());
    assert.ok(legacyApi.favorites().every(x => x.addedAt === 321));
    const html = legacyApi.pageFavorites();
    for (const id of ids) assert.ok(html.includes(`href="#/series/${encodeURIComponent(id)}"`));
  }
});

check('existing v2 favorites retain individual identities without expanding family entries', () => {
  const stored = [{ id: 'cr400af', addedAt: 7 }, { id: 'ice-4', addedAt: 9 }, { id: 'bad-id', addedAt: 10 }, { id: 'cr400af', addedAt: 1 }];
  const favoriteApi = boot(data, { 'railatlas-favorites-v2': stored, 'railatlas-favorites': ['ice'] }).api;
  assert.deepEqual(Array.from(favoriteApi.favorites(), x => x.id), ['ice-4', 'cr400af']);
  const html = favoriteApi.pageFavorites();
  assert.equal((html.match(/class="favorite-row"/g) || []).length, 2);
});

check('saved comparisons preserve existing IDs, discard invalid duplicates and respect three-item limit', () => {
  const comparisonApi = boot(data, { 'railatlas-compare': ['cr400af', 'bad-id', 'cr400af', 'ice-4', 'br-101', '25g'] }).api;
  assert.deepEqual(Array.from(comparisonApi.comparisons()), ['cr400af', 'ice-4', 'br-101']);
  for (const query of ['', 'diff=1']) {
    const html = comparisonApi.pageCompare(params(query));
    for (const id of comparisonApi.comparisons()) assert.ok(html.includes(`data-compare-remove="${id}"`));
    if (!query) assert.ok(html.includes('基础参数') && html.includes('轨距'));
    assert.ok(!html.includes('<span class="na">—</span>'));
    assert.ok(!html.includes('data-compare-remove="25g"'));
  }
});

check('blocked browser storage and malformed stored lists render without crashing', () => {
  const fallbackApi = boot(data, {}, true).api;
  assert.equal(fallbackApi.favorites().length, 0);
  assert.equal(fallbackApi.comparisons().length, 0);
  assert.ok(fallbackApi.pageFavorites().includes('还没有收藏车型'));
  const malformedApi = boot(data, { 'railatlas-favorites-v2': {}, 'railatlas-compare': 'invalid-list' }).api;
  assert.equal(malformedApi.favorites().length, 0);
  assert.equal(malformedApi.comparisons().length, 0);
});

check('new in-memory model appears in search, classification, details, discovery and dynamic totals', () => {
  const expanded = structuredClone(data);
  const sample = structuredClone(data.models.find(m => m.s === 'cr400af'));
  sample.s = sample.sr = 'test-ui-new-model';
  sample.c = 'TEST-UI-NEW'; sample.n = '测试用新增车型'; sample.e = 'Synthetic UI Test Model';
  sample.al = ['SyntheticUniqueAlias']; sample.rel = []; sample.sp.speed_operating = [299];
  const entry = structuredClone(data.series.find(s => s.s === 'cr400af'));
  entry.s = sample.s; entry.ms = [sample.s]; entry.n = sample.n; entry.e = sample.e;
  entry.family = null; entry.familyNames = []; entry.ft = false;
  expanded.models.push(sample); expanded.series.push(entry);
  const expandedApi = boot(expanded).api;
  assert.equal(expandedApi.searchModels(sample.c)[0].m.s, sample.s);
  assert.equal(expandedApi.searchModels(sample.al[0])[0].m.s, sample.s);
  const classified = idsInExplore(expandedApi.pageExplore(params({ country: sample.ct[0][0], type: categoryGroup(sample.cat), speed: '250-299' })));
  assert.ok(classified.includes(sample.s));
  assert.ok(expandedApi.pageSeries(sample.s, params()).includes('测试用新增车型'));
  for (const view of ['grid', 'list']) {
    const html = expandedApi.pageVehicles(params({ view }));
    assert.ok(html.includes(`${expanded.models.length} 个型号`));
    assert.ok(html.includes(sample.n));
  }
  const discovery = expandedApi.buildDiscoverOrder(expanded.series, { strategy: 'legacy-mixed' }, '2026-10-30', 'test');
  assert.equal(discovery.length, expanded.models.length);
  assert.equal(new Set(discovery.map(s => s.s)).size, expanded.models.length);
  assert.ok(discovery.some(s => s.s === sample.s));
});

check('small-family cards collapse siblings and retain precise subtype tabs and images', () => {
  const families = api.buildBrowseFamilies(data.models, data.series);
  const af = families.byModel['cr400af'];
  assert.deepEqual(Array.from(af.ms).sort(), ['cr400af', 'cr400af-a', 'cr400af-b', 'cn-cr400af-c'].sort());
  assert.ok(!af.ms.some(id => data.models.find(m => m.s === id).c.includes('BF')));
  assert.equal(families.byModel['cr400bf'].ms.length, 4);
  assert.equal(families.byModel['cn-crh1a'].ms.length, 3);
  const all = families.series.flatMap(s => s.ms);
  assert.equal(all.length, data.models.length);
  assert.equal(new Set(all).size, data.models.length);
  const grid = api.pageVehicles(params());
  assert.equal((grid.match(/data-series="cr400af"/g) || []).length, 1);
  assert.ok(!grid.includes('data-series="cr400af-a"'));
  const oldLink = api.pageSeries('cr400af-a', params());
  assert.ok(oldLink.includes('data-variant="cr400af-a"'));
  assert.ok(oldLink.includes('选择子型号') && oldLink.includes('CR400AF-C'));
  for (const id of af.ms) {
    const model = data.models.find(m => m.s === id);
    const html = api.pageSeries('cr400af', params({ variant: id }));
    assert.ok(html.includes(`data-variant="${id}"`));
    assert.ok(html.includes(`src="${escape(model.md[0][0])}"`));
    assert.ok(html.includes(`data-fav="${id}"`) && html.includes(`data-compare="${id}"`));
  }
});

check('qualified operating-speed estimates remain text and never enter numeric filters', () => {
  for (const m of data.models) {
    const quality = m.parameterQuality?.speed_operating;
    if (quality && quality.status !== 'confirmed') {
      assert.equal(typeof m.sp.speed_operating[0], 'string', m.s);
      assert.equal(api.speedGroupOf(m), 'unknown', m.s);
    }
  }
});

check('parameter display hides editorial/source notes while preserving values and technical scope', () => {
  const cases = [
    ['1,299 人（来源：百度知道/豆瓣）（清单值，待核实）', '1,299 人'],
    ['持续 7,200 kW，最大 7,500 kW（原型车持续 9,600 kW）（清单值，待核实）', '持续 7,200 kW，最大 7,500 kW（原型车持续 9,600 kW）'],
    ['与 CR400AF 同平台 10.4 MW 级推算（估算）', '约 10.4 MW'],
    ['约 883 t 为按 CRH1A 420.4 t 推算的两单元值，非直接来源（估算）', '约 883 t'],
    ['9,600 kW（与 CRH2B 同，来源：文库/微信）（清单值，待核实）', '9,600 kW'],
    ['890（动轮；来源：it.wikipedia "Diametro ruote motrici"）', '890（动轮）']
  ];
  for (const [raw, expected] of cases) assert.equal(api.parameterDisplayText(raw), expected);
  assert.equal(api.speedGroupOf({sp:{speed_operating:['350 km/h（估算）']}}), 'unknown');
});

check('all model tables show only populated parameters and omit empty groups', () => {
  for (const m of data.models) {
    const table = api.specTable(m);
    assert.ok(!table.includes('class="na"'), m.s);
    const template = category => category === 'electric-locomotive' ? 'loco_electric' : category === 'diesel-locomotive' ? 'loco_diesel' : category === 'steam-locomotive' ? 'loco_steam' : category === 'freight-wagon' ? 'wagon' : category === 'passenger-coach' ? 'coach' : 'emu';
    for (const d of data.specDefs.filter(d => d.a === 'all' || String(d.a).split(',').includes(template(m.cat)))) {
      if (!api.specText(m, d.k, d.u)) assert.ok(!table.includes(`<th scope="row">${escape(d.n)}</th>`), `${m.s}/${d.k}`);
    }
    const html = api.pageSeries(m.sr, params({variant:m.s}));
    assert.ok(!html.includes('class="na-text"'), m.s);
  }
  assert.equal(api.specTable({...data.models[0],sp:{}}), '');
});

check('explicit Austrian families keep subtype scope, photo gaps and unpowered trains correct', () => {
  const families = api.buildBrowseFamilies(data.models, data.series);
  const kiss = families.byModel['at-4734'];
  assert.equal(kiss.n, 'ÖBB KISS 系列');
  assert.equal(kiss.ms.length, 4);
  assert.equal(kiss.s, 'at-4734');
  assert.ok(kiss.ct, 'in-service subtype supplies family cover');
  assert.equal(families.byModel['at-4023'].ms.length, 3);
  const pending = data.models.find(m => m.s === 'at-4705');
  assert.equal(pending.st, 'under_development'); assert.equal(pending.md.length, 0);
  assert.ok(api.pageSeries('at-4705', params()).includes('暂无照片'));
  for (const id of ['at-railjet-1','at-railjet-2','at-nightjet-ng']) {
    const model = data.models.find(m => m.s === id);
    assert.equal(model.pw, 'unpowered'); assert.equal(model.cat, 'passenger-coach');
    assert.ok(!model.sp.power_total);
  }
  const wagon = data.models.find(m => m.s === 'at-hbbills-u');
  assert.equal(wagon.sp.axle_count[0], 2);
  const savedApi = boot(data, {'railatlas-favorites-v2':[{id:'at-4706',addedAt:1}], 'railatlas-compare':['at-1016','at-1116']}).api;
  assert.ok(savedApi.favorites().some(v => v.id === 'at-4706'));
  assert.ok(savedApi.pageCompare(params()).includes('ÖBB 1016') && savedApi.pageCompare(params()).includes('ÖBB 1116'));
  assert.ok(!api.pageSeries(wagon.s, params()).includes('<h4>制造商</h4>'));
});

console.log(`${checks} extended UI logic checks passed (${data.models.length} existing detail pages; exhaustive filter combinations).`);
