// Niva's reasoning: reads a message, works out what was asked and answers from the facts in data.js.
// No network and no model. Every answer is written out here, so the demo says only what Sunrise Homes has told it.
import { PROJECTS, ORDER, SLOTS, SAY, UI, fmt, t } from './data.js';

const WORDS = {
  lakeview: /lake\s?view|lakeview|kondapur|लेकव्यू|लेक व्यू|कोंडापुर|లేక్‌వ్యూ|లేక్ వ్యూ|లేక్‌|కొండాపూర్/i,
  orchard: /orchard|tellapur|ऑर्चर्ड|आर्चर्ड|तेल्लापुर|ఆర్చర్డ్|తెల్లాపూర్/i,
  skyline: /sky\s?line|skyline|gachibowli|स्काईलाइन|स्काइलाइन|गच्चीबौली|స్కైలైన్|గచ్చిబౌలి/i,
};
const INTENTS = [
  ['visit', /\b(visit|book|booking|appointment|tour|dekhna|dekhne|dikhao)\b|site (visit|dekh)|विज़िट|विजिट|बुक|देखना|देखने|సందర్శన|విజిట్|బుక్|చూడాలి/i],
  ['compare', /\b(compare|comparison|versus|vs|difference|differ|better|side by side|farak|fark)\b|तुलना|फ़र्क|फर्क|अंतर|పోల్చ|పోలిక|తేడా/i],
  ['budget', /\b(budget|afford|emi|loan)\b|बजट|लोन|किस्त|బడ్జెట్|లోన్|\d\s*(lakh|lac|lakhs|l\b|cr|crore)|लाख|करोड़|లక్ష|కోట్ల/i],
  ['human', /\b(human|person|agent|someone|somebody|call me|call back|callback|talk to|speak to|representative|sales team|insaan|aadmi)\b|एजेंट|व्यक्ति|इंसान|बात करनी|कॉल|మనిషి|ఏజెంట్|కాల్|మాట్లాడాలి/i],
  ['brochure', /\b(brochure|pdf|catalogue|catalog)\b|ब्रोशर|బ్రోచర్/i],
  ['parking', /\bparking\b|\bcar\b|पार्किंग|గాడి|పార్కింగ్/i],
  ['possession', /\b(possession|handover|hand over|ready|move in|kab)\b|पज़ेशन|पजेशन|कब|పొసెషన్|ఎప్పుడు|సిద్ధ/i],
  ['amenities', /\b(amenit\w*|facilit\w*|pool|gym|garden|play area|jogging|track|club)\b|सुविधा|पूल|जिम|బగీచ|సౌకర్య|పూల్|జిమ్/i],
  ['size', /\b(size|sq ?ft|square|area of|carpet|how big|bhk|kitna bada)\b|साइज़|वर्ग फुट|बड़ा|విస్తీర్ణం|చ\.అ|ఎంత పెద్ద/i],
  ['price', /\b(price|prices|cost|costs|rate|rates|how much|kitna|kitne|kitni|daam|kimat|keemat)\b|₹|कीमत|दाम|कितना|कितने|कितनी|ధర|ఎంత|రేటు/i],
  ['where', /\b(where|location|located|address|kahan|kaha)\b|कहाँ|कहां|जगह|ఎక్కడ|లొకేషన్/i],
  ['hours', /\b(sunday|open|closed|timing|timings|hours)\b|रविवार|खुला|बंद|ఆదివారం|సెలవు/i],
  ['language', /\b(language|languages|hindi|telugu|english|hinglish)\b|भाषा|हिन्दी|हिंदी|तेलुगु|భాష|తెలుగు|హిందీ/i],
  ['thanks', /\b(thanks|thank you|thankyou|shukriya|dhanyavad|great|perfect)\b|धन्यवाद|शुक्रिया|ధన్యవాదాలు|థాంక్స్/i],
  ['hello', /^(hi|hello|hey|hii|namaste|namaskar|good (morning|evening|afternoon))\b|नमस्ते|नमस्कार|నమస్తే|నమస్కారం|హలో/i],
];
const HINGLISH = /\b(kya|hai|hain|kitna|kitne|kitni|kab|kahan|mein|chahiye|batao|bataiye|karo|karna|karni|milega|milegi|mujhe|hoon|nahi|aur|ka|ki|ke|kaun|dekhna|ghar)\b/i;

