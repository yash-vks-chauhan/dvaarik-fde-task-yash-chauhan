// The landing page's working parts: the three addresses, and the visit picker.
import { h, $$, icon, reduced } from './dom.js';
import { PROJECTS, ORDER, SLOTS, UI, t, fmt } from './data.js';
import { visitDays, possessionText } from './niva.js';
import { renderCard, pass, priceOf } from './cards.js';
import { elevation, FLUSH } from './art.js';
import { tilt } from './fx.js';

const BLURB = {
  lakeview: 'Two blocks by the water, with a pool, a lakeside garden and a gym.',
  orchard: 'Three low blocks among fruit trees, with a play area and a jogging track.',
  skyline: 'One tall tower in Gachibowli, with a rooftop pool, a gym and a coworking lounge.',
};
const no = (i) => String(i + 1).padStart(2, '0');

// ---------- three addresses: each one a shot of its own, standing on the horizon ----------
export function mountHomes(root) {
  if (!root) return [];
  const soft = 'Ask the team', cell = (k, v) => h('div', null, h('dt', { text: k }), h('dd', { class: v ? 'u-num' : 'is-soft', text: v || soft }));
  const list = ORDER.map((id, i) => {
    const p = PROJECTS[id], name = p.name.en, ask = t(UI, 'askAbout', 'en', { name });
    const copy = h('div', { class: 'rl-hcopy' },
      h('p', { class: 'rl-harea' }, h('b', { class: 'u-num', text: no(i) + ' / ' + no(ORDER.length - 1) }), h('span', { text: p.area.en + ', Hyderabad' })),
      h('h3', { class: 'rl-hname', text: name }));
    const draw = h('div', { class: 'rl-draw', html: elevation(id, true) }), refl = h('div', { class: 'rl-refl', html: elevation(id, true) }), scan = h('i', { class: 'rl-scan' });
    const art = h('div', { class: 'rl-hart', 'aria-hidden': 'true' }, draw, scan, refl);
    const facts = h('div', { class: 'rl-hfacts' },
      h('p', { class: 'rl-hblurb', text: BLURB[id] }),
      h('dl', { class: 'rl-hgrid' }, cell('Price', priceOf(id, 'en')), cell('Home', p.type), cell('Size', p.size && fmt.sqft('en', p.size)), cell('Possession', p.possession && possessionText('en', p))),
      h('div', { class: 'rl-hgo' },
        h('button', { type: 'button', class: 'u-btn u-btn-pri', data: { go: 'niva', wipe: '', ask } }, h('i', { class: 'u-orb' }), h('span', { text: ask })),
        h('button', { type: 'button', class: 'u-btn u-btn-ghost', data: { go: 'niva', wipe: '', ask: t(UI, 'visitThis', 'en', { name }) } }, 'Book a visit', icon('arrow'))));
    const el = h('article', { class: 'rl-home', 'aria-label': name + ', ' + p.area.en, data: { id, reveal: '' } }, copy, art, facts);
    const box = FLUSH[id];
    return { id, name, el, copy, art, draw, refl, scan, facts, ratio: box[0] / box[1] };
  });
  root.append(...list.map((x) => x.el));
  return list;
}

// ---------- site visits: pick a day and an hour here, and a pass fills in beside it ----------
export function mountVisit(root, opts) {
  if (!root) return null;
  const go = opts.go;
  let project = 'orchard', chosen = null, first = true;
  const days = visitDays(new Date());
  const taken = () => false;   // Niva checks the real diary when the visit is booked
  const seg = h('div', { class: 'u-seg', role: 'group', 'aria-label': 'Which address' }, ORDER.map((id) => h('button', { type: 'button', 'aria-pressed': String(id === project), data: { id }, text: PROJECTS[id].name.en, onclick: () => { project = id; $$('button', seg).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id))); draw(); } })));
  const passBox = h('div', { class: 'vs-pass' });
  const side = h('div', { class: 'vs-side' }, passBox, h('p', { class: 'vs-note', text: 'Nothing is booked until you confirm it with Niva. She can also offer any half hour from 10 AM to 6 PM.' }));
  function draw() {
    if (!chosen) return;
    passBox.classList.remove('is-new');
    passBox.replaceChildren(pass({ project, day: chosen.day, time: chosen.time }, 'en', null, { draft: 'Not booked yet', who: 'Your name and number', ref: 'Given when you book' }));
    if (!first && !reduced()) { void passBox.offsetWidth; passBox.classList.add('is-new'); }
    first = false;
    if (opts.onChange) opts.onChange(project, chosen);
  }
  const open = days.find((d) => !d.closed && SLOTS.some((s) => !taken(d.key, s)));
  const time0 = open && SLOTS.find((s) => !taken(open.key, s));
  const picker = renderCard({ type: 'pickSlot', project, day: open && open.key, time: time0, days, slots: SLOTS, cta: 'Book this with Niva', onPick(day, time, ok) { chosen = ok ? { day, time } : null; draw(); } },
    { lang: 'en', live: true, taken, go() {}, ask() {},
      act(name, data) { const btn = root.querySelector('.k-slot .k-actions .u-btn'); go('niva', { ask: t(UI, 'visitThis', 'en', { name: PROJECTS[project].name.en }), lang: 'en', slot: { day: data.day, time: data.time } }, btn); } });
  root.append(h('div', { class: 'vs-pick' }, seg, picker), side);
  if (!chosen && open && time0) { chosen = { day: open.key, time: time0 }; draw(); }
  tilt(passBox, 7);
  return { pick: () => chosen };
}
