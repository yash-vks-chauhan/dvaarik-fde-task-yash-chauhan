// Small motion helpers: words that rise in, things that appear as they scroll into view,
// a light that follows the pointer across a card, a card that leans toward it, a typed placeholder.
import { $$, reduced } from './dom.js';

export function splitWords(el) {
  if (el.dataset.splitDone) return; el.dataset.splitDone = '1';
  const text = el.textContent; el.setAttribute('aria-label', text); el.textContent = '';
  text.split(/\s+/).filter(Boolean).forEach((w, i, all) => {
    const outer = document.createElement('span'); outer.className = 'fx-w'; outer.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('span'); inner.textContent = w; inner.style.setProperty('--i', i);
    outer.append(inner); el.append(outer); if (i < all.length - 1) el.append(' ');
  });
}

export function watchReveals(root) {
  $$('[data-split]', root).forEach(splitWords);
  const els = $$('[data-reveal], [data-split]', root);
  if (reduced() || !('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => {
    let k = 0;
    for (const e of entries) if (e.isIntersecting) { e.target.style.setProperty('--stagger', k++); e.target.classList.add('is-in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  els.forEach((el) => io.observe(el));
}

// one listener for every card with the pointer light
export function spotlights() {
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest && e.target.closest('.u-spot'); if (!el) return;
    const r = el.getBoundingClientRect(); el.style.setProperty('--mx', e.clientX - r.left + 'px'); el.style.setProperty('--my', e.clientY - r.top + 'px');
  }, { passive: true });
}

export function tilt(el, max) {
  if (reduced() || !el) return;
  const m = max || 7;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', (-y * m).toFixed(2) + 'deg'); el.style.setProperty('--ry', (x * m).toFixed(2) + 'deg');
  }, { passive: true });
  el.addEventListener('pointerleave', () => { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); });
}

// types example questions into a field's placeholder, one after another
export function typed(input, phrases) {
  if (!input) return;
  if (reduced()) { input.placeholder = phrases[0]; return; }
  let p = 0, n = 0, dir = 1, timer = 0;
  const tick = () => {
    const s = phrases[p]; n += dir; input.placeholder = s.slice(0, n) || ' ';
    let wait = dir > 0 ? 46 + Math.random() * 40 : 18;
    if (dir > 0 && n >= s.length) { dir = -1; wait = 1900; } else if (dir < 0 && n <= 0) { dir = 1; p = (p + 1) % phrases.length; wait = 380; }
    timer = setTimeout(tick, wait);
  };
  tick();
  return () => clearTimeout(timer);
}
