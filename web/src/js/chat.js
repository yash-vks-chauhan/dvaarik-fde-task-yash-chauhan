// Niva, the assistant. Every answer comes from the Sunrise server (POST /chat), which reads the brochure,
// keeps the visit diary and remembers the conversation by its session id.
// The screen is one horizon. You write on the line, and her sun, standing on it, sends what you wrote:
// the words lift off the line and become the heading of a new turn, the sun sets while she thinks,
// and it comes up again with the answer.
import { h, $, $$, mark, icon, reduced, clamp } from './dom.js';
import { LANGS, PROJECTS, ORDER, SAY, UI, fmt, t } from './data.js';
import { visitDays } from './niva.js';
import { typed, tilt } from './fx.js';
import { projectFacts, factList, priceOf, art } from './cards.js';
import { layout, ticket, bookingOf, isProjectChoice, pid } from './live.js';
import { createVoice } from './voice.js';

// the server calls Hinglish 'mix'
const TO_API = { en: 'en', hi: 'hi', hing: 'mix', te: 'te' }, FROM_API = { en: 'en', hi: 'hi', mix: 'hing', te: 'te' };
const HOURS = { en: '10 AM to 6 PM IST', hi: 'सुबह 10 से शाम 6 बजे IST', hing: '10 AM se 6 PM IST', te: 'ఉ. 10 నుండి సా. 6 వరకు IST' };
const LOST = { en: 'No reply received. Check your connection and try again.', hi: 'जवाब नहीं मिला। कनेक्शन जाँचकर फिर कोशिश करें।', hing: 'Jawab nahi mila. Connection check karke phir try karein.', te: 'సమాధానం రాలేదు. కనెక్షన్ చూసి మళ్లీ ప్రయత్నించండి.' };
const MOVED = { en: 'That step has moved on. Please use the latest message.', hi: 'वह चरण आगे बढ़ चुका है। कृपया नया संदेश देखें।', hing: 'Woh step aage badh chuka hai. Latest message dekhein.', te: 'ఆ దశ ముందుకు వెళ్లింది. తాజా సందేశాన్ని చూడండి.' };
const newId = () => { try { return crypto.randomUUID(); } catch (e) { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); } };
const HTML_LANG = { en: 'en', hi: 'hi', hing: 'hi-Latn', te: 'te' };
const HI = { en: 'Hello, I’m Niva.', hi: 'नमस्ते, मैं निवा हूँ।', hing: 'Namaste, main Niva hoon.', te: 'నమస్తే, నేను నివా.' };
const OURS = { en: 'Our projects', hi: 'हमारे प्रोजेक्ट', hing: 'Hamare projects', te: 'మా ప్రాజెక్టులు' };
const EASE = 'cubic-bezier(.2,.7,.1,1)', MOVE = 620;

