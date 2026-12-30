// The things Niva puts under an answer: a project, a price list, a comparison, a budget,
// the steps of booking a visit and the visit pass itself.
import { h, icon, mark, reduced, ease } from './dom.js';
import { PROJECTS, ORDER, UI, fmt, t } from './data.js';
import { budgetFit, possessionText } from './niva.js';
import { elevation } from './art.js';

let seq = 0;
const uid = (name) => `${name}-${++seq}`;

export const priceOf = (id, lang) => { const p = PROJECTS[id]; return p.min ? fmt.range(lang, p.min, p.max) : fmt.from(lang, p.from); };
export function projectFacts(id, lang) {
  const p = PROJECTS[id], u = (k, v) => t(UI, k, lang, v), rows = [];
  rows.push([u('price'), priceOf(id, lang)]);
  if (p.type) rows.push([u('home'), p.type]);
  if (p.size) rows.push([u('size'), fmt.sqft(lang, p.size)]);
  if (p.amenities) rows.push([u('amenities'), fmt.list(lang, p.amenities[lang])]);
  if (p.parking) rows.push([u('parking'), u('parkingOne')]);
  if (p.possession) rows.push([u('possession'), possessionText(lang, p)]);
  return rows;
}
export const factList = (rows) => h('dl', { class: 'k-facts' }, rows.map(([k, v]) => h('div', null, h('dt', { text: k }), h('dd', { text: v }))));
export const art = (id, cls) => h('div', { class: 'k-art' + (cls ? ' ' + cls : ''), data: { id }, html: elevation(id) });
// an address drawn in fine line, with nothing under it: it stands on whatever line it is set on
export const stand = (id, cls) => h('span', { class: 'k-stand' + (cls ? ' ' + cls : ''), data: { id }, 'aria-hidden': 'true', html: elevation(id, true) });
const label = (text) => h('p', { class: 'k-label', text });
const LAKH = { en: 'lakh', hi: 'लाख', hing: 'lakh', te: 'లక్షలు' };
const SQFT = { en: 'sq ft', hi: 'वर्ग फुट', hing: 'sq ft', te: 'చ.అ.' };
const AXIS = (() => { const all = ORDER.map((id) => PROJECTS[id]); return { lo: Math.min(...all.map((p) => p.min || p.from)) - 10, hi: Math.max(...all.map((p) => p.max || p.from)) + 14 }; })();
const track = (id) => { const p = PROJECTS[id], at = (n) => ((n - AXIS.lo) / (AXIS.hi - AXIS.lo)) * 100, a = at(p.min || p.from), b = p.max ? at(p.max) : 100;
  return h('span', { class: 'k-track', 'aria-hidden': 'true' }, h('i', { class: p.max ? '' : 'open', style: `left:${a.toFixed(1)}%;width:${(b - a).toFixed(1)}%` })); };
