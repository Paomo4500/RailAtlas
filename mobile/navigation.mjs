export const tabs = [
  { id: 'home', route: '#/', label: '发现', icon: 'home' },
  { id: 'vehicles', route: '#/vehicles', label: '车型', icon: 'train' },
  { id: 'explore', route: '#/explore', label: '探索', icon: 'explore' },
  { id: 'favorites', route: '#/favorites', label: '收藏', icon: 'bookmark' },
  { id: 'compare', route: '#/compare', label: '对比', icon: 'compare' },
];
const pathOf = route => route.split('?')[0];
export function createNavigation(initial = '#/') {
  const stacks = Object.fromEntries(tabs.map(t => [t.id, [{ route: t.route, scroll: 0 }]]));
  let active = tabs.find(t => pathOf(t.route) === pathOf(initial))?.id || 'vehicles';
  if (initial !== stacks[active][0].route) stacks[active].push({ route: initial, scroll: 0 });
  const top = () => stacks[active].at(-1);
  const save = scroll => { top().scroll = Math.max(0, scroll || 0); };
  const state = () => ({ ...top(), active, canBack: stacks[active].length > 1 });
  return {
    state,
    visit(route, scroll) {
      save(scroll);
      if (route === top().route) return state();
      const stack = stacks[active];
      const ancestor = stack.findIndex(e => e.route === route);
      if (ancestor >= 0) stack.splice(ancestor + 1);
      else if (pathOf(route) === pathOf(top().route)) stack[stack.length - 1] = { route, scroll: 0 };
      else stack.push({ route, scroll: 0 });
      return state();
    },
    select(id, scroll) {
      if (!stacks[id]) throw new Error('Unknown navigation tab');
      save(scroll);
      active = id;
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
  return startX <= 26 && dx >= Math.min(100, width * 0.24) && dx > Math.abs(dy) * 1.8 && duration < 1000;
}
