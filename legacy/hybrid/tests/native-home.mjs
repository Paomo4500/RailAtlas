import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const data = JSON.parse(fs.readFileSync(new URL('../data.json', import.meta.url), 'utf8'));
const cut = source.indexOf('  var trayCollapsed =');
const context = { window: { RA: data, RANative: true }, document: { getElementById: () => ({}), documentElement: {} }, localStorage: { getItem: () => null }, URLSearchParams, location: {hash: '#/'} };
vm.createContext(context);
vm.runInContext(source.slice(0, cut) + '\nwindow.api={ pageUnifiedHome, pageExplore, browse, variantsOf, speedGroupOf, searchModels };})();', context);
const api = context.window.api;
const ids = html => [...html.matchAll(/data-series="([^"]+)"/g)].map(x => x[1]);
const home = query => api.pageUnifiedHome(new URLSearchParams(query));
test('home renders a bounded stable first batch with the existing three native select dimensions', () => {
  const html = home('');
  assert.equal(ids(html).length, 12);
  assert.deepEqual(ids(home('')), ids(html));
  for (const name of ['country','type','speed']) assert.match(html, new RegExp('select class="select" name="'+name+'"'));
  assert.match(html, /id="home-sort"/);
});
test('home composes search and filters on the same model, not mismatched siblings', () => {
  for (const q of ['ICE', 'CR400', 'Siemens', 'DB']) for (const country of ['DE','CN','AT']) {
    const html = home({q, country});
    const matching = new Set(api.searchModels(q).map(x => x.m.s));
    const expected = api.browse.series.filter(f => api.variantsOf(f).some(m => matching.has(m.s) && m.ct.some(c=>c[0]===country)));
    assert.equal(ids(html).length, Math.min(12, expected.length));
    assert.ok(ids(html).every(id => expected.some(f=>f.s===id)));
  }
});
test('home preserves every original filter option and an explicit empty result', () => {
  const old = api.pageExplore(new URLSearchParams());
  const html = home('');
  const options = s => [...s.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map(x=>x[1]+':'+x[2]);
  const previous = options(old);
  for (const option of previous) assert.ok(options(html).includes(option), option);
  assert.equal(ids(home({q:'no-such-train-zzzz'})).length, 0);
  assert.match(home({q:'no-such-train-zzzz'}), /暂无符合条件的车型/);
});