export function detectLang(text, current) {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  const words = text.toLowerCase().match(/[a-z]+/g) || [];
  const hits = words.filter((w) => HINGLISH.test(w)).length;
  if (hits >= 2 || (hits === 1 && words.length <= 3 && current === 'hing')) return 'hing';
  if (words.length >= 2 && hits === 0 && (current === 'hing' || current === 'hi' || current === 'te')) return /^[\x00-\x7F₹’]*$/.test(text) ? 'en' : current;
  return current;
}

export function findProjects(text) { return ORDER.filter((id) => WORDS[id].test(text)); }
export function findIntent(text) { for (const [name, re] of INTENTS) if (re.test(text)) return name; return null; }
// a budget in lakh, read from "65 lakh", "₹70L", "1.2 crore", "65,00,000"
export function findAmount(text) {
  const s = text.replace(/,/g, '');
  let m = s.match(/(\d+(?:\.\d+)?)\s*(crore|cr\b|करोड़|కోట్ల|కోటి)/i); if (m) return Math.round(parseFloat(m[1]) * 100);
  m = s.match(/(\d+(?:\.\d+)?)\s*(lakh|lakhs|lac|lacs|l\b|लाख|లక్ష)/i); if (m) return Math.round(parseFloat(m[1]));
  m = s.match(/(\d{6,9})/); if (m) return Math.round(parseInt(m[1], 10) / 100000);
  m = s.match(/₹\s*(\d{2,3})\b/); if (m) return parseInt(m[1], 10);
  return null;
}

export function dayKey(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
// the next eight calendar days after today. Sundays are closed.
export function visitDays(today) {
  const out = [];
  for (let i = 1; i <= 8; i++) { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i); out.push({ key: dayKey(d), closed: d.getDay() === 0, sat: d.getDay() === 6 }); }
  return out;
}
export function possessionText(lang, p) { return fmt.month(lang, p.possession.m, p.possession.y); }
export function budgetFit(amount) {
  return ORDER.map((id) => { const p = PROJECTS[id]; const min = p.min || p.from, max = p.max || null; const state = amount >= (max || min) && max ? 'fits' : amount >= min ? (max ? 'some' : 'fits') : 'above'; return { id, state, gap: Math.max(0, min - amount) }; });
}
// monthly payment for a loan, from the numbers the visitor chooses
export function emi(lakh, ratePct, years) { const P = lakh * 100000, r = ratePct / 1200, n = years * 12; if (!P || !n) return 0; if (!r) return P / n; const k = Math.pow(1 + r, n); return (P * r * k) / (k - 1); }

