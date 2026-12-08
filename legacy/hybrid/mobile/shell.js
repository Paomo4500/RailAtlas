import { Capacitor, registerPlugin } from '@capacitor/core';
import { createNavigation, tabs, isBackSwipe, canonicalRoute } from './navigation.mjs';
const NativeShell = registerPlugin('RailAtlasShell');
const paths = {
  home: '<path d="m3 10 9-7 9 7v10H15v-7H9v7H3Z"/>',
  bookmark: '<path d="M6 4h12v17l-6-4-6 4Z"/>',
  compare: '<path d="M3 7h18m-5-4 5 4-5 4M21 17H3m5-4-5 4 5 4"/>',
  back: '<path d="m15 5-7 7 7 7"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;

export function installMobileShell() {
  document.documentElement.classList.add('native-shell');
  const navigation = createNavigation(location.hash || '#/');
  const app = document.getElementById('app');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const previews = new Map();
  const bar = document.createElement('nav');
  bar.className = 'native-tabs';
  bar.setAttribute('aria-label', '底部主导航');
  bar.innerHTML = '<span class="native-tab-selection" aria-hidden="true"></span>' + tabs.map(t => `<button type="button" data-native-tab="${t.id}">${icon(t.icon)}<span>${t.label}</span></button>`).join('');
  const back = document.createElement('button');
  back.type = 'button'; back.className = 'native-back';
  back.setAttribute('aria-label', '返回上一页');
  back.innerHTML = icon('back') + '<span>返回</span>';
  document.body.append(back, bar);
  let nativeBack = false;
  let applying = false, busy = false, native = false, suppressClickUntil = 0, touch, preview;
  let nativeState = '';
  const overlayOpen = () => !!document.querySelector('.lightbox:not([hidden])');
  function remember() {
    if (nativeBack) return; // Native navigation caches composited pages, including the back button.
    const main = document.getElementById('main');
    if (!main) return;
    const copy = main.cloneNode(true);
    copy.style.paddingTop = getComputedStyle(main).paddingTop;
    copy.removeAttribute('id');
    copy.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    previews.delete(navigation.state().route);
    previews.set(navigation.state().route, { copy, scroll: window.scrollY });
    if (previews.size > 24) previews.delete(previews.keys().next().value);
  }
  let layoutRevision = -1;
  let formsPending = false, formsTask = Promise.resolve();
  function syncForms() {
    if (!native || formsPending) return formsTask;
    formsPending = true;
    formsTask = new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(async () => {
      // Wait for WebKit to apply a native viewport/safe-area change before measuring.
      formsPending = false;
      const revision = layoutRevision;
      const suggestions = document.getElementById('search-suggestions');
      const suggesting = suggestions && !suggestions.hidden;
      const forms = [];
      const search = document.querySelector('.unified-home .search-shell');
      if (search && !overlayOpen()) {
        const rect = search.getBoundingClientRect();
        forms.push({id: 'query', rect: {x:rect.x,y:rect.y + window.scrollY,width:rect.width,height:rect.height}, value:search.querySelector('input').value});
        for (const [id, selector] of [['country','[data-home-filters] [name="country"]'],['type','[data-home-filters] [name="type"]'],['speed','[data-home-filters] [name="speed"]'],['sort','#home-sort']]) {
          const control = document.querySelector(selector);
          if (!control) continue;
          const box = control.getBoundingClientRect();
          forms.push({id, rect:{x:box.x,y:box.y + window.scrollY,width:box.width,height:box.height}, hidden:!!suggesting,
            label:control.selectedOptions[0]?.textContent, options:[...control.options].map(o=>({value:o.value,label:o.textContent,selected:o.selected}))});
        }
      }
      if (!search && !overlayOpen()) {
        const compareSearch = document.querySelector('.compare-add .search-shell');
        if (compareSearch) {
          const rect = compareSearch.getBoundingClientRect();
          forms.push({id:'compareQuery',rect:{x:rect.x,y:rect.y + window.scrollY,width:rect.width,height:rect.height},value:compareSearch.querySelector('input').value,placeholder:'添加对比车型'});
        }
      }
      try {
        const result = await NativeShell.setForms({forms, revision});
        if (!result.accepted) {
          layoutRevision = (await NativeShell.getLayout()).revision;
          syncForms();
        }
      } catch (error) { console.error(error); }
      finally { resolve(); }
    })));

    return formsTask;
  }
  function sync() {
    const state = navigation.state();
    bar.style.setProperty('--tab-index', tabs.findIndex(t => t.id === state.active));
    for (const b of bar.querySelectorAll('button')) {
      if (b.dataset.nativeTab === state.active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    back.hidden = !state.canBack || overlayOpen();
    document.body.classList.toggle('native-compare', state.route.split('?')[0] === '#/compare');
    document.body.classList.toggle('native-can-back', state.canBack);
    bar.hidden = overlayOpen() || native;
    if (native) {
      syncForms();
      const payload = { active: state.active, route: state.route, previousRoute: navigation.previous()?.route, hidden: overlayOpen() || document.body.classList.contains('native-keyboard') };
      const key = JSON.stringify(payload);
      if (key !== nativeState) { nativeState = key; NativeShell.setState(payload).then(result => { nativeBack = !!result.nativeBack; document.documentElement.style.setProperty('--device-bottom', `${result.bottomSafe}px`); }).catch(console.error); }
    }
  }
  function apply(state, animate = true) {
    document.activeElement?.blur();
    applying = true;
    history.replaceState({ ...history.state, railatlasMobile: true }, '', state.route);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    applying = false;
    sync();
    requestAnimationFrame(() => {
      window.scrollTo({ top: state.scroll, behavior: 'instant' });
      if (animate && !reduced.matches) document.getElementById('main')?.animate([{ opacity: .85, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.75,.25,1)' });
    });
  }
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  async function navigate(change, kind = 'push') {
    if (busy) return;
    busy = true;
    remember();
    let captured = false;
    try {
      if (native) { await NativeShell.beginTransition(); captured = true; }
      apply(change(), !native);
      await nextFrame();
      await nextFrame();
      await syncForms();
      if (captured) { await NativeShell.endTransition({kind}); captured = false; }
    } catch (error) { console.error('Page transition failed', error); }
    finally {
      if (captured) await NativeShell.endTransition({kind:'tab'}).catch(console.error);
      busy = false;
    }
  }
  function goBack() {
    if (!navigation.state().canBack) return;
    navigate(() => navigation.back(window.scrollY), 'back');
  }
  function select(id) {
    if (id === navigation.state().active) return;
    navigate(() => navigation.select(id, window.scrollY), 'tab');
  }
  back.addEventListener('click', () => goBack());
  bar.addEventListener('click', e => { const b = e.target.closest('[data-native-tab]'); if (b) select(b.dataset.nativeTab); });
  document.addEventListener('click', e => {
    if (performance.now() < suppressClickUntil || busy) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const route = e.target.closest('a[href]')?.getAttribute('href');
    if (!route?.startsWith('#/')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const target = canonicalRoute(route);
    const kind = e.target.closest('.variant-tabs') ? 'variant' : e.target.closest('.v-card,.v-row,.favorite-row') ? 'card' :
      tabs.some(t => t.route === target.split('?')[0]) ? 'tab' : 'push';
    navigate(() => navigation.visit(target, window.scrollY), kind);
  }, true);
  // Capture hash changes made by existing forms before the shared renderer runs.
  window.addEventListener('hashchange', e => {
    if (applying) return;
    e.stopImmediatePropagation();
    remember(); apply(navigation.visit(location.hash || '#/', window.scrollY), false);
    requestAnimationFrame(() => requestAnimationFrame(syncForms));
  }, true);
  new MutationObserver(sync).observe(app, { childList: true });
  // Safe-area padding and decoded content can move anchors without a window resize.
  new ResizeObserver(() => syncForms()).observe(app);
  new ResizeObserver(() => syncForms()).observe(document.body);
  document.addEventListener('click', () => requestAnimationFrame(sync));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') requestAnimationFrame(sync);
    if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); goBack(); }
  });
  function keyboard() {
    const editing = !!document.activeElement?.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])');
    document.body.classList.toggle('native-keyboard', editing);
    sync();
  }
  window.visualViewport?.addEventListener('resize', () => { keyboard(); syncForms(); });
  window.addEventListener('resize', syncForms);
  document.addEventListener('focusin', keyboard);
  document.addEventListener('focusout', () => setTimeout(keyboard, 100));
  function removePreview() {
    preview?.remove(); preview = null; touch = null;
    for (const node of [app, back]) { node.style.transition = ''; node.style.transform = ''; node.style.willChange = ''; }
    document.body.classList.remove('native-swiping');
    syncForms(); // The gesture transform is gone; remeasure native controls in their real position.
  }
  function showPrevious() {
    const previous = navigation.previous();
    const saved = previous && previews.get(previous.route);
    if (!saved) return false;
    preview = document.createElement('div');
    preview.className = 'native-back-preview'; preview.inert = true;
    preview.setAttribute('aria-hidden', 'true');
    const content = saved.copy.cloneNode(true);
    content.style.transform = `translateY(${-previous.scroll}px)`;
    preview.append(content); document.body.append(preview);
    document.body.classList.add('native-swiping');
    app.style.willChange = back.style.willChange = 'transform';
    return true;
  }
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (nativeBack || busy || e.touches.length !== 1 || !navigation.state().canBack || t.clientX > 26 || overlayOpen() || e.target.closest('input,textarea,select,.variant-tabs,.comparison-scroll,.gallery,.hero-thumbs,.native-tabs')) return;
    touch = { x: t.clientX, y: t.clientY, time: performance.now(), dx: 0, dy: 0, tracking: false };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!touch) return;
    if (e.touches.length !== 1) { removePreview(); return; }
    touch.dx = e.touches[0].clientX - touch.x;
    touch.dy = e.touches[0].clientY - touch.y;
    if (!touch.tracking && Math.abs(touch.dy) > 12 && Math.abs(touch.dy) > touch.dx) { removePreview(); return; }
    if (touch.dx > 8 && touch.dx > Math.abs(touch.dy) * 1.8) {
      if (!touch.tracking) { if (!showPrevious()) { removePreview(); return; } touch.tracking = true; }
    }
    if (touch.tracking) {
      e.preventDefault();
      const x = Math.max(0, Math.min(innerWidth, touch.dx));
      app.style.transform = back.style.transform = `translate3d(${x}px,0,0)`;
      preview.style.transform = reduced.matches ? 'none' : `translate3d(${-innerWidth * .2 + x * .2}px,0,0)`;
    }
  }, { passive: false });
  async function finish(cancel = false) {
    if (!touch?.tracking) { removePreview(); return; }
    const completed = !cancel && isBackSwipe({ startX: touch.x, dx: touch.dx, dy: touch.dy, duration: performance.now() - touch.time, width: innerWidth });
    busy = true; suppressClickUntil = performance.now() + 400;
    const duration = reduced.matches ? 0 : 220;
    app.style.transition = back.style.transition = `transform ${duration}ms cubic-bezier(.2,.7,.2,1)`;
    app.style.transform = back.style.transform = `translate3d(${completed ? innerWidth : 0}px,0,0)`;
    if (preview) { preview.style.transition = app.style.transition; preview.style.transform = `translate3d(${completed ? 0 : -innerWidth * .2}px,0,0)`; }
    await new Promise(resolve => setTimeout(resolve, duration));
    if (completed) {
      remember(); apply(navigation.back(window.scrollY), false);
      // Keep the revealed page until the restored live DOM has its correct scroll position.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
    removePreview(); busy = false;
  }
  document.addEventListener('touchend', () => finish());
  document.addEventListener('touchcancel', () => finish(true));
  sync();
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('RailAtlasShell')) {
    Promise.all([
      NativeShell.addListener('back', async () => {
        busy = true;
        suppressClickUntil = performance.now() + 400;
        try {
          apply(navigation.back(window.scrollY), false);
          await nextFrame();
          await nextFrame();
          await syncForms();
          // Give WebKit a paint after scroll restoration before releasing the native cover.
          await nextFrame();
        } catch (error) { console.error('Interactive back failed', error); }
        finally { await NativeShell.completeBack(); busy = false; }
      }),
      NativeShell.addListener('layout', event => {
        layoutRevision = event.revision;
        syncForms();
      }),
      NativeShell.addListener('select', event => select(event.id)),
      NativeShell.addListener('form', event => {
        if (event.id === 'query' || event.id === 'compareQuery') {
          const input = document.querySelector(event.id === 'query' ? '.unified-home [data-search-form] input' : '.compare-add input');
          if (!input) return;
          input.value = event.value;
          if (event.submit) input.form.dispatchEvent(new Event('submit', {bubbles:true,cancelable:true}));
          else input.dispatchEvent(new Event('input', {bubbles:true}));
        } else {
          const control = document.querySelector(event.id === 'sort' ? '#home-sort' : `[data-home-filters] [name="${event.id}"]`);
          if (control) { control.value = event.value; control.dispatchEvent(new Event('change', {bubbles:true})); }
        }
        syncForms();
      })
    ]).then(async () => {
      layoutRevision = (await NativeShell.getLayout()).revision;
      native = true; document.documentElement.classList.add('native-system-glass', 'native-system-controls'); sync();
    }).catch(console.error);
  }
}
