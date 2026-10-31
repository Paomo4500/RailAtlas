import { createNavigation, tabs, isBackSwipe } from './navigation.mjs';

const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  train: '<rect x="6" y="3" width="12" height="16" rx="4"/><path d="M9 3v7h6V3M6 12h12M8 22l2-3m6 3-2-3"/><path d="M9 15h.01M15 15h.01"/>',
  explore: '<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6Z"/>',
  bookmark: '<path d="M6 4h12v17l-6-4-6 4Z"/>',
  compare: '<path d="M8 3v18m8-18v18M3 8l5-5 5 5m-2 8 5 5 5-5"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;

export function installMobileShell() {
  document.documentElement.classList.add('native-shell');
  const navigation = createNavigation(location.hash || '#/');
  const bar = document.createElement('nav');
  bar.className = 'native-tabs';
  bar.setAttribute('aria-label', '底部主导航');
  bar.innerHTML = '<span class="native-tab-selection" aria-hidden="true"></span>' + tabs.map(t => `<button type="button" data-native-tab="${t.id}" aria-label="${t.label}">${icon(t.icon)}<span>${t.label}</span></button>`).join('');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'native-back';
  back.setAttribute('aria-label', '返回上一页');
  back.innerHTML = icon('back') + '<span>返回</span>';
  const hint = document.createElement('div');
  hint.className = 'native-swipe-hint';
  hint.setAttribute('aria-hidden', 'true');
  hint.innerHTML = icon('back');
  document.body.append(back, hint, bar);
  let applying = false;
  let suppressClickUntil = 0;
  function sync() {
    const state = navigation.state();
    bar.style.setProperty('--tab-index', tabs.findIndex(t => t.id === state.active));
    for (const b of bar.querySelectorAll('button')) {
      const selected = b.dataset.nativeTab === state.active;
      if (selected) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    back.hidden = !state.canBack;
    document.body.classList.toggle('native-can-back', state.canBack);
    const overlay = document.getElementById('ra-lightbox');
    const showingImage = overlay && !overlay.hidden;
    bar.hidden = !!showingImage;
    if (showingImage) back.hidden = true;
  }
  function apply(state) {
    document.activeElement?.blur();
    applying = true;
    history.replaceState({ ...history.state, railatlasMobile: true }, '', state.route);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    applying = false;
    sync();
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo({ top: state.scroll, behavior: 'instant' })));
  }
  function goBack() {
    if (!navigation.state().canBack) return;
    apply(navigation.back(window.scrollY));
  }
  back.addEventListener('click', goBack);
  bar.addEventListener('click', e => {
    const button = e.target.closest('[data-native-tab]');
    if (button) apply(navigation.select(button.dataset.nativeTab, window.scrollY));
  });
  document.addEventListener('click', e => {
    if (performance.now() < suppressClickUntil) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const a = e.target.closest('a[href]');
    const route = a?.getAttribute('href');
    if (!route?.startsWith('#/')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    apply(navigation.visit(route, window.scrollY));
  }, true);
  window.addEventListener('hashchange', () => {
    if (!applying) navigation.visit(location.hash || '#/', window.scrollY);
    sync();
  });
  // App rendering and the full-screen photo viewer update independently of the shell.
  new MutationObserver(sync).observe(document.getElementById('app'), { childList: true });
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: false });
  document.addEventListener('click', () => requestAnimationFrame(sync));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') requestAnimationFrame(sync);
    if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goBack(); }
  });
  const viewport = window.visualViewport;
  function keyboard() {
    const editing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    document.body.classList.toggle('native-keyboard', editing && viewport && window.innerHeight - viewport.height > 120);
  }
  viewport?.addEventListener('resize', keyboard);
  document.addEventListener('focusout', () => setTimeout(keyboard, 100));
  let touch;
  function reset() {
    touch = null;
    document.body.classList.remove('native-swiping');
    document.body.style.removeProperty('--swipe-x');
  }
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (e.touches.length !== 1 || !navigation.state().canBack || t.clientX > 26 || document.querySelector('.lightbox:not([hidden])') || e.target.closest('input,textarea,select,.variant-tabs,.comparison-scroll')) return;
    touch = { x: t.clientX, y: t.clientY, time: performance.now(), dx: 0, dy: 0 };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!touch) return;
    if (e.touches.length !== 1) { reset(); return; }
    touch.dx = e.touches[0].clientX - touch.x;
    touch.dy = e.touches[0].clientY - touch.y;
    if (Math.abs(touch.dy) > 16 && Math.abs(touch.dy) > touch.dx) { reset(); return; }
    if (touch.dx > 12 && touch.dx > Math.abs(touch.dy) * 1.8) {
      e.preventDefault();
      document.body.classList.add('native-swiping');
      document.body.style.setProperty('--swipe-x', `${Math.min(touch.dx * 0.38, 95)}px`);
    }
  }, { passive: false });
  document.addEventListener('touchend', () => {
    const completed = touch && isBackSwipe({ startX: touch.x, dx: touch.dx, dy: touch.dy, duration: performance.now() - touch.time, width: window.innerWidth });
    reset();
    if (completed) { suppressClickUntil = performance.now() + 350; goBack(); }
  });
  document.addEventListener('touchcancel', reset);
  sync();
}