// a row of small windows, lit in a pattern that belongs to one reference
function windows(id) {
  let s = 7; for (const ch of String(id)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return h('span', { class: 'k-pass-code', 'aria-hidden': 'true' }, Array.from({ length: 48 }, () => h('i', { class: next() < 0.42 ? 'on' : '' })));
}
const rowBtn = (id, lang, onclick) => { const p = PROJECTS[id];
  return h('button', { type: 'button', class: 'k-row', onclick },
    h('span', { class: 'k-row-name' }, p.name[lang], h('small', { text: p.area[lang] })), track(id), h('span', { class: 'k-row-val', text: priceOf(id, lang) }), icon('arrow')); };

const RENDER = {
  project(c, x) {
    const p = PROJECTS[c.id], u = (k, v) => t(UI, k, x.lang, v), name = p.name[x.lang];
    const stat = (title, big, small) => h('div', { class: 'k-stat' }, h('span', { class: 'k-label', text: title }), h('p', null, h('b', { class: 'u-num', text: big }), ' ', small && h('small', { text: small })));
    const poss = p.possession ? possessionText(x.lang, p) : '', cut = poss.lastIndexOf(' ');
    const tags = [].concat(p.type ? [p.type] : [], p.amenities ? p.amenities[x.lang] : [], p.parking ? [u('parkingOne')] : []);
    return h('article', { class: 'k k-project u-spot' },
      h('div', { class: 'k-hero' }, h('h3', { class: 'k-title' }, name, h('span', { text: p.area[x.lang] })), stand(c.id)),
      h('div', { class: 'k-stats' },
        stat(u('price'), p.min ? `\u20b9${p.min}\u2013${p.max}` : `\u20b9${p.from}+`, LAKH[x.lang]),
        p.size ? stat(u('size'), fmt.num(p.size), SQFT[x.lang]) : null,
        p.possession ? stat(u('possession'), poss.slice(0, cut), poss.slice(cut + 1)) : null),
      tags.length ? h('ul', { class: 'k-tags' }, tags.map((tg) => h('li', { text: tg }))) : null,
      !p.size && h('p', { class: 'k-note', text: u('ask') }),
      h('div', { class: 'k-foot' }, h('button', { type: 'button', class: 'u-link', onclick: () => x.ask(u('visitThis', { name })) }, u('visitThis', { name }), icon('arrow'))));
  },
  prices(c, x) {
    return h('div', { class: 'k k-list' }, ORDER.map((id) => rowBtn(id, x.lang, () => x.ask(t(UI, 'askAbout', x.lang, { name: PROJECTS[id].name[x.lang] })))));
  },
  compare(c, x) {
    const u = (k) => t(UI, k, x.lang), ids = c.ids, dash = () => h('span', { class: 'k-soft', text: u('ask') });
    const row = (name, fn) => h('tr', null, h('th', { scope: 'row', text: name }), ids.map((id) => { const v = fn(PROJECTS[id], id); return h('td', null, v == null ? dash() : v); }));
    return h('div', { class: 'k k-compare' }, h('div', { class: 'k-scroll' }, h('table', null,
      h('thead', null, h('tr', null, h('td'), ids.map((id) => h('th', { scope: 'col' }, PROJECTS[id].name[x.lang], h('small', { text: PROJECTS[id].area[x.lang] }), stand(id, 'k-th-art'))))),
      h('tbody', null,
        row(u('price'), (p, id) => h('span', { class: 'k-price' }, h('b', { text: priceOf(id, x.lang) }), track(id))),
        row(u('home'), (p) => p.type || null),
        row(u('size'), (p) => (p.size ? fmt.sqft(x.lang, p.size) : null)),
        row(u('amenities'), (p) => (p.amenities ? fmt.list(x.lang, p.amenities[x.lang]) : null)),
        row(u('parking'), (p) => (p.parking ? u('parkingOne') : null)),
        row(u('possession'), (p) => (p.possession ? possessionText(x.lang, p) : null))))));
  },
  budget(c, x) {
    const LO = 30, HI = 140, pct = (v) => ((Math.min(HI, Math.max(LO, v)) - LO) / (HI - LO)) * 100;
    const id = uid('budget'), out = h('output', { for: id, class: 'k-big' }), rows = h('div', { class: 'k-b-rows' });
    const input = h('input', { id, class: 'u-range', type: 'range', min: LO, max: HI, step: 1, value: Math.min(HI, Math.max(LO, c.amount)), 'aria-label': t(UI, 'yourBudget', x.lang) });
    const draw = () => {
      const amount = Number(input.value); out.textContent = fmt.lakh(x.lang, amount); input.style.setProperty('--at', pct(amount) + '%');
      rows.replaceChildren(...budgetFit(amount).map((f) => { const p = PROJECTS[f.id], a = p.min || p.from, b = p.max || HI;
        const state = f.state === 'fits' ? t(UI, 'fits', x.lang) : f.state === 'some' ? t(UI, 'fitsSome', x.lang) : t(UI, 'above', x.lang, { n: f.gap });
        return h('div', { class: 'k-b-row', data: { state: f.state } },
          h('div', { class: 'k-b-name' }, h('b', { text: p.name[x.lang] }), h('span', { text: priceOf(f.id, x.lang) })),
          h('div', { class: 'k-b-track' }, h('i', { class: p.max ? '' : 'open', style: `left:${pct(a)}%;width:${pct(b) - pct(a)}%` }), h('u', { style: `left:${pct(amount)}%` })),
          h('div', { class: 'k-b-state', text: state })); }));
    };
    input.addEventListener('input', draw); draw();
    return h('div', { class: 'k k-budget k-keep' }, h('div', { class: 'k-b-head' }, h('label', { for: id, class: 'k-label', text: t(UI, 'yourBudget', x.lang) }), out), input, rows);
  },
  pickProject(c, x) {
    return h('fieldset', { class: 'k k-list', disabled: !x.live }, ORDER.map((id) => rowBtn(id, x.lang, () => x.act('pickProject', { id }, PROJECTS[id].name[x.lang]))));
  },
  // A day and a time. The week is one ribbon with a light that slides to the chosen day.
  // The six visit slots sit on the sun's path through the day, and the sun travels to the one you pick.
  pickSlot(c, x) {
    let day = c.day, time = c.time, at = null, raf = 0;
    const u = (k, v) => t(UI, k, x.lang, v), n = c.slots.length;
    const X = n === 6 ? [10, 24, 38, 52, 74, 90] : c.slots.map((s, i) => 10 + (i * 80) / Math.max(1, n - 1));
    const lift = (px) => Math.sqrt(Math.max(0, 1 - ((px - 50) / 44) ** 2));
    const days = h('div', { class: 'k-days', role: 'group', 'aria-label': u('pickDay'), style: `--n:${c.days.length}` }, h('i', { class: 'k-days-at', 'aria-hidden': 'true' }));
    const dayBtns = c.days.map((d) => { const s = fmt.dayShort(x.lang, d.key);
      return h('button', { type: 'button', class: 'k-day' + (d.closed ? ' is-closed' : ''), disabled: d.closed, onclick: () => { day = d.key; if (x.taken(day, time)) time = c.slots.find((sl) => !x.taken(day, sl)) || time; draw(true); } },
        h('span', { text: s.wd }), h('b', { text: s.d }), h('small', { text: d.closed ? u('closed') : s.mon }),
        !d.closed && h('i', { class: 'k-day-free', 'aria-hidden': 'true' }, c.slots.map((sl) => h('u', { class: x.taken(d.key, sl) ? 'x' : '' })))); });
    days.append(...dayBtns);
    const timeBtns = c.slots.map((sl, i) => h('button', { type: 'button', class: 'k-time', style: `--x:${X[i]}%;--y:${lift(X[i]).toFixed(3)}`, onclick: () => { time = sl; draw(true); } }, h('span', { text: fmt.time(sl).replace(/\s?[AP]M$/, '') })));
    const sun = h('i', { class: 'k-arc-sun', 'aria-hidden': 'true' });
    const arc = h('div', { class: 'k-arc' },
      h('span', { class: 'k-arc-line', 'aria-hidden': 'true', html: '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M6 100A44 100 0 0 1 94 100" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="1 5" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>' }),
      sun, h('div', { class: 'k-times', role: 'group', 'aria-label': u('pickTime') }, timeBtns));
    const put = (px) => { at = px; arc.style.setProperty('--sx', px.toFixed(2) + '%'); arc.style.setProperty('--sy', lift(px).toFixed(4)); };
    const travel = (to, animate) => {
      if (raf) cancelAnimationFrame(raf); raf = 0;
      if (!animate || at == null || reduced() || !arc.isConnected || typeof requestAnimationFrame !== 'function') { put(to); return; }
      const from = at, t0 = performance.now(), dur = 520 + Math.abs(to - from) * 7;
      const step = () => { const k = Math.min(1, Math.max(0, (performance.now() - t0) / dur)); put(from + (to - from) * ease(k)); raf = k < 1 ? requestAnimationFrame(step) : 0; };
      raf = requestAnimationFrame(step);
    };
    const go = h('button', { type: 'button', class: 'u-btn u-btn-pri', onclick: () => x.act('pickSlot', { day, time }, `${fmt.day(x.lang, day)}, ${fmt.time(time)}`) }, c.cta || u('next'), icon('arrow'));
    const picked = h('p', { class: 'k-picked', 'aria-live': 'polite' });
    function draw(animate) {
      const di = c.days.findIndex((d) => d.key === day), ti = c.slots.indexOf(time), ok = di >= 0 && ti >= 0 && !x.taken(day, time);
      days.style.setProperty('--at', Math.max(0, di)); days.classList.toggle('is-none', di < 0);
      dayBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === di)));
      timeBtns.forEach((b, i) => { const sl = c.slots[i], full = x.taken(day, sl); b.disabled = full; b.classList.toggle('is-full', full);
        b.setAttribute('aria-pressed', String(i === ti && !full)); b.setAttribute('aria-label', fmt.time(sl) + (full ? ', ' + u('booked') : '')); });
      go.disabled = !ok; arc.classList.toggle('is-set', ok);
      picked.replaceChildren(...(ok ? [h('b', { class: 'u-num', text: fmt.time(time) }), h('span', { text: fmt.day(x.lang, day) })] : []));
      if (ti >= 0) travel(X[ti], animate);
      if (c.onPick) c.onPick(day, time, ok);
    }
    draw(false);
    return h('fieldset', { class: 'k k-slot', disabled: !x.live }, label(u('pickDay')), days, label(u('pickTime')), arc, h('div', { class: 'k-actions' }, picked, go));
  },
  who(c, x) {
    const nid = uid('visitor-name'), pid = uid('visitor-phone'), err = h('p', { class: 'k-err', role: 'alert' });
    const name = h('input', { id: nid, name: 'visitor-name', type: 'text', autocomplete: 'off', placeholder: t(UI, 'namePh', x.lang), value: c.name || '', maxlength: 60 });
    const phone = h('input', { id: pid, name: 'visitor-phone', type: 'tel', inputmode: 'tel', autocomplete: 'off', placeholder: t(UI, 'phonePh', x.lang), value: c.phone || '', maxlength: 20 });
    return h('form', { class: 'k k-who', novalidate: true, onsubmit: (e) => { e.preventDefault();
      const n = name.value.trim(), ph = phone.value.trim();
      if (!n) { err.textContent = t(UI, 'needName', x.lang); name.focus(); return; }
      if ((ph.match(/\d/g) || []).length < 8) { err.textContent = t(UI, 'needPhone', x.lang); phone.focus(); return; }
      err.textContent = ''; x.act('who', { name: n, phone: ph, purpose: c.purpose, note: c.note }, `${n}, ${ph}`); } },
      h('fieldset', { disabled: !x.live },
        h('div', { class: 'k-fields' },
          h('div', { class: 'k-field' }, h('label', { for: nid, text: t(UI, 'name', x.lang) }), name),
          h('div', { class: 'k-field' }, h('label', { for: pid, text: t(UI, 'phone', x.lang) }), phone)),
        err, h('p', { class: 'k-hint', text: t(UI, 'demo', x.lang) }),
        h('div', { class: 'k-actions' }, h('button', { type: 'submit', class: 'u-btn u-btn-pri' }, t(UI, c.purpose === 'call' ? 'callMe' : 'review', x.lang), icon('arrow')))));
  },
  review(c, x) {
    const u = (k) => t(UI, k, x.lang), p = PROJECTS[c.project];
    const line = (name, value, step) => h('div', { class: 'k-r-row' }, h('span', { class: 'k-label', text: name }), h('b', { text: value }), h('button', { type: 'button', class: 'u-link', onclick: () => x.act('change', { step }, `${u('change')}: ${name}`) }, u('change')));
    return h('fieldset', { class: 'k k-review', disabled: !x.live },
      line(u('project'), `${p.name[x.lang]}, ${p.area[x.lang]}`, 'project'), line(u('when'), `${fmt.day(x.lang, c.day)}, ${fmt.time(c.time)}`, 'slot'), line(u('visitor'), `${c.name}, ${c.phone}`, 'who'),
      h('div', { class: 'k-actions' }, h('button', { type: 'button', class: 'u-btn u-btn-pri', onclick: () => x.act('confirm', null, u('confirm')) }, u('confirm'), icon('check')),
        h('button', { type: 'button', class: 'u-btn u-btn-ghost', onclick: () => x.act('cancel', null, u('cancel')) }, u('cancel'))));
  },
  ticket(c, x) { return pass(c.booking, x.lang, x.go); },
  called(c, x) {
    const u = (k) => t(UI, k, x.lang), hd = c.handover;
    return h('article', { class: 'k k-called' }, h('p', { class: 'k-ok' }, icon('check'), u('callAsked')), h('p', { class: 'k-line', text: `${hd.name}, ${hd.phone}` }),
      h('div', { class: 'k-meta' }, h('span', { class: 'k-label', text: u('ref') }), h('b', { class: 'u-num', text: hd.id })),
      h('button', { type: 'button', class: 'u-link', onclick: () => x.go('desk') }, u('seeDesk'), icon('arrow')));
  },
};

