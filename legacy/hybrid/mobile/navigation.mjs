export const tabs = [
  { id: 'home', route: '#/', label: '首页', icon: 'home' },
  { id: 'compare', route: '#/compare', label: '对比', icon: 'compare' },
  { id: 'favorites', route: '#/favorites', label: '收藏', icon: 'bookmark' },
];
const pathOf = route => route.split('?')[0];
export const canonicalRoute = route => route.replace(/^#\/(vehicles|explore|search)(?=\?|$)/, '#/');
export function createNavigation(initial = '#/') {
  initial = canonicalRoute(initial);
  const stacks = Object.fromEntries(tabs.map(t => [t.id, [{ route: t.route, scroll: 0 }]]));
  let active = tabs.find(t => pathOf(t.route) === pathOf(initial))?.id || 'home';
  if (pathOf(initial) === pathOf(stacks[active][0].route)) stacks[active][0].route = initial;
  else stacks[active].push({ route: initial, scroll: 0 });
  const top = () => stacks[active].at(-1);
  const save = scroll => { top().scroll = Math.max(0, scroll || 0); };
  const state = () => ({ ...top(), active, canBack: stacks[active].length > 1 });
  return {
    state,
    previous: () => stacks[active].at(-2),
    visit(route, scroll) {
      route = canonicalRoute(route);
      save(scroll);
      if (route === top().route) return state();
      const tab = tabs.find(t => pathOf(t.route) === pathOf(route));
      if (tab && tab.id !== active) { active = tab.id; return state(); }
      const stack = stacks[active];
      const ancestor = stack.findIndex(e => e.route === route);
      if (ancestor >= 0) stack.splice(ancestor + 1);
      else if (pathOf(route) === pathOf(top().route)) stack[stack.length - 1] = { route, scroll: pathOf(route).startsWith('#/series/') ? Math.max(0, scroll || 0) : 0 };
      else stack.push({ route, scroll: 0 });
      // Bound detail history without losing the root return destination.
      if (stack.length > 8) stack.splice(1, 1);
      return state();
    },
    select(id, scroll) {
      if (!stacks[id]) throw new Error('Unknown navigation tab');
      save(scroll); active = id;
      return state();
    },
    back(scroll) {
      save(scroll);
      if (stacks[active].length > 1) stacks[active].pop();
      return state();
    },
  };
}
export function isBackSwipe({ startX, dx, dy, duration, width = 400 }) {
  return startX <= 26 && dx >= Math.min(72, Math.max(48, width * 0.16)) && dx > Math.abs(dy) * 1.8 && duration < 10000;
}
