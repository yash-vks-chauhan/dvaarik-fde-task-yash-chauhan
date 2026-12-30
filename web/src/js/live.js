// What the real Niva puts under an answer. The server sends plain data with each reply (homes from the
// brochure, a date to choose, the day's times, a visit to review, a confirmed visit) and these draw it
// in the same hand as the rest of the site.
import { h, icon, reduced, ease } from './dom.js';
import { PROJECTS, UI, fmt, t } from './data.js';
import { stand, pass, priceOf } from './cards.js';

const L = {
  changeDate: { en: 'Change date', hi: 'तारीख बदलें', hing: 'Date badlein', te: 'తేదీ మార్చండి' },
  addCal: { en: 'Add to calendar', hi: 'कैलेंडर में जोड़ें', hing: 'Calendar mein jodein', te: 'క్యాలెండర్‌లో చేర్చండి' },
  past: { en: 'Past', hi: 'बीत गया', hing: 'Beet gaya', te: 'గడిచింది' },
  sunday: { en: 'Sundays closed · IST', hi: 'रविवार को बंद · IST', hing: 'Sunday ko band · IST', te: 'ఆదివారం సెలవు · IST' },
  earlier: { en: 'Earlier days', hi: 'पिछले दिन', hing: 'Pichhle din', te: 'ముందు రోజులు' },
  later: { en: 'Later days', hi: 'आगे के दिन', hing: 'Aage ke din', te: 'తర్వాతి రోజులు' },
  date: { en: 'Date', hi: 'तारीख', hing: 'Date', te: 'తేదీ' },
  time: { en: 'Time', hi: 'समय', hing: 'Time', te: 'సమయం' },
  name: { en: 'Name', hi: 'नाम', hing: 'Naam', te: 'పేరు' },
  phone: { en: 'Phone', hi: 'फ़ोन', hing: 'Phone', te: 'ఫోన్' },
  edit: { en: 'Edit', hi: 'बदलें', hing: 'Badlein', te: 'మార్చండి' },
  page: { en: 'Brochure, page {n}', hi: 'ब्रोशर, पेज {n}', hing: 'Brochure, page {n}', te: 'బ్రోచర్, పేజీ {n}' },
  suggested: { en: 'Closest free times', hi: 'सबसे नज़दीकी खाली समय', hing: 'Sabse paas ke free times', te: 'దగ్గరి ఖాళీ సమయాలు' },
};
const l = (k, lang, vars) => t(L, k, lang, vars);
const label = (text) => h('p', { class: 'k-label', text });