export function createNiva(opts) {
  const state = { lang: opts.lang || 'en', project: null, visit: null, said: 0, prefer: null };
  const store = opts.store;                 // { visits(), addVisit(v), addHandover(h) }
  const now = opts.now || (() => new Date());
  const L = () => state.lang;
  const say = (key, vars) => t(SAY, key, L(), vars);
  const ui = (key, vars) => t(UI, key, L(), vars);
  const pname = (id) => PROJECTS[id].name[L()];
  const chip = (key, vars) => { const label = ui(key, vars); return { label, say: label }; };
  const msg = (text, extra) => Object.assign({ who: 'niva', text, lang: L() }, extra || {});

  const days = () => visitDays(now());
  const taken = (day, time) => store.visits().some((v) => v.day === day && v.time === time && v.status !== 'cancelled');
  const firstFree = (prefer) => {
    const ds = days().filter((d) => !d.closed); const order = prefer ? [ds.find((d) => d.key === prefer), ...ds].filter(Boolean) : [ds.find((d) => d.sat), ...ds].filter(Boolean);
    for (const d of order) for (const s of ['11:30', ...SLOTS]) if (!taken(d.key, s)) return { day: d.key, time: s };
    return null;
  };

  function projectFacts(id) {
    const p = PROJECTS[id], v = { name: pname(id), area: p.area[L()] };
    if (!p.min) return msg(say('priceSky', Object.assign(v, { from: fmt.from(L(), p.from) })), { card: { type: 'project', id }, chips: [chip('visitThis', { name: v.name }), chip('qPerson')] });
    return msg(say('price', Object.assign(v, { type: p.type, range: fmt.range(L(), p.min, p.max), size: fmt.sqft(L(), p.size), when: possessionText(L(), p) })), { card: { type: 'project', id }, chips: [chip('visitThis', { name: v.name }), chip('qAmenities'), chip('qCompare')] });
  }

  function startVisit(id) {
    state.visit = { step: id ? 'slot' : 'project', project: id || null };
    if (!id) return [msg(say('visitWhich'), { card: { type: 'pickProject' } })];
    return [askSlot()];
  }
  function askSlot() {
    const v = state.visit, want = state.prefer; state.prefer = null;
    if (want && !v.time && days().some((d) => d.key === want.day && !d.closed) && SLOTS.includes(want.time) && !taken(want.day, want.time)) { v.day = want.day; v.time = want.time; }
    const free = firstFree(v.day);
    if (free && !v.time) { v.day = free.day; v.time = free.time; }
    return msg(say('visitWhen', { name: pname(v.project), day: fmt.day(L(), v.day), time: fmt.time(v.time) }), { card: { type: 'pickSlot', project: v.project, day: v.day, time: v.time, days: days(), slots: SLOTS } });
  }
  function askWho() { const v = state.visit; v.step = 'who'; return msg(say('visitWho', { day: fmt.day(L(), v.day), time: fmt.time(v.time) }), { card: { type: 'who', name: v.name || '', phone: v.phone || '', purpose: 'visit' } }); }
  function review() { const v = state.visit; v.step = 'review'; return msg(say('visitCheck'), { card: Object.assign({ type: 'review' }, v) }); }

  function answer(text) {
    const projects = findProjects(text); let intent = findIntent(text); const amount = findAmount(text);
    if (projects.length === 1) state.project = projects[0];
    const p = projects[0] || state.project;

    // in the middle of a booking, a plain reply fills the step in hand
    if (state.visit && !intent) {
      const v = state.visit;
      if (v.step === 'project' && projects.length && text.trim().split(/\s+/).length <= 3) { v.project = projects[0]; v.step = 'slot'; return [askSlot()]; }
      if (v.step === 'slot') {
        const tm = text.match(/\b(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s*(am|pm)?\b/i);
        if (tm) { let h = parseInt(tm[1], 10); const m = tm[2] || '00'; if (/pm/i.test(tm[3] || '') && h < 12) h += 12; if (!tm[3] && h < 8) h += 12; const time = `${String(h).padStart(2, '0')}:${m}`; if (SLOTS.includes(time)) return act('pickSlot', { day: v.day, time }); }
        return [askSlot()];
      }
      if (v.step === 'who') { const digits = (text.match(/\d/g) || []).join(''); const name = text.replace(/[\d+()\-]/g, ' ').replace(/\s+/g, ' ').trim(); if (digits.length >= 8 && name) return act('who', { name, phone: digits.replace(/(\d{5})(\d+)/, '$1 $2') }); return [askWho()]; }
    }
    if (!intent && /^\s*(ok|okay|yes|yep|sure|haan|han|ji|theek hai|thik hai|ठीक है|ठीक|हाँ|हां|जी|సరే|అవును)[\s.!]*$/i.test(text)) {
      if (state.visit && state.visit.step === 'review') return act('confirm');
      if (state.visit && state.visit.step === 'slot' && state.visit.time) return act('pickSlot', { day: state.visit.day, time: state.visit.time });
      return [msg(say('helloAgain'), { chips: starters() })];
    }
    if (intent === 'budget' && amount == null && /emi|loan|लोन|లోన్/i.test(text) === false && !/budget|बजट|బడ్జెట్|afford/i.test(text)) intent = 'price';
    if (amount != null && (intent === 'budget' || intent === 'price' || !intent) && /lakh|lac|\bl\b|cr|लाख|करोड़|లక్ష|కోట|budget|बजट|బడ్జెట్|afford|fit|milega|मिलेगा|వస్తుంది|₹|\d{6}/i.test(text)) intent = 'budget';

    switch (intent) {
      case 'visit': return startVisit(projects[0] || (state.visit && state.visit.project) || (projects.length ? p : null) || (/\b(it|this|that|yahan|wahan|isko|ise)\b/i.test(text) ? state.project : null));
      case 'compare': {
        const ids = projects.length >= 2 ? projects : projects.length === 1 && state.project && state.project !== projects[0] ? [state.project, projects[0]] : null;
        if (ids && ids.length === 2 && ids.every((id) => PROJECTS[id].min)) {
          const [a, b] = PROJECTS[ids[0]].min >= PROJECTS[ids[1]].min ? ids : [ids[1], ids[0]]; const A = PROJECTS[a], B = PROJECTS[b];
          const months = (A.possession.y - B.possession.y) * 12 + (A.possession.m - B.possession.m);
          return [msg(say('compare', { a: pname(a), b: pname(b), gap: A.min - B.min, months, sq: fmt.num(A.size - B.size) }), { card: { type: 'compare', ids: [a, b] }, chips: [chip('visitThis', { name: pname(b) }), chip('visitThis', { name: pname(a) }), chip('qBudget')] })];
        }
        return [msg(say('compareAll'), { card: { type: 'compare', ids: ids && ids.length >= 2 ? ids : ORDER.slice() }, chips: [chip('qBudget'), chip('qVisit')] })];
      }
      case 'budget': {
        if (amount == null) return [msg(say('budgetAsk'), { card: { type: 'budget', amount: 65 } })];
        const b = Math.max(20, Math.min(300, amount));
        return [msg(say('budget', { b: fmt.lakh(L(), b) }), { card: { type: 'budget', amount: b }, chips: [chip('qVisit'), chip('qCompare')] })];
      }
      case 'human': return [msg(say('human'), { card: { type: 'who', name: '', phone: '', purpose: 'call', note: text } })];
      case 'brochure': return [msg(say('brochure'), { chips: [chip('qPrices'), chip('qVisit')] })];
      case 'parking': {
        if (p && p !== 'orchard') return [msg(say('unknown', { name: pname(p) }), { chips: [chip('qPerson'), chip('qParking')] })];
        state.project = 'orchard'; return [msg(say('parkingYes'), { chips: [chip('visitThis', { name: pname('orchard') }), chip('qPossession')] })];
      }
      case 'possession': {
        if (p && PROJECTS[p].possession) return [msg(say('possession', { name: pname(p), when: possessionText(L(), PROJECTS[p]) }), { chips: [chip('visitThis', { name: pname(p) }), chip('qCompare')] })];
        if (p) return [msg(say('unknown', { name: pname(p) }), { chips: [chip('qPerson')] })];
        return [msg(say('possessionAll', { o: possessionText(L(), PROJECTS.orchard), l: possessionText(L(), PROJECTS.lakeview) }), { chips: [chip('qCompare'), chip('qVisit')] })];
      }
      case 'amenities': {
        const ids = p ? [p] : ['lakeview', 'orchard']; const out = [];
        for (const id of ids) { const P = PROJECTS[id]; if (!P.amenities) { out.push(msg(say('unknown', { name: pname(id) }), { chips: [chip('qPerson')] })); continue; } out.push(msg(say('amenities', { name: pname(id), list: fmt.list(L(), P.amenities[L()].map((a, i) => (i && L() !== 'hi' && L() !== 'te' ? a.charAt(0).toLowerCase() + a.slice(1) : a))) }), id === ids[ids.length - 1] ? { chips: [chip('qVisit'), chip('qPrices')] } : null)); }
        return out;
      }
      case 'size': {
        if (p && PROJECTS[p].size) return [msg(say('size', { name: pname(p), type: PROJECTS[p].type, size: fmt.sqft(L(), PROJECTS[p].size) }), { chips: [chip('qCompare'), chip('visitThis', { name: pname(p) })] })];
        if (p) return [msg(say('unknown', { name: pname(p) }), { chips: [chip('qPerson')] })];
        return [msg(say('compareAll'), { card: { type: 'compare', ids: ORDER.slice() } })];
      }
      case 'price': {
        if (projects.length === 1 || (p && !projects.length && /\b(it|this|that|iska|uska|there|wahan)\b|इसका|उसका|దాని/i.test(text))) return [projectFacts(p)];
        return [msg(say('priceAll'), { card: { type: 'prices' }, chips: [chip('qCompare'), chip('qBudget'), chip('qVisit')] })];
      }
      case 'where': return [msg(say('where'), { chips: [chip('qPrices'), chip('qVisit')] })];
      case 'hours': return [msg(say('hours'), { chips: [chip('qVisit')] })];
      case 'language': return [msg(say('language'))];
      case 'thanks': return [msg(say('thanks'))];
      case 'hello': return [msg(say(state.said > 1 ? 'helloAgain' : 'hello'), { chips: starters() })];
      default:
        if (projects.length === 1) return [projectFacts(projects[0])];
        if (projects.length > 1) return [msg(say('compareAll'), { card: { type: 'compare', ids: projects } })];
        return [msg(say('fallback'), { chips: [chip('qPrices'), chip('qVisit'), chip('qPerson')] })];
    }
  }

  function starters() { return [chip('qPrices'), chip('qCompare'), chip('qBudget'), chip('qVisit')]; }

  // what the cards send back
  function act(name, data) {
    const v = state.visit;
    switch (name) {
      case 'pickProject': state.project = data.id; state.visit = { step: 'slot', project: data.id }; return [askSlot()];
      case 'pickSlot': {
        if (!v) return [];
        if (taken(data.day, data.time)) { const alt = firstFree(data.day); v.day = alt.day; v.time = alt.time; return [msg(say('slotTaken', { time: fmt.time(data.time), day: fmt.day(L(), data.day), alt: `${fmt.day(L(), alt.day)}, ${fmt.time(alt.time)}` }), { card: { type: 'pickSlot', project: v.project, day: v.day, time: v.time, days: days(), slots: SLOTS } })]; }
        v.day = data.day; v.time = data.time; return [v.name ? review() : askWho()];
      }
      case 'who': {
        if (data.purpose === 'call') { const h = store.addHandover({ name: data.name, phone: data.phone, why: 'Asked for a person', said: data.note || '', lang: L() }); return [msg(say('callbackDone', { phone: data.phone }), { card: { type: 'called', handover: h }, chips: [chip('qPrices'), chip('qVisit')] })]; }
        if (!v) return []; v.name = data.name; v.phone = data.phone; return [review()];
      }
      case 'change': if (!v) return []; if (data.step === 'slot') { v.step = 'slot'; return [askSlot()]; } if (data.step === 'project') { state.visit = { step: 'project', name: v.name, phone: v.phone }; return [msg(say('visitWhich'), { card: { type: 'pickProject' } })]; } return [askWho()];
      case 'confirm': {
        if (!v || !v.project || !v.day || !v.time || !v.name) return [];
        if (taken(v.day, v.time)) return act('pickSlot', { day: v.day, time: v.time });
        const booking = store.addVisit({ project: v.project, day: v.day, time: v.time, name: v.name, phone: v.phone, lang: L(), from: 'niva' });
        state.visit = null; return [msg(say('visitDone', { name: pname(booking.project) }), { card: { type: 'ticket', booking } })];
      }
      case 'cancel': state.visit = null; return [msg(say('visitCancelled'), { chips: starters() })];
      default: return [];
    }
  }

  return {
    state, act, starters,
    setLang(lang) { state.lang = lang; },
    hello() { state.said++; return [msg(say('hello'), { chips: starters() })]; },
    hear(text) { state.lang = detectLang(text, state.lang); state.said++; return answer(text); },
    taken,
  };
}
