// What Niva does, told as six finished answers. They are written on one dark slab that stands in the water
// beside the sun: the question that was asked, what Niva said, and the real card it gave. The slab rises
// once, and each answer surfaces on it in turn. Nothing here plays on a timer. The landing film moves it
// with the scroll, and what is written on it can be used at once: the languages switch, the budget slides,
// the day and the hour can be picked.
import { h, mark } from './dom.js';
import { UI, LANGS, t } from './data.js';
import { createNiva } from './niva.js';
import { renderCard } from './cards.js';

const GUEST = { name: 'Asha Rao', phone: '90000 12345' };   // made-up details for the demo

export function mountSheets(box, opts) {
  opts = opts || {};
  if (!box && !opts.loose) return [];
  const store = opts.store || { visits: () => [] }, open = opts.open || (() => {});
  // a Niva of its own for every answer, so nothing here books a real visit
  const niva = (lang) => {
    const e = createNiva({ lang, store: { visits: () => (store.visits ? store.visits() : []), addVisit: (v) => Object.assign({ id: 'SR-2041', status: 'booked' }, v), addHandover: (x) => Object.assign({ id: 'H-21', status: 'waiting' }, x) } });
    e.state.said = 2; return e;
  };
  const last = (list) => list[list.length - 1];
  const tagOf = (lang) => (LANGS.find((l) => l.id === lang) || LANGS[0]);

  // one answer: the question, Niva's line, the card, and sometimes a note from the front desk
  function sheet(i, build) {
    const head = h('header', { class: 'rl-sh-head' }), body = h('div', { class: 'rl-sh-body' }), foot = h('footer', { class: 'rl-sh-foot' });
    const el = h('article', { class: 'rl-sheet', data: { i: String(i) }, 'aria-label': 'Answer ' + (i + 1) + ' of 6' }, head, body, foot);
    const me = { el, i, w: 540, h: 420, lang: 'en', ask: '', changed: null };
    const said = (text, lang) => h('div', { class: 'rl-sh-say', lang: tagOf(lang).tag }, mark('niva'), h('p', { text }));
    me.fill = (o) => {
      me.lang = o.lang; me.ask = o.again || o.ask;
      head.replaceChildren(
        h('div', { class: 'rl-sh-top' }, h('span', { class: 'rl-sh-you', text: o.you || 'You asked' }), o.top || h('span', { class: 'rl-sh-tag', lang: tagOf(o.lang).tag, text: tagOf(o.lang).label })),
        h('h4', { class: 'rl-sh-q', lang: tagOf(o.lang).tag, text: o.ask }));
      const x = { lang: o.lang, live: true, go: null, taken: o.engine ? o.engine.taken : () => false,
        ask: (text) => open({ ask: text, lang: o.lang }, el), act: () => open({ ask: o.again || o.ask, lang: o.lang }, el) };
      const card = o.card ? renderCard(o.card, x) : null;
      body.replaceChildren(said(o.say, o.lang), h('div', { class: 'rl-sh-card', lang: tagOf(o.lang).tag }, card));
      foot.replaceChildren(...(o.desk ? [h('span', { class: 'rl-sh-desk', text: 'Front desk' }), h('b', { text: o.desk[0] }), h('span', { text: o.desk[1] })] : []));
      foot.hidden = !o.desk;
    };
    build(me);
    return me;
  }

  const list = [
    // 1. ask it anything
    sheet(0, (me) => { const e = niva('en'), m = last(e.hear('Tell me about Lakeview')); me.fill({ lang: 'en', ask: 'Tell me about Lakeview', say: m.text, card: m.card, engine: e }); }),
    // 2. in your language: the same question, asked and answered four ways
    sheet(1, (me) => {
      const seg = h('div', { class: 'rl-sh-langs', role: 'group', 'aria-label': 'Language' });
      const set = (lang, moved) => {
        const e = niva(lang), q = t(UI, 'qPrices', lang), m = last(e.hear(q));
        me.fill({ lang, ask: q, say: m.text, card: m.card, engine: e, top: seg });
        [...seg.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
        if (moved) { me.el.classList.remove('is-new'); void me.el.offsetWidth; me.el.classList.add('is-new'); if (me.changed) me.changed(me); }
      };
      seg.append(...LANGS.map((l) => h('button', { type: 'button', lang: l.tag, 'aria-pressed': 'false', data: { lang: l.id }, text: l.label, onclick: () => set(l.id, true) })));
      set('hi', false);
    }),
    // 3. it does the sums: the slider is live
    sheet(2, (me) => { const e = niva('en'), q = t(UI, 'qBudget', 'en'), m = last(e.hear(q)); me.fill({ lang: 'en', ask: q, say: m.text, card: m.card, engine: e }); }),
    // 4. it books the visit: a day and an hour, as Niva offers them
    sheet(3, (me) => { const e = niva('en'), m = last(e.hear('Book a visit to Orchard')); me.fill({ lang: 'en', ask: 'Book a visit to Orchard', say: m.text, card: m.card, engine: e }); }),
    // 5. you leave with a pass
    sheet(4, (me) => {
      const e = niva('en'), c = last(e.hear('Book a visit to Orchard')).card;
      e.act('pickSlot', { day: c.day, time: c.time }); e.act('who', { name: GUEST.name, phone: GUEST.phone });
      const m = last(e.act('confirm'));
      me.fill({ lang: 'en', ask: t(UI, 'confirm', 'en'), again: 'Book a visit to Orchard', you: 'You confirmed', say: m.text, card: m.card, engine: e, desk: ['New visit booked', GUEST.name + ', Orchard'] });
    }),
    // 6. it knows when to step aside
    sheet(5, (me) => {
      const e = niva('en'), w = last(e.hear('I want to talk to a person')).card;
      const m = last(e.act('who', { name: GUEST.name, phone: GUEST.phone, purpose: w.purpose, note: w.note }));
      me.fill({ lang: 'en', ask: 'I want to talk to a person', say: m.text, card: m.card, engine: e, desk: ['Call back asked', GUEST.name] });
    }),
  ];
  // on a phone the same six answers are dealt out as cards of their own, with no slab around them
  if (opts.loose) return list;
  // the slab: its edge toward the sun catches the light, water runs off its face as it rises
  const slab = h('div', { class: 'rl-slab' },
    h('i', { class: 'rl-slab-glow', 'aria-hidden': 'true' }), ...list.map((s) => s.el),
    h('i', { class: 'rl-slab-wet', 'aria-hidden': 'true' }), h('i', { class: 'rl-slab-run', 'aria-hidden': 'true' }), h('i', { class: 'rl-slab-foot', 'aria-hidden': 'true' }), h('i', { class: 'rl-slab-rim', 'aria-hidden': 'true' }));
  box.append(slab);
  list.slab = slab;
  return list;
}
