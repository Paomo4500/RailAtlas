import test from 'node:test';
import assert from 'node:assert/strict';
import { createNavigation, isBackSwipe } from '../mobile/navigation.mjs';

test('detail navigation returns to the filtered list and its scroll position', () => {
  const n = createNavigation('#/vehicles');
  n.visit('#/vehicles?country=DE', 0);
  n.visit('#/series/ice-4', 520);
  assert.equal(n.state().canBack, true);
  assert.deepEqual(n.back(30), { route: '#/?country=DE', scroll: 520, active: 'home', canBack: false });
});
test('each tab restores its own navigation stack instead of traversing other tabs', () => {
  const n = createNavigation('#/');
  n.visit('#/series/cr400af', 350);
  n.select('favorites', 120);
  assert.equal(n.state().canBack, false);
  n.visit('#/series/ice-4', 210);
  assert.equal(n.back(0).route, '#/favorites');
  assert.equal(n.select('home', 0).route, '#/series/cr400af');
  assert.equal(n.state().scroll, 120);
  assert.equal(n.back(0).scroll, 350);
});
test('search edits replace a result page, back returns to the prior screen', () => {
  const n = createNavigation('#/');
  n.visit('#/search?q=ICE', 10);
  n.visit('#/search?q=ICE+4', 0);
  assert.equal(n.state().canBack, false);
  assert.equal(n.back(0).route, '#/?q=ICE+4');
});
test('a cold detail link has a safe return destination and cannot leave the App', () => {
  const n = createNavigation('#/series/ice-4');
  assert.equal(n.back(0).route, '#/');
  assert.equal(n.back(0).route, '#/');
  assert.equal(n.state().canBack, false);
});
test('breadcrumb navigation pops to an ancestor without creating a back loop', () => {
  const n = createNavigation('#/vehicles');
  n.visit('#/series/ice-4', 120);
  n.visit('#/vehicles', 0);
  assert.equal(n.state().canBack, false);
});
test('back swipe only accepts a deliberate horizontal gesture from the left edge', () => {
  const valid = { startX: 10, dx: 140, dy: 8, duration: 400 };
  assert.equal(isBackSwipe(valid), true);
  for (const mutation of [{ startX: 70 }, { dx: 15 }, { dx: -140 }, { dy: 110 }, { duration: 12000 }]) assert.equal(isBackSwipe({ ...valid, ...mutation }), false);
});

test('related models have a real previous page and cancel does not mutate navigation', () => {
  const n = createNavigation('#/?q=ICE&country=DE&sort=year');
  n.visit('#/series/ice-4', 4800);
  n.visit('#/series/ice-3', 730);
  assert.equal(n.previous().route, '#/series/ice-4');
  assert.equal(isBackSwipe({startX: 4, dx: 45, dy: 2, duration: 400}), false);
  assert.equal(n.state().route, '#/series/ice-3');
  assert.equal(n.back(0).scroll, 730);
  assert.equal(n.back(0).scroll, 4800);
});
test('a main-column link switches columns without adding to back history', () => {
  const n = createNavigation();
  n.visit('#/series/ice-4', 500);
  n.visit('#/compare', 100);
  assert.equal(n.state().active, 'compare');
  assert.equal(n.state().canBack, false);
  assert.equal(n.select('home', 0).route, '#/series/ice-4');
});

test('short edge swipes now complete while tiny drags still cancel on different phones', () => {
  for (const width of [320, 375, 402, 440]) {
    assert.equal(isBackSwipe({startX:4,dx:72,dy:2,duration:450,width}),true);
    assert.equal(isBackSwipe({startX:4,dx:25,dy:2,duration:450,width}),false);
  }
});

test('switching variants preserves the visible position without stacking submodel history', () => {
  const n = createNavigation();
  n.visit('#/series/crh380b?variant=crh380bl', 2400);
  n.visit('#/series/crh380b?variant=crh380b', 165);
  assert.equal(n.state().scroll, 165);
  assert.equal(n.previous().route, '#/');
  assert.equal(n.back(180).scroll, 2400);
});