// the server names projects in English; the page knows them by a short id
export const pid = (name) => { const id = String(name || '').toLowerCase(); return PROJECTS[id] ? id : null; };
export const pname = (name, lang) => { const id = pid(name); return id ? PROJECTS[id].name[lang] : String(name || ''); };
const parea = (p, lang) => { const id = pid(p.project); return id ? PROJECTS[id].area[lang] : String(p.location || '').split(',')[0]; };
const addDays = (key, n) => { const d = new Date(key + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const isProjectChoice = (turn) => !!(turn.choices && turn.choices.length > 1 && turn.choices.every((c) => pid(c)));

function track(home, lo, hi) {
  const at = (n) => ((n - lo) / (hi - lo)) * 100, a = at(home.min_lakh);
  return h('span', { class: 'k-track', 'aria-hidden': 'true' }, h('i', { style: `left:${a.toFixed(1)}%;width:${(at(home.max_lakh) - a).toFixed(1)}%` }));
}
const axis = (homes) => ({ lo: Math.min(...homes.map((x) => x.min_lakh)) - 10, hi: Math.max(...homes.map((x) => x.max_lakh)) + 14 });

// one project, as the brochure has it
function project(p, x) {
  const u = (k, v) => t(UI, k, x.lang, v), id = pid(p.project), name = pname(p.project, x.lang), ax = axis(p.homes.length ? p.homes : [{ min_lakh: 50, max_lakh: 100 }]);
  return h('article', { class: 'k k-project u-spot' },
    h('div', { class: 'k-hero' }, h('h3', { class: 'k-title' }, name, h('span', { text: parea(p, x.lang) })), id && stand(id)),
    p.homes.length ? h('div', { class: 'k-homes' }, p.homes.map((hm) => h('div', { class: 'k-row k-row-flat' },
      h('span', { class: 'k-row-name' }, hm.bhk + ' BHK', h('small', { text: fmt.sqft(x.lang, hm.sqft) })), track(hm, ax.lo, ax.hi), h('span', { class: 'k-row-val', text: fmt.range(x.lang, hm.min_lakh, hm.max_lakh) })))) : null,
    p.amenities ? h('ul', { class: 'k-tags' }, p.amenities.split(/,\s*/).map((a) => h('li', { text: a }))) : null,
    p.possession ? h('p', { class: 'k-when' }, h('span', { class: 'k-label', text: u('possession') }), h('b', { text: p.possession })) : null,
    p.fit ? h('p', { class: 'k-fit', text: p.fit }) : null,
    x.live && h('div', { class: 'k-foot' }, h('button', { type: 'button', class: 'u-link', onclick: () => x.ask(u('visitThis', { name })) }, u('visitThis', { name }), icon('arrow'))));
}

// several projects: every home on one scale
function homes(props, x) {
  const all = props.flatMap((p) => p.homes), ax = axis(all);
  return h('fieldset', { class: 'k k-list', disabled: !x.live }, props.flatMap((p) => {
    const name = pname(p.project, x.lang), ask = t(UI, 'askAbout', x.lang, { name });
    return [...p.homes.map((hm) => h('button', { type: 'button', class: 'k-row', onclick: () => x.ask(ask) },
      h('span', { class: 'k-row-name' }, `${name} · ${hm.bhk} BHK`, h('small', { text: `${parea(p, x.lang)} · ${fmt.sqft(x.lang, hm.sqft)}` })), track(hm, ax.lo, ax.hi), h('span', { class: 'k-row-val', text: fmt.range(x.lang, hm.min_lakh, hm.max_lakh) }), icon('arrow'))),
    p.fit ? h('p', { class: 'k-fit k-fit-row', text: p.fit }) : null];
  }));
}

// which project to visit
function pickProject(choices, x) {
  const ids = choices.map(pid), ax = axis(ids.map((id) => ({ min_lakh: PROJECTS[id].min, max_lakh: PROJECTS[id].max })));
  return h('fieldset', { class: 'k k-list', disabled: !x.live }, choices.map((c, i) => { const p = PROJECTS[ids[i]];
    return h('button', { type: 'button', class: 'k-row', onclick: () => x.ask(c, p.name[x.lang]) },
      h('span', { class: 'k-row-name' }, p.name[x.lang], h('small', { text: p.area[x.lang] })), track({ min_lakh: p.min, max_lakh: p.max }, ax.lo, ax.hi), h('span', { class: 'k-row-val', text: priceOf(ids[i], x.lang) }), icon('arrow')); }));
}

// a day: the week as one ribbon, a week at a time
function dates(c, x) {
  const u = (k) => t(UI, k, x.lang);
  let page = 0;
  const days = h('div', { class: 'k-days is-none', role: 'group', 'aria-label': u('pickDay'), style: '--n:7' });
  const cap = h('b', { class: 'k-cal-cap', 'aria-live': 'polite' });
  const prev = h('button', { type: 'button', class: 'k-cal-go', 'aria-label': l('earlier', x.lang), onclick: () => { page--; draw(); } }, icon('back'));
  const next = h('button', { type: 'button', class: 'k-cal-go', 'aria-label': l('later', x.lang), onclick: () => { page++; draw(); } }, icon('arrow'));
  function draw() {
    const start = addDays(c.earliest, page * 7), a = fmt.parts(start), b = fmt.parts(addDays(start, 6));
    cap.textContent = a.m === b.m ? fmt.month(x.lang, a.m, a.y) : `${fmt.month(x.lang, a.m, a.y)} · ${fmt.month(x.lang, b.m, b.y)}`;
    prev.disabled = page === 0; next.disabled = page >= 25;
    days.replaceChildren(...Array.from({ length: 7 }, (_, i) => { const key = addDays(start, i), s = fmt.dayShort(x.lang, key), closed = fmt.parts(key).wd === 0;
      return h('button', { type: 'button', class: 'k-day' + (closed ? ' is-closed' : ''), disabled: closed, 'aria-label': fmt.day(x.lang, key) + (closed ? ', ' + u('closed') : ''), onclick: () => x.send(key, fmt.day(x.lang, key)) },
        h('span', { text: s.wd }), h('b', { text: s.d }), h('small', { text: closed ? u('closed') : s.mon })); }));
  }
  draw();
  return h('fieldset', { class: 'k k-slot k-date', disabled: !x.live }, h('div', { class: 'k-cal-top' }, label(u('pickDay')), h('div', { class: 'k-cal-nav' }, prev, cap, next)), days, h('p', { class: 'k-note', text: l('sunday', x.lang) }));
}

// an hour: every half hour from ten to six stands on the sun's path, and the sun goes to the one you pick
function times(c, x) {
  const u = (k) => t(UI, k, x.lang);
  let time = null, at = null, raf = 0;
  const mins = (clock) => { const [hh, mm] = clock.split(':').map(Number); return hh * 60 + mm; };
  const X = (clock) => Math.min(94, Math.max(6, 8 + ((mins(clock) - 600) / 480) * 84));
  const lift = (px) => Math.sqrt(Math.max(0, 1 - ((px - 50) / 44) ** 2));
  const why = (s) => (s.status === 'booked' ? u('booked') : s.status === 'past' || Date.parse(`${c.date}T${s.time}:00+05:30`) <= Date.now() ? l('past', x.lang) : '');
  const dots = c.slots.map((s) => h('i', { class: 'k-time', style: `--x:${X(s.time).toFixed(2)}%;--y:${lift(X(s.time)).toFixed(3)}` }));
  const sun = h('i', { class: 'k-arc-sun' });
  const arc = h('div', { class: 'k-arc k-arc-day', 'aria-hidden': 'true' },
    h('span', { class: 'k-arc-line', html: '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M6 100A44 100 0 0 1 94 100" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="1 5" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>' }),
    sun, h('div', { class: 'k-times' }, dots), h('span', { class: 'k-arc-end', text: '10 AM' }), h('span', { class: 'k-arc-end k-arc-end-b', text: '6 PM' }));
  const put = (px) => { at = px; arc.style.setProperty('--sx', px.toFixed(2) + '%'); arc.style.setProperty('--sy', lift(px).toFixed(4)); };
  const travel = (to) => {
    if (raf) cancelAnimationFrame(raf); raf = 0;
    if (at == null || reduced() || !arc.isConnected) { put(to); return; }
    const from = at, t0 = performance.now(), dur = 520 + Math.abs(to - from) * 7;
    const step = () => { const k = Math.min(1, Math.max(0, (performance.now() - t0) / dur)); put(from + (to - from) * ease(k)); raf = k < 1 ? requestAnimationFrame(step) : 0; };
    raf = requestAnimationFrame(step);
  };
  const picked = h('p', { class: 'k-picked', 'aria-live': 'polite' });
  const go = h('button', { type: 'button', class: 'u-btn u-btn-pri', disabled: true, onclick: () => { if (time) x.send(fmt.time(time)); } }, u('next'), icon('arrow'));
  const btns = c.slots.map((s, i) => { const off = why(s), alt = c.alternatives.includes(s.time);
    return h('button', { type: 'button', class: 'k-tb' + (alt ? ' is-alt' : ''), disabled: !!off, 'aria-pressed': 'false', 'aria-label': fmt.time(s.time) + (off ? ', ' + off : ''), title: off || null,
      onclick: () => { time = s.time; btns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i))); dots.forEach((d, j) => d.setAttribute('aria-pressed', String(j === i)));
        arc.classList.add('is-set'); travel(X(s.time)); go.disabled = false; picked.replaceChildren(h('b', { class: 'u-num', text: fmt.time(s.time) }), h('span', { text: fmt.day(x.lang, c.date) })); } },
      fmt.time(s.time).replace(' ', '\u202f')); });
  picked.replaceChildren(h('span', { text: `${pname(c.project, x.lang)} · ${fmt.day(x.lang, c.date)} · IST` }));
  return h('fieldset', { class: 'k k-slot k-hours', disabled: !x.live }, label(u('pickTime')), arc,
    c.alternatives.length ? h('p', { class: 'k-note k-alt-note', text: l('suggested', x.lang) }) : null,
    h('div', { class: 'k-tgrid', role: 'group', 'aria-label': u('pickTime') }, btns),
    h('div', { class: 'k-actions' }, picked, go),
    h('button', { type: 'button', class: 'u-link k-redate', onclick: () => x.send(l('changeDate', x.lang), null, 'date') }, icon('calendar'), l('changeDate', x.lang)));
}

