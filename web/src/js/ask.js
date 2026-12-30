// The opening's headline is a question. It writes itself, one example after another in four languages,
// until someone clicks into it and types their own. The words are kept as separate pieces so the sky
// can mirror them in the water.
import { $, $$, reduced } from './dom.js';

const INDIC = /[\u0900-\u097F\u0C00-\u0C7F]/;
const GHOST = 'Ask Niva anything';
// how long a line reads: the Indian scripts spend several letters on one sound
const sizeOf = (s) => { const n = s.length * (INDIC.test(s) ? 0.62 : 1); return n <= 26 ? 1 : n <= 58 ? 2 : 3; };

export function mountAsk(form, opts) {
  const box = $('.rl-q', form), show = $('.rl-qd', form), field = $('textarea', form);
  const phrases = opts.phrases.map((p) => ({ text: p.text, lang: p.lang, chars: Array.from(p.text) }));
  const tell = opts.onText || (() => {});
  let p = 0, n = 0, timer = 0, stage = 'type', own = false, running = false, paused = false;

  // lays the words out; `whole` is the full line being written, so the type size is settled before the first letter
  function paint(text, kind, whole) {
    const ref = whole || text || GHOST;
    box.dataset.size = String(sizeOf(ref));
    if (INDIC.test(ref)) box.dataset.script = 'in'; else delete box.dataset.script;
    show.className = 'rl-qd' + (kind === 'ghost' ? ' is-ghost' : '');
    show.textContent = '';
    let last = null, i = 0;
    for (const part of text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { show.append(part); last = null; continue; }
      last = document.createElement('span'); last.className = 'rl-w'; last.style.setProperty('--i', i++); last.textContent = part; show.append(last);
    }
    const caret = document.createElement('i'); caret.className = 'rl-caret';
    if (!text) show.append('\u200b');
    (last || show).append(caret);
  }

  // ---------- the examples ----------
  function step() {
    clearTimeout(timer); if (!running || own || paused) return;
    const ph = phrases[p];
    if (stage === 'type') {
      n++; const text = ph.chars.slice(0, n).join(''), done = n >= ph.chars.length;
      form.dataset.sample = ph.text; form.dataset.lang = ph.lang;
      paint(text, 'demo', ph.text); tell({ text, kind: 'demo', done });
      if (done) { stage = 'hold'; timer = setTimeout(step, 2700); }
      else timer = setTimeout(step, 46 + Math.random() * 44 + (ph.chars[n - 1] === ' ' ? 70 : 0));
    } else if (stage === 'hold') {
      stage = 'gone'; show.classList.add('is-leaving'); tell({ text: '', kind: 'leave' }); timer = setTimeout(step, 640);
    } else {
      p = (p + 1) % phrases.length; n = 0; stage = 'type'; delete form.dataset.sample; delete form.dataset.lang;
      paint('', 'demo', phrases[p].text); timer = setTimeout(step, 440);
    }
  }
  function still() { const ph = phrases[0]; form.dataset.sample = ph.text; form.dataset.lang = ph.lang; paint(ph.text, 'demo', ph.text); tell({ text: ph.text, kind: 'demo', done: true }); }
  function resume() {
    own = false; box.classList.remove('is-typed', 'is-own'); box.style.minHeight = '';
    if (!running) return;
    if (reduced()) { still(); return; }
    n = 0; stage = 'type'; paint('', 'demo', phrases[p].text); tell({ text: '', kind: 'leave' });
    timer = setTimeout(step, 520);
  }

  // ---------- their own question ----------
  function take() {
    if (own) return; own = true; clearTimeout(timer);
    delete form.dataset.sample; delete form.dataset.lang; box.classList.add('is-own');
  }
  function sync(typedSpace) {
    let v = field.value; if (/[\r\n]/.test(v)) { v = v.replace(/\s*[\r\n]+\s*/g, ' '); field.value = v; }
    box.classList.toggle('is-typed', !!v);
    if (v) { paint(v, 'own'); tell({ text: v, kind: 'own', word: !!typedSpace }); }
    else { paint(GHOST, 'ghost'); tell({ text: '', kind: 'own' }); }
    // should the field ever wrap differently from the words behind it, the box follows the field
    box.style.minHeight = ''; if (field.scrollHeight > box.clientHeight + 3) box.style.minHeight = field.scrollHeight + 'px';
  }
  const idle = (blurred) => !field.value.trim() && (blurred || document.activeElement !== field);
  field.addEventListener('focus', () => { if (!own) { take(); sync(); } });
  field.addEventListener('input', (e) => { take(); sync(e && e.data === ' '); if (idle()) { field.value = ''; resume(); } });
  field.addEventListener('blur', () => { if (own && idle(true)) { field.value = ''; resume(); } });
  field.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    try { form.requestSubmit(); } catch (x) { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
  });

  paint('', 'demo', phrases[0].text);

  return {
    box, show, field,
    words: () => $$('.rl-w', show),
    quiet: () => show.classList.contains('is-ghost') || show.classList.contains('is-leaving'),
    start() { if (running) return; running = true; if (own) return; if (reduced()) still(); else { stage = 'type'; n = 0; timer = setTimeout(step, 60); } },
    // paused, a half-written example is finished at once, so the line that stands there is always a whole question
    pause(yes) {
      yes = !!yes; if (yes === paused) return; paused = yes; clearTimeout(timer);
      if (!running || own || reduced()) return;
      if (!yes) { timer = setTimeout(step, stage === 'hold' ? 1500 : 320); return; }
      if (stage === 'hold') return;
      const ph = phrases[p]; n = ph.chars.length; stage = 'hold'; form.dataset.sample = ph.text; form.dataset.lang = ph.lang;
      paint(ph.text, 'demo', ph.text); tell({ text: ph.text, kind: 'demo', settled: true });
    },
  };
}
