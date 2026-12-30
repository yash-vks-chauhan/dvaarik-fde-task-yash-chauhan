// Sunrise Homes and Niva. Four views in one page: the landing page, Niva, the front desk, the brand page.
import { $, $$, reduced, hyderabadNow, clock } from './dom.js';
import { mountChat } from './chat.js';
import { mountDesk } from './desk.js';
import { markSvg, elevation } from './art.js';
import { watchReveals, spotlights } from './fx.js';
import { mountReel } from './reel.js';
import { mountSplash } from './splash.js';

const ROUTES = ['home', 'niva', 'desk', 'brand'];
const CHAT_KEY = 'sunrise-niva-chat-v3';
const html = document.documentElement;
const views = Object.fromEntries(ROUTES.map((r) => [r, document.getElementById('view-' + r)]));

function start(saved) {
  saved = saved && typeof saved === 'object' ? saved : {};
  // the conversation stays in this tab only: it can hold a name and a phone number
  let stored = {}; try { stored = JSON.parse(sessionStorage.getItem(CHAT_KEY) || '{}') || {}; } catch (e) { /* storage may be missing */ }
  const info = fetch('/api/info').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const state = { route: 'home', chat: saved.chat || stored };
  let homeY = 0, chat = null, desk = null, moving = false, reel = null, doorSeen = false;
  const splash = mountSplash();

  $$('[data-mark]').forEach((el) => { el.classList.add('u-mark', 'u-mark-' + el.dataset.mark); el.innerHTML = markSvg(el.dataset.mark); });
  $$('[data-elev]').forEach((el) => { el.classList.add('k-art'); el.innerHTML = elevation(el.dataset.elev); });

  // ---------- routes ----------
  const routeNow = () => { const r = (location.hash || '').replace(/^#/, ''); return ROUTES.includes(r) ? r : location.pathname === '/admin' ? 'desk' : 'home'; };
  function show(route, arg, quiet) {
    const from = state.route; if (from === 'home') homeY = scrollY;
    if (from === 'niva' && chat) chat.close();
    state.route = route; html.dataset.route = route;
    for (const r of ROUTES) views[r].hidden = r !== route;
    if (route === 'home') { scrollTo(0, arg && arg.top ? 0 : homeY); if (reel) { reel.settle(); reel.start(); } } else { scrollTo(0, 0); reel && reel.stop(); }
    if (route === 'niva') { if (!chat) chat = mountChat(views.niva, { go, info, saved: state.chat, onChange: keep }); chat.open(arg); }
    if (route === 'desk') { if (!desk) desk = mountDesk(views.desk, { go, info }); desk.open(); }
    if (!quiet && from !== route && !reduced() && views[route].animate) views[route].animate(route === 'home' ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.7,.1,1)' });
    if (from !== route && (route === 'desk' || route === 'brand')) { views[route].tabIndex = -1; try { views[route].focus({ preventScroll: true }); } catch (e) { /* no focus, no harm */ } }
    const hash = route === 'home' ? '' : '#' + route;
    try {
      if (location.pathname !== '/') history.replaceState(null, '', '/' + hash);          // the old /admin address
      else if ((location.hash || '') !== hash) { if (hash) location.hash = hash; else history.replaceState(null, '', '/'); }
    } catch (e) { /* the address stays as it is */ }
  }
  function keep(chatState) { state.chat = chatState; try { sessionStorage.setItem(CHAT_KEY, JSON.stringify(chatState)); } catch (e) { /* fine without it */ } }

  // Moving into another page: light opens from the thing that was pressed, then the page arrives through it.
  const wipe = $('.u-wipe');
  function go(route, arg, from) {
    if (moving) return;
    if (route === state.route) { if (route === 'home' && arg && arg.top) { if (!reel || !reel.top()) scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }); } else if (route === 'niva' && chat && arg && (arg.ask || arg.lang)) chat.open(arg); return; }
    // Niva is entered through her own doorway: it is drawn, it fills with light, and it opens onto the conversation
    if (route === 'niva' && splash.can()) {
      moving = true; let entered = false;
      const enter = () => { if (entered) return; entered = true; show(route, arg, true); };
      const full = !doorSeen; doorSeen = true;
      splash.door({ full, enter, sun: () => (chat ? chat.sun() : null), end: () => { enter(); moving = false; } });
      return;
    }
    // and left the same way: the doorway closes behind you onto the landing page
    if (state.route === 'niva' && route === 'home' && chat && splash.can()) {
      moving = true; let left = false;
      const leave = () => { if (left) return; left = true; show(route, arg, true); };
      splash.door({ back: true, sun: () => chat.sun(), enter: leave, end: () => { leave(); moving = false; } });
      return;
    }
    if (!from || reduced() || !wipe || !wipe.animate) { show(route, arg); return; }
    moving = true;
    const o = from.getBoundingClientRect(), x = o.left + o.width / 2, y = o.top + o.height / 2;
    const reach = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 24;
    wipe.style.setProperty('--x', x + 'px'); wipe.style.setProperty('--y', y + 'px'); wipe.classList.add('on');
    let over = false;
    const end = () => { if (over) return; over = true; wipe.classList.remove('on'); try { wipe.getAnimations().forEach((a) => a.cancel()); } catch (e) { /* nothing to cancel */ } moving = false; };
    const open = wipe.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${reach}px at ${x}px ${y}px)` }], { duration: 640, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' });
    setTimeout(() => { if (!over) { end(); if (state.route !== route) show(route, arg); } }, 2600);
    open.finished.then(() => {
      if (over) return;
      try { show(route, arg, true); } catch (e) { end(); throw e; }
      wipe.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 560, easing: 'ease-out', fill: 'forwards' }).finished.then(end, end);
    }, () => { end(); show(route, arg); });
  }
  document.addEventListener('click', (e) => {
    const j = e.target.closest && e.target.closest('[data-jump]');
    if (j) { const el = document.getElementById(j.dataset.jump); if (el) { e.preventDefault(); if (!reel || !reel.jump(j.dataset.jump)) el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }); } return; }
    const a = e.target.closest && e.target.closest('[data-go]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const arg = {}; if (a.dataset.ask) arg.ask = a.dataset.ask; if (a.dataset.lang) arg.lang = a.dataset.lang; if (a.hasAttribute('data-top')) arg.top = true;
    go(a.dataset.go, arg, a.hasAttribute('data-wipe') ? a : null);
  });
  addEventListener('hashchange', () => { const r = routeNow(); if (r !== state.route && !moving) show(r); });
  // a question sent from the landing page: from a prompt's own button, or from the sun on the opening screen.
  // With nothing typed there, the sun sends the example that is standing on the horizon.
  $$('[data-ask-form]').forEach((f) => f.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('input, textarea', f), own = inp.value.trim(), arg = {};
    if (own) arg.ask = own; else if (f.dataset.sample) { arg.ask = f.dataset.sample; if (f.dataset.lang) arg.lang = f.dataset.lang; }
    const from = $('.u-send', f) || (f.id ? $('button[form="' + f.id + '"]') : null);
    inp.value = ''; try { inp.dispatchEvent(new Event('input', { bubbles: true })); inp.blur(); } catch (x) { /* cleared all the same */ }
    go('niva', arg, from);
  }));

  // ---------- landing: one sky, five scenes ----------
  reel = mountReel({ go, active: () => state.route === 'home' });

  // ---------- landing: the clock ----------
  function tick() { const n = hyderabadNow(); $$('[data-clock]').forEach((el) => { el.textContent = clock(Math.floor(n.hour * 60) / 60); }); }
  tick(); setInterval(tick, 20000);

  watchReveals(document); spotlights();
  // the opening screen's lines arrive once, with the dawn. Coming back to the page later, they are simply there
  $$('.h-in').forEach((el) => el.addEventListener('animationend', (e) => { if (e.target === el) el.classList.remove('h-in'); }));

  // ---------- go ----------
  const first = saved.route && ROUTES.includes(saved.route) && routeNow() === 'home' && saved.route !== 'home' ? saved.route : routeNow();
  if (first !== 'home') show(first, null, true); else reel.start();
  // the opening: the site's own splash on the landing page, Niva's doorway when the page opens on her
  const fresh = !saved.route && splash.can();
  if (fresh && first === 'home') { splash.site({ exit: () => { reel.settle(); reel.dawn(); } }); delete html.dataset.boot; requestAnimationFrame(() => reel.settle()); }
  else {
    if (fresh && first === 'niva') { doorSeen = true; moving = true; splash.door({ full: true, covered: true, sun: () => (chat ? chat.sun() : null), end: () => { moving = false; } }); } else splash.drop();
    delete html.dataset.boot;
    requestAnimationFrame(() => { reel.settle(); reel.dawn(); });
  }
}

start({});