// the visit, read back before it is booked. Each line can be changed
function review(turn, x) {
  const v = turn.visit, u = (k) => t(UI, k, x.lang), yes = turn.choices && turn.choices[0], no = turn.choices && turn.choices[1];
  const rows = [['project', u('project'), `${pname(v.project, x.lang)}, ${String(v.location || '').split(',')[0]}`], ['date', l('date', x.lang), fmt.day(x.lang, v.date)], ['time', l('time', x.lang), fmt.time(v.time) + ' IST'], ['name', l('name', x.lang), v.name], ['phone', l('phone', x.lang), v.phone]];
  return h('fieldset', { class: 'k k-review', disabled: !x.live },
    rows.map(([field, name, value]) => h('div', { class: 'k-r-row' }, h('span', { class: 'k-label', text: name }), h('b', { text: value }),
      h('button', { type: 'button', class: 'u-link', 'aria-label': `${l('edit', x.lang)} ${name}`, onclick: () => x.send(`${l('edit', x.lang)} ${name}`, null, field) }, u('change')))),
    yes && h('div', { class: 'k-actions' }, h('button', { type: 'button', class: 'u-btn u-btn-pri', onclick: () => x.ask(yes) }, yes, icon('check')),
      no && h('button', { type: 'button', class: 'u-btn u-btn-ghost', onclick: () => x.ask(no) }, no)));
}