// The visit pass: what a booked site visit looks like. Also shown on the landing page and beside the chat.
// o.draft: a line to show in place of 'Visit booked' while nothing is booked yet.
export function pass(b, lang, go, o) {
  const u = (k) => t(UI, k, lang), p = PROJECTS[b.project], d = fmt.dayShort(lang, b.day), draft = o && o.draft;
  return h('article', { class: 'k k-pass u-spot' + (draft ? ' k-pass-draft' : '') },
    h('i', { class: 'k-pass-shine', 'aria-hidden': 'true' }),
    h('div', { class: 'k-pass-top' }, mark('sunrise'), h('span', { class: 'k-pass-brand', text: 'Sunrise Homes' }), draft ? h('span', { class: 'k-pass-soon', text: draft }) : h('span', { class: 'k-ok' }, icon('check'), u('visitBooked'))),
    h('div', { class: 'k-pass-mid' },
      h('div', { class: 'k-pass-date' }, h('span', { text: d.wd }), h('b', { text: d.d }), h('span', { text: d.mon })),
      h('div', { class: 'k-pass-what' }, h('h3', { class: 'k-title' }, p.name[lang], h('span', { text: p.area[lang] })), h('p', { class: 'k-pass-when' }, h('b', { class: 'u-num', text: fmt.time(b.time) }), ' ', h('span', { text: fmt.day(lang, b.day) }))),
      stand(b.project, 'k-pass-art')),
    h('div', { class: 'k-pass-tear', 'aria-hidden': 'true' }),
    h('div', { class: 'k-pass-foot' },
      h('div', null, h('span', { class: 'k-label', text: u('visitor') }), h('b', { text: b.name ? `${b.name}, ${b.phone}` : (o && o.who) || '' })),
      h('div', null, h('span', { class: 'k-label', text: u('ref') }), h('b', { class: 'u-num', text: b.id || (o && o.ref) || '' })),
      windows(b.id || `${b.project}${b.day}${b.time}`),
      go && h('button', { type: 'button', class: 'u-link', onclick: () => go('desk') }, u('seeDesk'), icon('arrow'))));
}

// x: { lang, live, act(name, data, echo), ask(text), go(route), taken(day, time) }
export function renderCard(card, x) { const fn = RENDER[card.type]; return fn ? fn(card, x) : null; }