export function mountChat(root, opts) {
  const { go } = opts;
  const saved = opts.saved || {};
  let lang = LANGS.some((l) => l.id === saved.lang) ? saved.lang : 'en';
  let log = Array.isArray(saved.log) ? saved.log.slice(-80) : [];
  let sid = typeof saved.sid === 'string' && saved.sid ? saved.sid : newId();
  // what the side shows: the project in focus, a visit being arranged, a visit that was booked
  let eng = Object.assign({ project: null, draft: null, booked: null }, saved.engine);
  let busy = 0, speaking = null, stopHint = null, live = false, still = false, dictated = false, pendingDay = null, localVoice = false;
  const u = (k, v) => t(UI, k, lang, v);
  const starters = () => ['qPrices', 'qCompare', 'qBudget', 'qVisit'].map((k) => ({ label: u(k), say: u(k) }));
  Promise.resolve(opts.info).then((i) => { localVoice = !!(i && i.local_voice); }, () => {});

  // ---------- frame ----------
  const thread = h('div', { class: 'n-thread' });
  const scroller = h('div', { class: 'n-scroll', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversation', tabindex: '0' }, thread);

  const status = h('span', { class: 'n-status' });
  const langs = h('div', { class: 'n-langs', role: 'group', 'aria-label': 'Language' }, LANGS.map((l) =>
    h('button', { type: 'button', data: { lang: l.id }, lang: HTML_LANG[l.id], title: l.label, onclick: () => setLang(l.id, true) }, l.short || l.label)));
  const backLabel = h('span', { class: 'n-lbl' }), newLabel = h('span', { class: 'n-lbl' });
  const backBtn = h('a', { class: 'n-back', href: '#', data: { go: 'home' } }, icon('back'), mark('sunrise'), backLabel);
  const newBtn = h('button', { type: 'button', class: 'n-new', onclick: () => reset() }, icon('plus'), newLabel);
  const idBox = h('div', { class: 'n-id' }, mark('niva'), h('b', { text: 'Niva' }), status);
  const top = h('header', { class: 'n-top' }, backBtn, idBox, h('div', { class: 'n-tools' }, langs, newBtn));

  // the opening screen: a greeting standing above the line
  const hello = h('h1', { class: 'n-hello' }), tagline = h('p', { class: 'n-tagline' });
  const empty = h('div', { class: 'n-empty' }, h('div', { class: 'n-empty-in' }, hello, tagline));

  // the line you write on, and the sun that sends it
  const input = h('textarea', { id: 'niva-input', name: 'niva-question', rows: '1', autocomplete: 'off', enterkeyhint: 'send', maxlength: 900 });
  const note = h('p', { class: 'n-note', role: 'status' });
  const micBtn = h('button', { type: 'button', class: 'n-mic', onclick: () => { if (!busy) voice.toggle(); } }, icon('mic'));
  const voice = createVoice({ lang: () => lang, local: () => localVoice, change: () => showVoice(),
    heard: (text) => { dictated = true; input.value = text; has(); grow(); opts.onDraft && opts.onDraft(text); try { input.focus({ preventScroll: true }); } catch (e) { /* no focus */ } } });
  function showVoice() {
    const on = voice.listening; micBtn.classList.toggle('on', on); micBtn.setAttribute('aria-label', voice.label); micBtn.title = voice.label; micBtn.replaceChildren(icon(on ? 'stop' : 'mic'));
    input.readOnly = voice.busy; if (!note.dataset.kind) note.textContent = voice.status;
  }
  function fail(text) { if (text) { note.dataset.kind = 'error'; note.textContent = text; } else { delete note.dataset.kind; note.textContent = voice.status; } }
  const disc = h('i', { class: 'n-sun-disc' }, icon('up'));
  const sunBtn = h('button', { type: 'submit', class: 'n-sun' }, disc);
  const form = h('form', { class: 'n-prompt', data: { has: '0' }, onsubmit: (e) => { e.preventDefault(); submit(); } },
    h('i', { class: 'n-dawn', 'aria-hidden': 'true' }), h('label', { for: 'niva-input', class: 'u-sr' }), input, micBtn, sunBtn, h('i', { class: 'n-glint', 'aria-hidden': 'true' }));
  const strip = h('div', { class: 'n-strip' });
  const sugs = h('div', { class: 'n-sugs' });
  const quick = h('div', { class: 'n-quick' });
  const demoText = h('span');
  const under = h('div', { class: 'n-under' }, sugs,
    h('div', { class: 'n-foot' }, quick, h('p', { class: 'n-demo' }, demoText, h('span', { class: 'n-links' }, h('a', { href: '/brochure.pdf', target: '_blank', rel: 'noopener', text: 'Brochure' }), h('a', { href: '#desk', data: { go: 'desk' }, text: 'Front desk' }), h('a', { href: '#brand', data: { go: 'brand' }, text: 'Brand' })))));
  const dock = h('div', { class: 'n-dock' }, strip, note, form, under);

  const fontOf = (el) => { try { return parseFloat(getComputedStyle(el).fontSize) || 0; } catch (e) { return 0; } };
  // where a piece of text starts on the screen, so the same words can leave from there
  function origin(el, pad) {
    try {
      const b = el.getBoundingClientRect(); if (!b.width) return null;
      let l = 0, tp = 0; if (pad) { const cs = getComputedStyle(el); l = parseFloat(cs.paddingLeft) || 0; tp = parseFloat(cs.paddingTop) || 0; }
      return { left: b.left + l, top: b.top + tp, fs: fontOf(el) };
    } catch (e) { return null; }
  }
  function has() { form.dataset.has = input.value.trim() ? '1' : '0'; }
  function submit() {
    const v = input.value.trim(); if (busy || voice.busy) return;
    if (!v) { try { input.focus({ preventScroll: true }); } catch (e) { /* no focus */ } return; }
    const from = origin(input, true);
    const spoken = dictated; dictated = false;
    input.value = ''; has(); grow(); opts.onDraft && opts.onDraft(''); send(v, from, { spoken });
  }
  // the line keeps its place: the words grow upward from it
  function grow() {
    input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 132) + 'px';
    const fh = form.offsetHeight; if (fh) app.style.setProperty('--fh', fh + 'px'); else app.style.removeProperty('--fh');
  }
  input.addEventListener('input', () => { if (!input.value) dictated = false; has(); grow(); opts.onDraft && opts.onDraft(input.value); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } });
  if (saved.draft) { input.value = saved.draft; has(); }
  addEventListener('resize', () => { if (!root.hidden) grow(); });

  // the side: the project in focus, and the visit pass as it fills in
  const side = h('aside', { class: 'n-side', 'aria-label': 'Sunrise Homes' });
  const main = h('section', { class: 'n-main', 'aria-label': 'Niva' }, top, empty, scroller, dock);
  const app = h('div', { class: 'n-app', data: { stage: log.length ? 'talk' : 'empty', busy: '0' } }, main, side);
  root.replaceChildren(app);

  // an on-screen keyboard takes the lower part of the window: the screen is drawn in what is left
  const vv = window.visualViewport;
  if (vv && vv.addEventListener) vv.addEventListener('resize', () => {
    if (root.hidden) return;
    const cut = innerHeight - vv.height; app.style.height = cut > 120 ? Math.round(vv.height) + 'px' : '';
    if (cut > 120) { try { scrollTo(0, 0); } catch (e) { /* stays where it is */ } }
    toEnd();
  });

  // ---------- the side ----------
  let sideKey = '';
  function drawSide() {
    const v = eng.draft, booked = !v && eng.booked && eng.booked.project ? eng.booked : null, id = (v && v.project) || (booked && booked.project) || eng.project || null;
    const key = JSON.stringify([id, v, booked && booked.id, lang, busy]); if (key === sideKey) return; sideKey = key;
    const kids = [];
    if (id) {
      const p = PROJECTS[id];
      kids.push(h('section', { class: 'ns-card ns-focus' }, art(id), h('h2', { class: 'k-title' }, p.name[lang], h('span', { text: p.area[lang] })), factList(projectFacts(id, lang).slice(0, 4)),
        !v && !booked && h('button', { type: 'button', class: 'u-btn u-btn-line', onclick: () => send(u('visitThis', { name: p.name[lang] })) }, icon('calendar'), u('visitThis', { name: p.name[lang] }))));
    } else {
      kids.push(h('section', { class: 'ns-card ns-all' }, h('p', { class: 'k-label', text: OURS[lang] }),
        ORDER.map((pidx) => h('button', { type: 'button', class: 'ns-row', onclick: () => send(u('askAbout', { name: PROJECTS[pidx].name[lang] })) },
          art(pidx), h('span', { class: 'ns-row-t' }, h('b', { text: PROJECTS[pidx].name[lang] }), h('small', { text: PROJECTS[pidx].area[lang] })), h('span', { class: 'ns-row-p', text: priceOf(pidx, lang) })))));
      if (!booked && !v) kids.push(h('section', { class: 'ns-card ns-week' }, h('p', { class: 'k-label' }, icon('calendar'), u('qVisit')),
        h('div', { class: 'ns-days' }, visitDays(new Date()).slice(0, 7).map((d) => { const sd = fmt.dayShort(lang, d.key);
          return h('button', { type: 'button', class: 'ns-day', disabled: d.closed, title: d.closed ? u('closed') : fmt.day(lang, d.key), onclick: () => send(u('qVisit')) }, h('span', { text: sd.wd }), h('b', { class: 'u-num', text: String(sd.d) })); })),
        h('p', { class: 'ns-slots u-num', text: HOURS[lang] })));
    }
    if (booked) { const el = ticket(booked, lang); if (el) kids.push(el); }
    else if (v) {
      const steps = stepsOf(v), done = steps.filter((st) => st[1]).length;
      kids.push(h('section', { class: 'ns-card ns-draft' },
        h('div', { class: 'ns-draft-top' }, mark('sunrise'), h('b', { text: u('qVisit') }), h('span', { class: 'u-num', text: `${done}/3` })),
        h('div', { class: 'ns-bar' }, h('i', { style: `width:${(done / 3) * 100}%` })),
        steps.map(([k, val]) => h('div', { class: 'ns-step', data: { on: val ? '1' : '0' } }, h('i', null, val ? icon('check') : null), h('span', { class: 'k-label', text: u(k) }), h('b', { text: val || '·  ·  ·' })))));
    }
    drawStrip(v, booked);
    side.replaceChildren(...kids);
    if (!reduced()) kids.forEach((k, i) => k.animate && k.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: i * 70, easing: EASE, fill: 'backwards' }));
  }
  const stepsOf = (v) => [['project', v.project ? `${PROJECTS[v.project].name[lang]}, ${PROJECTS[v.project].area[lang]}` : ''], ['when', v.day && v.time ? `${fmt.day(lang, v.day)} · ${fmt.time(v.time)}` : ''], ['visitor', v.name ? `${v.name}, ${v.phone}` : '']];

  function drawStrip(v, booked) {
    if (booked) { const sd = fmt.dayShort(lang, booked.day);
      strip.replaceChildren(h('span', { class: 'k-ok' }, icon('check'), u('visitBooked')), h('span', { class: 'n-strip-t', text: `${PROJECTS[booked.project].name[lang]} · ${sd.d} ${sd.mon} · ${fmt.time(booked.time)}` }), h('b', { class: 'u-num', text: booked.id }));
    } else if (v) { const done = stepsOf(v).filter((st) => st[1]).length;
      strip.replaceChildren(icon('calendar'), h('span', { class: 'n-strip-t', text: u('qVisit') }), h('span', { class: 'ns-bar' }, h('i', { style: `width:${(done / 3) * 100}%` })), h('b', { class: 'u-num', text: `${done}/3` }));
    } else strip.replaceChildren();
  }
  // what a reply changes beside the conversation
  function absorb(turn, stopped) {
    const one = turn.properties && turn.properties.length === 1 ? pid(turn.properties[0].project) : null;
    if (turn.visit && turn.calendar) { eng.booked = bookingOf(turn); eng.draft = null; }
    else if (turn.visit) eng.draft = { project: pid(turn.visit.project), day: turn.visit.date, time: turn.visit.time, name: turn.visit.name, phone: turn.visit.phone };
    else if (turn.time_picker) eng.draft = { project: pid(turn.time_picker.project), day: turn.time_picker.date, time: null };
    else if (turn.date_picker) eng.draft = Object.assign({}, eng.draft, { day: null, time: turn.date_picker.time || null });
    else if (isProjectChoice(turn)) eng.draft = eng.draft || {};
    else if (stopped || turn.properties || turn.suggestions || turn.action === 'handover_to_human') eng.draft = null;
    if (eng.draft) { eng.booked = null; if (eng.draft.project) eng.project = eng.draft.project; }
    else if (eng.booked && eng.booked.project) eng.project = eng.booked.project;
    if (one) eng.project = one;
  }

  // ---------- turns ----------
  const ctx = (isLive, mlang) => ({ lang: mlang || lang, live: isLive, ask: (text, shown) => send(text, null, { shown }), send: (message, shown, edit) => send(message, null, { shown, edit }) });
  function words(p, text, fresh) {
    if (!fresh || reduced()) { p.textContent = text; return 0; }
    const parts = text.split(/(\s+)/), step = Math.min(34, 900 / Math.max(1, parts.length / 2));
    let i = 0;
    p.append(h('span', { class: 'u-sr', text }));
    const box = h('span', { 'aria-hidden': 'true' }); p.append(box);
    for (const w of parts) { if (/^\s+$/.test(w)) { box.append(w.includes('\n') ? w.replace(/[^\n]/g, '') : ' '); continue; } box.append(h('span', { class: 'n-w', style: `animation-delay:${Math.round(i * step)}ms`, text: w })); i++; }
    return i * step + 300;
  }
  const who = (text, cls) => h('div', { class: 'n-who' }, h('i', { class: 'n-dot', 'aria-hidden': 'true' }), h('span', { class: cls || '', text }));
  function row(m, isLive, fresh) {
    if (m.who === 'you') return h('div', { class: 'n-m n-you' + (fresh ? ' n-fresh' : '') }, h('p', { text: m.text }));
    const x = ctx(isLive, m.lang), out = m.turn ? layout(m.turn, x) : { text: m.text, cards: [], chips: m.chips || [], sources: null };
    const p = h('p', { class: 'n-text', lang: HTML_LANG[m.lang] || 'en' }), wait = words(p, out.text, fresh);
    const body = h('div', { class: 'n-body' }, p);
    const later = [];
    for (const c of out.cards) { body.append(c); later.push(c); if (c.classList.contains('k-pass')) { c.classList.add('k-tilt'); tilt(c, 5); } }
    if (out.sources) { body.append(out.sources); later.push(out.sources); }
    if (isLive && out.chips.length) { const c = h('div', { class: 'n-chips' }, out.chips.map((ch) => h('button', { type: 'button', class: 'u-chip', onclick: (e) => send(ch.say, origin(e.currentTarget, true)) }, ch.label))); body.append(c); later.push(c); }
    if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function') body.append(h('button', { type: 'button', class: 'n-say', 'aria-label': t(UI, 'listen', m.lang || lang), title: t(UI, 'listen', m.lang || lang), onclick: (e) => say(m, e.currentTarget) }, icon('sound')));
    if (fresh && !reduced()) later.forEach((el, i) => el.animate && el.animate([{ opacity: 0, transform: 'translateY(12px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 520, delay: Math.min(wait, 700) + i * 110, easing: EASE, fill: 'backwards' }));
    return h('div', { class: 'n-m n-niva' + (fresh ? ' n-fresh' : '') }, who('Niva'), body);
  }
  function freeze() {
    $$('.n-chips', thread).forEach((c) => c.remove());
    $$('fieldset', thread).forEach((f) => { if (!f.closest('.k-keep')) f.disabled = true; });
    $$('.k .u-link, .k .k-row, .k-foot', thread).forEach((b) => { if (b.matches('.k-foot')) b.remove(); else if (b.closest('fieldset')) b.disabled = true; });
  }
  // the newest turn is kept in view from its start: the page goes to its end, but never past the heading of that turn
  function toEnd() {
    const max = scroller.scrollHeight - scroller.clientHeight, yous = $$('.n-you', thread), last = yous[yous.length - 1];
    let y = max;
    if (last) { let pad = 0; try { pad = parseFloat(getComputedStyle(scroller).paddingTop) || 0; } catch (e) { pad = 0; } y = Math.min(max, last.offsetTop - pad); }
    scroller.scrollTop = Math.max(0, y);
  }
  const moves = () => !still && !reduced() && typeof thread.animate === 'function';
  // one more row at the end. The page does not jump to it: everything above glides up by the height it took,
  // and words that were sent from somewhere on the screen travel from there to their place as the heading
  function add(el, from) {
    const s0 = scroller.scrollTop; thread.append(el); toEnd();
    if (!moves()) return;
    const d = scroller.scrollTop - s0, p = from && el.classList.contains('n-you') ? $('p', el) : null;
    let b = null; if (p) { try { b = p.getBoundingClientRect(); } catch (e) { b = null; } }
    const opt = { duration: MOVE, easing: EASE };
    if (d > 1) { try { thread.animate([{ transform: `translateY(${d}px)` }, { transform: 'translateY(0px)' }], { ...opt, composite: 'add' }); } catch (e) { thread.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], opt); } }
    if (p && b && b.width) {
      const k = clamp((from.fs || 0) / (fontOf(p) || 1), 0.5, 1.15) || 1;
      el.classList.remove('n-fresh');
      p.animate([{ transform: `translate(${Math.round(from.left - b.left)}px, ${Math.round(from.top - b.top - Math.max(0, d))}px) scale(${k.toFixed(3)})`, opacity: 0.7 }, { transform: 'none', opacity: 1 }], opt);
    }
  }
  // the line moves between the middle of the opening screen and the foot of a conversation
  function stage(next) {
    if (app.dataset.stage === next) return;
    let a = null, ghost = null;
    try {
      a = form.getBoundingClientRect();
      if (next === 'talk' && moves()) {
        const s = sugs.getBoundingClientRect(), m = main.getBoundingClientRect();
        if (s.width) { ghost = sugs.cloneNode(true); ghost.className = 'n-sugs n-sugs-ghost'; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true; ghost.style.cssText = `left:${Math.round(s.left - m.left)}px;top:${Math.round(s.top - m.top)}px;width:${Math.round(s.width)}px`; }
      }
    } catch (e) { a = null; ghost = null; }
    app.dataset.stage = next; grow();
    if (ghost) {
      const done = () => ghost.remove(); main.append(ghost);
      try { ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px)' }], { duration: 280, easing: 'ease-out', fill: 'forwards' }).onfinish = done; } catch (e) { done(); }
      setTimeout(done, 500);
    }
    if (a && a.width && moves()) {
      const b = form.getBoundingClientRect();
      if (b.width) {
        dock.animate([{ transform: `translateY(${Math.round(a.bottom - b.bottom)}px)` }, { transform: 'none' }], { duration: MOVE, easing: EASE });
        under.animate([{ opacity: 0 }, { opacity: 0, offset: 0.3 }, { opacity: 1 }], { duration: MOVE, easing: 'ease-out' });
      }
    }
    hint();
  }
  // example questions write themselves on the empty line
  function hint() {
    if (stopHint) { stopHint(); stopHint = null; }
    input.placeholder = u('placeholder');
    if (live && app.dataset.stage === 'empty' && !reduced()) stopHint = typed(input, starters().map((s) => s.say)) || null;
  }
  function push(m, quiet, from) { freeze(); stage('talk'); log.push(m); if (log.length > 80) log = log.slice(-80); add(row(m, true, !quiet), from); save(); }
  function thinking(on) {
    app.dataset.busy = on ? '1' : '0'; status.textContent = on ? u('typing') : '';
    const el = $('.n-think', thread);
    if (on && !el) { const r = h('div', { class: 'n-m n-niva n-think', role: 'status' }, who(u('typing'), 'u-shine')); add(r); } else if (!on && el) el.remove();
  }
  // one message to the server and its one reply. o: { shown, edit, spoken }
  async function send(text, from, o) {
    o = o || {}; text = String(text || '').trim();
    if (busy || voice.busy || !text) return;
    const before = log[log.length - 1], prev = before && before.turn, mine = sid;
    const stopping = !!(prev && prev.visit && !prev.calendar && prev.choices && text === prev.choices[1]);
    fail(''); voice.silence(); voice.clear();
    push({ who: 'you', text: o.shown || text }, false, from);
    busy++; thinking(true);
    const started = Date.now();
    let turn = null, error = '';
    try {
      const r = await fetch('/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: sid, message: text.slice(0, 900), language: TO_API[lang], spoken: !!o.spoken, edit: o.edit || undefined }) });
      if (r.ok) turn = await r.json(); else error = r.status === 409 && o.edit ? MOVED[lang] : LOST[lang];
    } catch (e) { error = LOST[lang]; }
    const rest = (reduced() ? 120 : 520) - (Date.now() - started);
    if (rest > 0) await new Promise((done) => setTimeout(done, rest));
    if (mine !== sid) return;                 // a new chat was started while this one was on its way
    busy--; thinking(false);
    if (!turn) {
      // the question goes back on the line, and the conversation is as it was
      log.pop(); const mineRow = $$('.n-you', thread).pop(); if (mineRow) mineRow.remove();
      if (!log.length) stage('empty'); else { const lastRow = thread.lastElementChild; if (lastRow && before) lastRow.replaceWith(row(before, true, false)); }
      if (!o.shown && !o.edit) { input.value = text; dictated = !!o.spoken; has(); grow(); }
      fail(error); save(); return;
    }
    lang = FROM_API[turn.language] || lang; labels();
    if (prev && prev.time_picker && eng.draft) { const m = /^(\d{1,2}):(\d{2}) ([AP])M$/.exec(text); if (m) eng.draft.time = `${String((+m[1] % 12) + (m[3] === 'P' ? 12 : 0)).padStart(2, '0')}:${m[2]}`; }
    const keptTime = eng.draft && eng.draft.time, keptDay = eng.draft && eng.draft.day;
    absorb(turn, stopping);
    // she asks for the day before she says which project: it is the one that was just named
    if (eng.draft && !eng.draft.project) { const named = ORDER.filter((id) => text.toLowerCase().includes(id) || text.includes(PROJECTS[id].name[lang])); if (named.length === 1) { eng.draft.project = named[0]; eng.project = named[0]; } }
    if (eng.draft && !turn.visit && !turn.time_picker && !turn.date_picker) { eng.draft.time = eng.draft.time || keptTime || null; eng.draft.day = eng.draft.day || keptDay || null; }
    push({ who: 'niva', text: turn.reply, lang, turn });
    drawSide(); save();
    if (o.spoken) { try { voice.speak(turn.reply, lang); } catch (e) { /* the answer is on the screen */ } }
    // a day chosen on the landing page is given as soon as she asks for one
    const day = pendingDay; pendingDay = null;
    if (day && turn.date_picker && day >= turn.date_picker.earliest) send(day, null, { shown: fmt.day(lang, day) });
  }
  function say(m, btn) {
    try {
      const on = speaking === btn; voice.silence(); $$('.n-say.on', thread).forEach((b) => b.classList.remove('on')); speaking = null;
      if (on) return;
      speaking = btn; btn.classList.add('on');
      voice.speak(m.turn ? m.turn.reply : m.text, m.lang || lang, () => { btn.classList.remove('on'); if (speaking === btn) speaking = null; });
    } catch (e) { btn.hidden = true; }
  }

  // ---------- language, reset, state ----------
  function labels() {
    input.placeholder = u('placeholder'); $('label', form).textContent = u('placeholder'); sunBtn.setAttribute('aria-label', u('send')); demoText.textContent = u('demo');
    tagline.textContent = u('tagline'); hello.textContent = HI[lang]; hello.lang = HTML_LANG[lang];
    backLabel.textContent = u('back'); backBtn.setAttribute('aria-label', u('back'));
    newLabel.textContent = u('newChat'); newBtn.setAttribute('aria-label', u('newChat'));
    $$('button', langs).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    const starts = starters(); showVoice();
    sugs.replaceChildren(...starts.map((s, i) => h('button', { type: 'button', class: 'n-sug', style: `--i:${i}`, onclick: (e) => send(s.say, origin($('.n-sug-t', e.currentTarget))) },
      h('span', { class: 'n-sug-n u-num', 'aria-hidden': 'true', text: '0' + (i + 1) }), h('span', { class: 'n-sug-t', text: s.label }), icon('arrow', 'n-sug-go'))));
    quick.replaceChildren(
      h('button', { type: 'button', class: 'n-q', onclick: () => send(u('qVisit')) }, icon('calendar'), h('span', { text: u('qVisit') })),
      h('button', { type: 'button', class: 'n-q', onclick: () => send(u('qPerson')) }, icon('person'), h('span', { text: u('qPerson') })));
    root.lang = HTML_LANG[lang];
    hint();
  }
  function setLang(next, tell) {
    if (busy || voice.busy || next === lang) return; lang = next; labels(); sideKey = ''; drawSide();
    if (!reduced() && hello.animate) hello.animate([{ opacity: 0, filter: 'blur(10px)', transform: 'translateY(8px)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 520, easing: EASE });
    if (tell && log.length) push({ who: 'niva', text: t(SAY, 'helloAgain', lang), lang, chips: starters() });
    save();
  }
  function reset() {
    busy = 0; thinking(false); voice.stop(); fail(''); dictated = false; pendingDay = null;
    sid = newId(); eng = { project: null, draft: null, booked: null }; log = []; thread.replaceChildren(); sideKey = ''; labels(); drawSide(); stage('empty'); save();
    try { input.focus({ preventScroll: true }); } catch (e) { /* no focus */ }
  }
  function save() { opts.onChange && opts.onChange({ sid, lang, log, engine: eng }); }

  labels();
  log.forEach((m, i) => thread.append(row(m, i === log.length - 1, false)));
  drawSide();

  return {
    // called each time the view opens. What it opens with is in place at once, so the doorway opens onto a finished screen
    open(arg) {
      live = true; still = true; sideKey = ''; drawSide(); hint();
      try {
        if (arg && arg.lang && arg.lang !== lang) setLang(arg.lang, false);
        if (arg && arg.slot && arg.ask) { pendingDay = arg.slot.day; send(`${arg.ask} at ${fmt.time(arg.slot.time)}`); }
        else if (arg && arg.ask) send(arg.ask);
        grow(); toEnd();
      } finally { still = false; }
      requestAnimationFrame(() => { grow(); toEnd(); });
      try { if (matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true }); } catch (e) { /* no focus */ }
    },
    close() { live = false; hint(); voice.stop(); },
    state: () => ({ sid, lang, log, engine: eng, draft: input.value }),
    // where her sun stands on the line, for the doorway that hands its own sun over to it
    sun() {
      try {
        const b = sunBtn.getBoundingClientRect(), r = disc.offsetWidth / 2; if (!b.width || !r) return null;
        // at: how far its centre stands from the line, in its own widths. Half set by default, risen with words on the line, under while she thinks
        return { x: b.left + b.width / 2, y: b.bottom, r, at: app.dataset.busy === '1' ? 0.62 : form.dataset.has === '1' ? -0.64 : 0 };
      } catch (e) { return null; }
    },
  };
}