export function bookingOf(turn) {
  const v = turn.visit, ref = (/UID:([^@\r\n]+)/.exec(turn.calendar || '') || [])[1] || '';
  return { project: pid(v.project), day: v.date, time: v.time, name: v.name, phone: v.phone, id: ref.replace(/[^a-z0-9]/gi, '').slice(0, 8).toUpperCase(), calendar: turn.calendar };
}
// the visit pass, with the calendar file the server made for it
export function ticket(b, lang) {
  if (!b || !b.project) return null;
  const el = pass(b, lang, null);
  if (b.calendar) { try {
    const url = URL.createObjectURL(new Blob([b.calendar], { type: 'text/calendar;charset=utf-8' }));
    el.querySelector('.k-pass-foot').append(h('a', { class: 'u-link', href: url, download: 'Sunrise-visit.ics' }, icon('calendar'), l('addCal', lang)));
  } catch (e) { /* no file here, the pass still stands */ } }
  return el;
}

const sources = (list, lang) => h('p', { class: 'n-src' }, list.map((s) => h('a', { href: '/brochure.pdf#page=' + s.page, target: '_blank', rel: 'noopener' }, icon('book'), `${pname(s.project, lang)} · ${l('page', lang, { n: s.page })}`)));

// One reply from the server, laid out: the words to show, the things under them, and what to offer next.
// x: { lang, live, ask(text, shown), send(message, shown, edit) }
export function layout(turn, x) {
  const props = turn.properties || [], cards = [], chips = [];
  let text = String(turn.reply || '');
  const single = props.length === 1, listed = props.length > 1 && !!turn.comparison;
  // the brochure lines are on the card, so the words keep only what was said around them
  if (single || listed) { const kept = text.split('\n\n').filter((para) => !props.some((p) => para.startsWith(p.project + ' · '))); if (kept.length) text = kept.join('\n'); }
  if (turn.visit) text = text.split('\n').slice(0, -2).join('\n').trim() || text;
  if (turn.visit && turn.calendar) cards.push(ticket(bookingOf(turn), x.lang));
  else if (turn.visit) cards.push(review(turn, x));
  if (single) cards.push(project(props[0], x)); else if (listed) cards.push(homes(props, x));
  if (x.live && turn.time_picker) cards.push(times(turn.time_picker, x));
  if (x.live && turn.date_picker) cards.push(dates(turn.date_picker, x));
  if (x.live && isProjectChoice(turn)) cards.push(pickProject(turn.choices, x));
  else if (!turn.visit) for (const c of turn.choices || []) chips.push({ label: c, say: c });
  if (props.length > 1 && !listed) for (const p of props) { const say = t(UI, 'visitThis', x.lang, { name: pname(p.project, x.lang) }); chips.push({ label: say, say }); }
  for (const s of turn.suggestions || []) chips.push({ label: s, say: s });
  return { text, cards: cards.filter(Boolean), chips, sources: turn.sources && turn.sources.length ? sources(turn.sources, x.lang) : null };
}
