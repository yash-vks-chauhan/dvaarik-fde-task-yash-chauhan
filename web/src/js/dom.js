// Small DOM helpers shared by every view.
import { markSvg } from './art.js';

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'data') Object.assign(el.dataset, v);
    else if (k === 'style') el.setAttribute('style', v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(el, k);
    else el.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
}
export const $ = (sel, root) => (root || document).querySelector(sel);
export const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

const S = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
  arrow: `<path d="M4 10h12M11 5l5 5-5 5" ${S}/>`,
  up: `<path d="M10 16V4M5 9l5-5 5 5" ${S}/>`,
  back: `<path d="M16 10H4M9 5l-5 5 5 5" ${S}/>`,
  plus: `<path d="M10 4v12M4 10h12" ${S}/>`,
  check: `<path d="M4.5 10.5l3.5 3.5 7.5-8" ${S}/>`,
  sound: `<path d="M3 8v4h3l4 3V5L6 8H3zM13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5a7 7 0 0 1 0 10" ${S}/>`,
  globe: `<circle cx="10" cy="10" r="7" ${S}/><path d="M3 10h14M10 3c2.4 2.3 2.4 11.700 0 14M10 3c-2.400 2.300-2.400 11.700 0 14" ${S}/>`,
  calendar: `<rect x="3.500" y="4.500" width="13" height="12" rx="2.500" ${S}/><path d="M3.500 8.500h13M7 3v3M13 3v3" ${S}/>`,
  scale: `<path d="M10 4v12M5 16h10M4 7h12M4 7l-1.500 4.500a2.200 2.200 0 0 0 4 0L5 7M16 7l-1.500 4.500a2.200 2.200 0 0 0 4 0L17 7" ${S}/>`,
  rupee: `<path d="M6 4h8M6 7.500h8M6 4c5 0 5 7 0 7l6 5" ${S}/>`,
  person: `<circle cx="10" cy="7" r="3" ${S}/><path d="M4 16.500c.8-3 3.200-4.500 6-4.500s5.200 1.500 6 4.500" ${S}/>`,
  home: `<path d="M3.500 9.500 10 4l6.500 5.500M5.500 8.500V16h9V8.500" ${S}/>`,
  desk: `<rect x="3" y="4" width="14" height="12" rx="2.500" ${S}/><path d="M3 8.500h14M7.500 8.500V16" ${S}/>`,
  spark: `<path d="M10 3v4M10 13v4M3 10h4M13 10h4" ${S}/>`,
  clock: `<circle cx="10" cy="10" r="7" ${S}/><path d="M10 6v4l2.500 2" ${S}/>`,
  pin: `<path d="M10 17s5-4.500 5-8.500a5 5 0 0 0-10 0C5 12.500 10 17 10 17z" ${S}/><circle cx="10" cy="8.500" r="1.800" ${S}/>`,
  x: `<path d="M5 5l10 10M15 5 5 15" ${S}/>`,
  mic: `<rect x="7.500" y="3" width="5" height="9" rx="2.500" ${S}/><path d="M4.500 10a5.500 5.500 0 0 0 11 0M10 15.500v2" ${S}/>`,
  stop: `<rect x="6" y="6" width="8" height="8" rx="1.800" ${S}/>`,
  book: `<path d="M10 6v10M10 6C8.500 4.800 6.500 4.500 4 4.500v10c2.500 0 4.500.3 6 1.500 1.500-1.200 3.500-1.500 6-1.500v-10c-2.500 0-4.500.3-6 1.500z" ${S}/>`,
  refresh: `<path d="M16 10a6 6 0 1 1-1.800-4.300M16 4v3.500h-3.500" ${S}/>`,
  lock: `<rect x="4.500" y="9" width="11" height="7.500" rx="2" ${S}/><path d="M7 9V6.500a3 3 0 0 1 6 0V9" ${S}/>`,
  panel: `<rect x="3" y="4" width="14" height="12" rx="2.500" ${S}/><path d="M12 4v12" ${S}/>`,
};
export function mark(name, cls) { return h('span', { class: 'u-mark u-mark-' + name + (cls ? ' ' + cls : ''), html: markSvg(name) }); }
export function icon(name, cls) { return h('span', { class: 'u-ic' + (cls ? ' ' + cls : ''), html: `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">${ICONS[name] || ''}</svg>` }); }

export const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

// Hyderabad's clock, whatever the visitor's own time zone is.
export function hyderabadNow(d) {
  const t = new Date((d || new Date()).getTime() + 5.5 * 3600 * 1000);
  return { hour: t.getUTCHours() + t.getUTCMinutes() / 60, date: new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()), day: t.getUTCDay() };
}
export function clock(hour) { const m = Math.round(hour * 60); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
