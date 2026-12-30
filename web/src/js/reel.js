// The landing page as one film. A single sky runs from dawn to dusk while five scenes play under it:
// the opening, Niva at work, the three addresses, a visit, and the close. On a wide screen the stage stays
// put and the scroll position is the film's clock. On a phone, a narrow window or with reduced motion the
// page scrolls as a page does, and the sky stays with you instead: the opening, the addresses and the close
// stand in it, and the parts between them slide under the water.
import { $, $$, h, icon, reduced, clamp, lerp, ease } from './dom.js';
import { UI, t } from './data.js';
import { mountShader } from './gl.js';
import { SUN } from './shaders.js';
import { splitWords } from './fx.js';
import { mountAsk } from './ask.js';
import { CHAPTERS } from './film.js';
import { mountSheets } from './sheets.js';
import { mountHomes, mountVisit } from './land.js';

// where the film rests, in screens of scroll: the opening, six chapters of Niva, three homes, the visit, the close
export const HOLDS = [0, 1.6, 2.6, 3.6, 4.6, 5.6, 6.6, 8.1, 9.1, 10.1, 11.5, 13];
const END = 13, C0 = 1.6, H0 = 8.1, R = 0.062;
const JUMP = { hero: 0, does: 1, homes: 7, visit: 10, cta: 11 };
// the sun's day: [time, x across the screen, height above the horizon, horizon from the top], all as fractions
// over the six answers the sun stands just left of the glass and climbs a little with every one; its x is set once the page is measured
// the slab is near, so it meets the water in front of the horizon: FOOT is how far below the horizon line, in screen heights
const NH = 0.735, FOOT = 0.074, SUB = 12;
const SKY = [[0, 0.78, 0.078, 0.57], [1.6, 0.48, 0.11, NH], [6.6, 0.48, 0.3, NH], [8.1, 0.51, 0.34, 0.62], [9.1, 0.47, 0.42, 0.62], [10.1, 0.41, 0.3, 0.62], [11.5, 0.7, 0.5, 0.7], [12.6, 0.5, 0.123, 0.64], [13, 0.5, 0.123, 0.64]];
const ART = { lakeview: 0.4, orchard: 0.27, skyline: 0.5 };

const seg = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const sm = (x) => x * x * (3 - 2 * x);
const ss = (v, a, b) => sm(seg(v, a, b));
const no = (i) => String(i + 1).padStart(2, '0');

export function mountReel(opts) {
  const { store, go } = opts, html = document.documentElement;
  const reel = $('#reel'), stage = $('#stage'), skyBox = $('#rl-sky'), canvas = $('#h-sun'), dline = $('#rl-dline'), dsun = $('#rl-dsun'), nav = $('#h-nav');
  const hero = $('#hero'), askForm = $('#rl-ask'), say = $('#h-title'), qbox = $('#rl-q'), sunBtn = $('#rl-sun'), note = $('#rl-note'), cue = $('#rl-cue');
  const does = $('#does'), side = $('#rl-side'), capBox = $('#rl-caps'), tickBox = $('#rl-ticks'), tryBtn = $('#rl-try'), sheetBox = $('#rl-sheets');
  const homesScene = $('#homes'), hhead = $('#rl-hhead'), hindex = $$('#rl-hindex button');
  let filmMode = null, broken = false, W = 1280, H = 720, pad = 56, unit = 648, T = 0, aim = 0, raf = 0, last = 0, chapter = -1, home = -1, scene = -1;
  const visit = $('#visit'), vwrap = $('#rl-vwrap');
  const close = $('#cta'), arch = $('#rl-arch'), ctitle = $('#cta-title'), cunder = $('#rl-cunder');
  const rail = $$('#rl-rail button');
  let narrow = { matches: false }; try { narrow = matchMedia('(max-width: 860px)'); } catch (e) { /* wide it is */ }
  // the flow's own measures: p is how far the opening has played, park where the horizon rests between scenes
  const pins = $$('.rl-pin', reel), deckBox = $('#rl-deck'), dnav = $('#rl-dnav');
  const F = { live: false, p: 0, far: false, vh: 800, w: 390, park: 100, hy0: 456, left: 18, heroLen: 1, hEnd: 2.6, closeLen: 1, u: 6, hs: -1, cs: -1, state: null };

  // ---------- the pieces ----------
  splitWords(say);
  const caps = [], ticks = [];
  CHAPTERS.forEach((c, i) => {
    caps.push(h('div', { class: 'rl-cap' }, h('b', { class: 'u-num', text: no(i) + ' / ' + no(CHAPTERS.length - 1) }), h('h3', { text: c.title }), h('p', { text: c.desc })));
    ticks.push(h('button', { type: 'button', 'aria-label': no(i) + ', ' + c.title, onclick: () => to(1 + i) }));
  });
  capBox.append(...caps); tickBox.append(...ticks);
  // the six answers, written on one slab that stands in the water. Anything pressed on one opens Niva with that question
  const sheets = mountSheets(sheetBox, { store, open: (arg, from) => go('niva', arg, from) });
  sheets.forEach((m) => { m.changed = () => { sizeSlab(); chapter = -1; if (filmMode) safe(T); }; });
  // h is how tall it stands, y how far up it is now (0 under, 1 standing), to where the scroll wants it, vy how fast it moves
  const slab = { el: sheets.slab || null, run: sheets.slab ? sheets.slab.querySelector('.rl-slab-run') : null, rp: null, u: [0, 0, 0, 0], top: 0, last: 0, vh: -1, k: 1, up: null, ly: null, h: 440, y: 0, to: 0, vy: 0 };
  let tick = 0;
  const homes = mountHomes($('#h-homes'));
  const vis = { at: 0.3, to: 0.3 };
  mountVisit($('#h-visit'), { store, go, onChange(project, chosen) { const m = /^(\d+):(\d+)/.exec((chosen && chosen.time) || ''); if (m) { vis.to = clamp((+m[1] + m[2] / 60 - 10.5) / 5.5, 0, 1); kick(); } } });
  const vside = $('.vs-side', visit);
  hindex.concat(rail).forEach((b) => b.addEventListener('click', () => to(+b.dataset.hold)));

  // ---------- the sky ----------
  // cur is what the sky should show now; the shader reads it every frame
  const cur = { fx: 0.78, sy: 0.078, hor: 0.57, r: R, dusk: 1, text: 1 };
  const light = { day: reduced() ? 1 : 0, words: reduced() ? 1 : 0, px: 0, py: 0, tx: 0, ty: 0, text: 0, ia: 1, it: 1, hot: 0, ht: 0, wx: 0, wy: -1, wk: 0, wt: 0, rip: [0, -1, -100], cw: 16, ch: 9, stir: 0, win: [-2, -2] };
  let sunFade = 1, away = false; const seen = { d: 0, xy: '', o: '' };
  const sun = mountShader(canvas, SUN, { still: 6, alpha: true, uniforms: () => {
    light.px = lerp(light.px, light.tx, 0.06); light.py = lerp(light.py, light.ty, 0.06);
    light.wk = lerp(light.wk, light.wt, 0.1); light.wt *= 0.965; light.ia = reduced() ? light.it : lerp(light.ia, light.it, 0.12); light.hot = reduced() ? 0 : lerp(light.hot, light.ht, 0.09);
    placeSun();
    // the water is stirred while the slab moves in it, and comes to rest after
    const mv = Math.abs(slab.top - slab.last); slab.last = slab.top; light.stir = reduced() ? 0 : Math.max(light.stir * 0.955, Math.min(1, mv / 5));
    return { uDay: light.day * cur.dusk, uSun: [(cur.fx - 0.5) * (light.cw / light.ch) + light.px * 0.02, lerp(cur.sy - 0.148, cur.sy, light.day) + light.py * 0.01], uHor: 0.5 - cur.hor, uR: cur.r * (1 + 0.075 * light.hot), uPtr: [light.px, light.py],
      uTextOn: light.text * light.words * cur.text * light.ia, uFall: 14, uWake: [light.wx, light.wy, light.wk], uRip: light.rip, uSlab: slab.u, uStir: light.stir, uFoot: FOOT, uWin: light.win };
  } });
  if (!sun) reel.classList.add('h-nogl');

  // the sun is a real button: it is kept exactly on the disc the sky draws
  const warm = (yes) => () => { light.ht = yes ? 1 : 0; };
  sunBtn.addEventListener('pointerenter', warm(true)); sunBtn.addEventListener('pointerleave', warm(false)); sunBtn.addEventListener('focus', warm(true)); sunBtn.addEventListener('blur', warm(false));
  function placeSun() {
    const d = Math.round(2 * (narrow.matches ? 0.046 : R) * light.ch + (narrow.matches ? 18 : 26));
    if (d !== seen.d) { seen.d = d; sunBtn.style.setProperty('--d', d + 'px'); }
    const x = cur.fx * light.cw + light.px * 0.02 * light.ch, y = (cur.hor - lerp(cur.sy - 0.148, cur.sy, light.day) - light.py * 0.01) * light.ch;
    const xy = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; if (xy !== seen.xy) { seen.xy = xy; sunBtn.style.transform = xy; }
    const o = (clamp((light.day - 0.72) / 0.28, 0, 1) * sunFade).toFixed(2);
    if (o !== seen.o) { seen.o = o; sunBtn.style.opacity = o; sunBtn.style.visibility = o < 0.02 ? 'hidden' : ''; }
  }

  // the question is drawn once more for the water, so the sea mirrors it as it is written
  let ink = null; const paper = document.createElement('canvas'); try { ink = sun ? paper.getContext('2d') : null; } catch (e) { ink = null; }
  function mirror() {
    const c = canvas.getBoundingClientRect(); if (c.width < 2 || c.height < 2) return;
    light.cw = c.width; light.ch = c.height; placeSun();
    if (!sun || !ink) return;
    const keep = qbox.style.transform; qbox.style.transform = 'none';
    const k = Math.min(Math.min(2, window.devicePixelRatio || 1), 1280 / c.width);
    paper.width = Math.round(c.width * k); paper.height = Math.round(c.height * k);
    const cs = getComputedStyle(ask.show), fs = parseFloat(cs.fontSize) || 80;
    ink.setTransform(k, 0, 0, k, 0, 0); ink.clearRect(0, 0, c.width, c.height);
    ink.font = `${cs.fontWeight || 600} ${fs}px ${cs.fontFamily || 'sans-serif'}`; ink.fillStyle = '#fff'; ink.textBaseline = 'alphabetic';
    try { ink.letterSpacing = cs.letterSpacing; } catch (e) { /* drawn a little wider */ }
    const m = ink.measureText('Hg'), up = m.fontBoundingBoxAscent || fs * 0.93, down = m.fontBoundingBoxDescent || fs * 0.24;
    if (!ask.quiet()) ask.words().forEach((w) => { const rs = w.getClientRects(), r = rs.length ? rs[0] : w.getBoundingClientRect(); ink.fillText(w.textContent, r.left - c.left, r.top - c.top + (r.height - (up + down)) / 2 + up); });
    qbox.style.transform = keep;
    light.text = sun.texture('uText', paper) ? 1 : 0;
    if (reduced()) sun.draw();
  }
  // a finished word, or a finished question, lets a drop fall where the line ends
  function drop() {
    const c = canvas.getBoundingClientRect(), all = ask.words(), end = all[all.length - 1]; if (!end || c.height < 2 || cur.text < 0.5) return;
    light.rip = [(end.getBoundingClientRect().right - (c.left + c.width / 2)) / c.height, 0.5 - cur.hor - 0.03, sun.time()];
  }
  let inkRaf = 0, inkT = 0;
  function wrote(e) {
    G.fresh = true;
    if (e.kind === 'leave') { light.it = 0; return; }
    light.it = 1; cancelAnimationFrame(inkRaf); inkRaf = requestAnimationFrame(mirror);
    if (e.kind === 'own') { clearTimeout(inkT); inkT = setTimeout(mirror, 280); }
    if (sun && !reduced() && (e.done || e.word)) drop();
  }
  const toScene = (e) => { const c = canvas.getBoundingClientRect(); return c.height && e.clientY >= c.top && e.clientY <= c.bottom ? [(e.clientX - (c.left + c.width / 2)) / c.height, ((c.top + c.height / 2) - e.clientY) / c.height] : null; };
  reel.addEventListener('pointermove', (e) => {
    const p = toScene(e); if (!p) return;
    light.tx = clamp(p[0] / (light.cw / light.ch) * 2, -1, 1); light.ty = clamp(p[1] * 2, -1, 1);
    if (p[1] < 0.5 - cur.hor) { light.wx = p[0]; light.wy = p[1]; light.wt = 1; }
  }, { passive: true });
  reel.addEventListener('pointerleave', () => { light.tx = 0; light.ty = 0; light.wt = 0; });
  reel.addEventListener('pointerdown', (e) => {
    if (!sun || reduced() || (e.target.closest && e.target.closest('a, button, input, form, label, .vs, .rl-deck'))) return;
    const p = toScene(e); if (p && p[1] < 0.5 - cur.hor) light.rip = [p[0], p[1], sun.time()];
  }, { passive: true });
  function dawn() {
    if (reduced()) { light.day = 1; light.words = 1; placeSun(); ask.start(); sun && sun.draw(); return; }
    setTimeout(ask.start, 1200);
    const t0 = performance.now(), dur = 3000;
    const step = () => { const now = performance.now(), k = clamp((now - t0) / dur, 0, 1); light.day = ease(k) * (0.4 + 0.6 * k); light.words = clamp((now - t0 - 600) / 1500, 0, 1); if (!sun) placeSun(); if (k < 1) requestAnimationFrame(step); else { light.day = 1; light.words = 1; placeSun(); } };
    requestAnimationFrame(step);
  }

  // ---------- the film ----------
  const G = { nameH: 200, shW: 540, shX: 700, gkey: '', hy0: 400, hyH: 440, cHy: 460, vk: 1, qw: 600, qh: 100, fresh: true };
  const moved = [askForm, say, qbox, note, cue, side, hhead, vwrap, arch, ctitle, cunder, dline, dsun].concat(caps, vside ? [vside] : []);
  homes.forEach((m) => moved.push(m.copy, m.art, m.facts, m.draw, m.scan));
  sheets.forEach((m) => moved.push(m.el)); if (slab.el) moved.push(slab.el);
  const ask = mountAsk(askForm, { onText: wrote, phrases: [['qPrices', 'en'], ['qCompare', 'hi'], ['qBudget', 'hing'], ['qVisit', 'te']].map((q) => ({ text: t(UI, q[0], q[1]), lang: q[1] })).concat([{ text: 'Tell me about Lakeview', lang: 'en' }]) });
  const wake = () => ask.pause(away || (filmMode ? T > 0.02 : F.p > 0.03));

  function put(n, o, x, y, s) {
    const st = n.style;
    if (o <= 0.004) { if (st.visibility !== 'hidden') st.visibility = 'hidden'; return; }
    if (st.visibility) st.visibility = '';
    st.opacity = o >= 0.996 ? '' : o.toFixed(3);
    st.transform = x || y || s !== 1 ? `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(4)})` : '';
  }
  const on = (el, yes) => { if (el._on !== yes) { el._on = yes; el.classList.toggle('is-on', yes); } };
  const mark = (list, i) => list.forEach((b, k) => b.classList.toggle('is-on', k === i));

  function sky(v) {
    let i = 0; while (i < SKY.length - 2 && v > SKY[i + 1][0]) i++;
    const a = SKY[i], b = SKY[i + 1], k = ss(v, a[0], b[0]);
    const out = { fx: lerp(a[1], b[1], k), sy: lerp(a[2], b[2], k), hor: lerp(a[3], b[3], k) };
    // over the visit the sun stands where the chosen hour puts it
    const w = ss(v, 10.3, 11.3) * (1 - ss(v, 11.7, 12.5));
    if (w > 0) { out.fx += (lerp(0.56, 0.9, vis.at) - 0.7) * w; out.sy += (0.035 * Math.sin(Math.PI * vis.at) - 0.035 * vis.at) * w; }
    return out;
  }

  function measure() {
    W = stage.clientWidth || innerWidth; H = stage.clientHeight || innerHeight; pad = clamp(W * 0.04, 18, 56); unit = Math.round(H * 0.9);
    reel.style.height = END * unit + H + 'px';
    G.hy0 = SKY[0][3] * H; askForm.style.bottom = Math.round(H - G.hy0) + 'px'; light.cw = W; light.ch = H; G.fresh = true;
    // the six answers stand at the right, the sun just left of them, the words beside the sun
    G.shW = Math.round(clamp(W * 0.38, 430, 560)); side.style.bottom = Math.round(H * (1 - NH) + 34) + 'px';
    sizeSlab();
    // the three addresses stand on one horizon
    G.hyH = 0.62 * H;
    homes.forEach((m) => {
      let ah = H * ART[m.id], aw = ah * m.ratio; const most = W * 0.4; if (aw > most) { aw = most; ah = aw / m.ratio; }
      m.ah = ah; const s = m.art.style; s.width = Math.round(aw) + 'px'; s.height = Math.round(ah) + 'px'; s.left = Math.round(Math.min(W * 0.735 - aw / 2, W - pad - 34 - aw)) + 'px'; s.top = Math.round(G.hyH - ah) + 'px';
      m.copy.style.bottom = Math.round(H - G.hyH) + 'px'; m.ch = m.copy.offsetHeight || 220; m.deep = (parseFloat(getComputedStyle(m.copy.lastElementChild).fontSize) || 160) * 0.2; m.facts.style.top = Math.round(G.hyH + clamp(H * 0.05, 28, 42)) + 'px';
    });
    // the visit
    const vw = Math.min(1240, W - 2 * pad); vwrap.style.width = Math.round(vw) + 'px'; vwrap.style.left = Math.round((W - vw) / 2) + 'px'; vwrap.style.top = '100px';
    G.vk = Math.min(1, (H - 124) / (vwrap.offsetHeight || 600));
    // the close: a doorway that stands on the horizon and holds the sun
    G.cHy = 0.64 * H; const u = R * H / 5.8, top = G.cHy - 27 * u;
    arch.style.width = arch.style.height = (48 * u).toFixed(1) + 'px'; arch.style.left = (W / 2 - 24 * u).toFixed(1) + 'px'; arch.style.top = (G.cHy - 39 * u).toFixed(1) + 'px';
    ctitle.style.bottom = Math.round(H - top + clamp(H * 0.03, 16, 28)) + 'px'; cunder.style.top = Math.round(G.cHy + clamp(H * 0.06, 34, 54)) + 'px'; cunder.style.width = W + 'px';
  }

  // The slab is one height, that of its longest answer, so it rises once and then stands still. It shrinks only
  // where the window is too short for it to stand between the bar and the water, and keeps to the right edge
  function sizeSlab() {
    let k = 1;
    if (slab.el) {
      slab.el.style.width = G.shW + 'px'; let most = 120;
      sheets.forEach((m) => { m.w = G.shW; m.h = m.el.offsetHeight || 440; most = Math.max(most, m.h); m.p = null; });
      // a clear band stays free at its base, where the light off the water plays
      slab.h = most + 22; k = slab.k = Math.min(1, ((NH + FOOT) * H - 88) / slab.h); slab.vh = -1; slab.ly = null; slab.rp = null;
    }
    G.shX = Math.round(W - pad - 34 - G.shW * k);
    const sunX = G.shX - R * H - clamp(W * 0.036, 26, 56); SKY[1][1] = SKY[2][1] = sunX / W;
    side.style.width = Math.round(clamp(sunX - R * H - 30 - pad, 240, 560)) + 'px';
  }

  let taken = false;
  function frame(v) {
    const k = sky(v), hy = k.hor * H, sunX = k.fx * W, sunY = hy - k.sy * H;
    // the sun swells as it takes the question in, and settles as Niva's window leaves it
    const gulp = Math.sin(Math.PI * seg(v, 0.42, 1.05));
    cur.fx = k.fx; cur.sy = k.sy; cur.hor = k.hor; cur.r = R * (1 + 0.16 * gulp * gulp);
    if (sun && taken !== (v >= 0.64)) { taken = v >= 0.64; if (taken && v < 0.9) light.rip = [(k.fx - 0.5) * (W / H), 0.5 - k.hor - 0.035, sun.time()]; } cur.dusk = lerp(1, 0.3, ss(v, 11.9, 13)); cur.text = 1 - seg(v, 0, 0.3);
    if (!sun) { dline.style.top = hy.toFixed(1) + 'px'; dsun.style.left = sunX.toFixed(1) + 'px'; dsun.style.top = sunY.toFixed(1) + 'px'; }

    // 1. the opening: the question is drawn into the sun, and the sun carries it up
    const s1 = v < 1; on(hero, s1); sunFade = 1 - ss(v, 0.04, 0.3);
    if (s1) {
      if (G.fresh) { G.fresh = false; let w = 0; ask.words().forEach((n) => { w = Math.max(w, n.offsetLeft + n.offsetWidth); }); G.qw = w || qbox.offsetWidth || 600; G.qh = ask.show.offsetHeight || 100; }
      const a = ss(v, 0.03, 0.72), dy = hy - G.hy0, s = lerp(1, 0.08, a);
      put(qbox, 1 - ss(v, 0.36, 0.7), a * (sunX - G.qw * s / 2 - pad), dy + a * (sunY - hy + G.qh * s / 2), s);
      put(say, 1 - ss(v, 0.01, 0.2), 0, dy - v * 90, 1);
      put(note, 1 - ss(v, 0.01, 0.2), 0, v * 60, 1);
      put(cue, 1 - ss(v, 0, 0.14), 0, 0, 1);
    }
    wake();

    // 2. Niva: one slab rises out of the water beside the sun, and an answer surfaces on it for every move of the scroll
    const s2 = v > 0.7 && v < 7.6;
    // The slab has weight. The scroll only says how far up it should be, and it follows in its own time:
    // a little late, a touch too far, and back, as anything does that comes up through water
    if (slab.el) {
      slab.to = s2 ? sm(seg(v, 0.94, 1.5)) * (1 - sm(seg(v, 6.62, 7.04))) : 0;
      if (tick > 0) {
        for (let n = tick > 0.02 ? 2 : 1, dt = tick / n; n > 0; n--) { slab.vy += ((slab.to - slab.y) * 46 - slab.vy * 10.6) * dt; slab.y += slab.vy * dt; }
        if (slab.y < 0) { slab.y = 0; slab.vy = 0; }
        if (Math.abs(slab.to - slab.y) < 0.0008 && Math.abs(slab.vy) < 0.006) { slab.y = slab.to; slab.vy = 0; }
      } else { slab.y = slab.to; slab.vy = 0; }
    }
    on(does, s2 || slab.y > 0.002);
    if (s2) {
      const inn = ss(v, 1, 1.42), out = ss(v, 6.86, 7.2);
      put(side, inn * (1 - out), -(1 - inn) * 46 - out * 90, 0, 1);
      caps.forEach((c, i) => { let d = v - (C0 + i); if ((i === 0 && d < 0) || (i === caps.length - 1 && d > 0)) d = 0; put(c, 1 - ss(Math.abs(d), 0.16, 0.46), 0, -d * 70, 1); });
      const ci = clamp(Math.round(v - C0), 0, CHAPTERS.length - 1);
      if (ci !== chapter) { chapter = ci; mark(ticks, ci); const m = sheets[ci]; tryBtn.dataset.ask = m ? m.ask : CHAPTERS[ci].ask; tryBtn.dataset.lang = m ? m.lang : CHAPTERS[ci].lang; }
    }
    if (slab.el) {
      // its foot is in the water in front of the horizon; only what is above the waterline shows
      const kk = slab.k, vh = slab.h * slab.y, top = hy + FOOT * H - vh * kk, show = vh * kk > 1;
      if (show) {
        put(slab.el, 1, G.shX, top, kk);
        if (Math.abs(vh - slab.vh) > 0.2) { slab.vh = vh; slab.el.style.height = vh.toFixed(1) + 'px'; }
        // the sun stands to its left: the light on that edge sits at the sun's height
        const ly = clamp((sunY - top) / kk, -60, vh + 60); if (slab.ly == null || Math.abs(slab.ly - ly) > 0.5) { slab.ly = ly; slab.el.style.setProperty('--ly', ly.toFixed(1) + 'px'); }
      } else put(slab.el, 0, 0, 0, 1);
      slab.top = top;
      slab.u = show ? [(G.shX - W / 2) / H, (G.shX + G.shW * kk - W / 2) / H, vh * kk / H, ss(vh * kk, 0, 22)] : [0, 0, 0, 0];
      // breaking the surface, and going under again, sends a ring across the water
      const upNow = vh * kk > 8;
      if (slab.up !== upNow) { if (sun && slab.up != null && s2) light.rip = [(G.shX + G.shW * kk * 0.5 - W / 2) / H, 0.5 - k.hor - FOOT - 0.004, sun.time()]; slab.up = upNow; slab.el.classList.toggle('is-up', upNow); }
      let wet = 0;
      sheets.forEach((m, i) => {
        const d = v - (C0 + i);
        // the first answer comes up with the slab and the last goes down with it; the others surface on its face
        const a = i === 0 ? 1 : ss(d, -0.46, -0.1), b = i === sheets.length - 1 ? 1 : 1 - ss(d, 0.06, 0.4), p = show ? Math.min(a, b) : 0;
        if (i > 0 && a > 0.004 && a < 0.996 && show) wet = a;
        const key = p <= 0.004 ? '' : p.toFixed(3) + (a < b ? 'a' : 'b'); if (m.p === key) return; m.p = key;
        put(m.el, key ? 1 : 0, 0, 0, 1);
        if (key) { m.el.style.setProperty('--in', p.toFixed(3)); m.el.style.setProperty('--dir', a < b ? '1' : '-1'); }
      });
      // as a new answer surfaces, the water that was on the face runs down it, just ahead of the words
      if (slab.run) { const rk = wet ? wet.toFixed(3) : ''; if (slab.rp !== rk) { slab.rp = rk; put(slab.run, wet ? 0.99 * ss(wet, 0, 0.14) * (1 - ss(wet, 0.78, 1)) : 0, 0, wet * 1.2 * slab.h - 150, 1); } }
    }

    // 3. three addresses, one after another on the same horizon
    const s3 = v > 7.25 && v < 11.1; on(homesScene, s3);
    if (s3) {
      const dy = hy - G.hyH;
      put(hhead, ss(v, 7.5, 7.9) * (1 - ss(v, 10.45, 10.75)), 0, 0, 1);
      const hi = clamp(Math.round(v - H0), 0, homes.length - 1); if (hi !== home) { home = hi; mark(hindex, hi); }
      homes.forEach((m, i) => {
        const d = v - (H0 + i), far = Math.abs(d);
        // the name rises out of the water line and goes back under it; the horizon is the mask
        const up = seg(d, -0.5, -0.06), dn = seg(d, 0.08, 0.46), sunk = (Math.pow(1 - up, 3) + dn * dn * dn) * (m.ch + 8);
        put(m.copy, up > 0 && dn < 1 ? 1 : 0, 0, dy + sunk, 1);
        const cut = sunk - m.deep * (1 - sm(Math.min(1, sunk / (1.5 * m.deep)))); if (m.cut !== cut) { m.cut = cut; m.copy.style.clipPath = `inset(-200px -200px ${cut.toFixed(1)}px -200px)`; }
        put(m.art, 1 - ss(far, 0.28, 0.46), -d * W * 0.1, dy, 1 - 0.07 * Math.min(1, far * 2));
        const p = seg(d, -0.46, -0.1);
        if (m.p !== p) { m.p = p; m.draw.style.setProperty('--p', p.toFixed(3)); m.scan.style.top = ((1 - p) * 100).toFixed(1) + '%'; m.scan.style.opacity = p > 0.01 && p < 0.99 ? '1' : '0'; }
        const lit = d > -0.14 && far < 0.4; if (m.lit !== lit) { m.lit = lit; m.art.classList.toggle('is-lit', lit); }
        const fo = 1 - ss(far, 0.1, 0.36); put(m.facts, fo, 0, dy + (1 - fo) * (d < 0 ? 22 : -10), 1);
      });
    }

    // 4. the visit: the picker rises, the pass arrives from far off
    const s4 = v > 10.7 && v < 12.5; on(visit, s4);
    if (s4) {
      const e = ss(v, 10.8, 11.4), l = ss(v, 11.85, 12.4);
      put(vwrap, e * (1 - l), 0, (1 - e) * H * 0.16 - l * H * 0.12, G.vk);
      if (vside) put(vside, 1, (1 - e) * 90, 0, lerp(0.82, 1, e));
    }

    // 5. the close: the sun comes to rest in Niva's doorway
    const s5 = v > 12.1; on(close, s5);
    if (s5) {
      const dy = hy - G.cHy, e = ss(v, 12.5, 12.95), p = sm(seg(v, 12.4, 12.95));
      if (arch._p !== p) { arch._p = p; arch.style.setProperty('--p', p.toFixed(3)); }
      put(arch, seg(v, 12.36, 12.5), 0, dy, 1);
      put(ctitle, e, 0, dy + (1 - e) * 26, 1);
      put(cunder, ss(v, 12.6, 13), 0, dy + (1 - e) * 18, 1);
    }

    const sc = v < 0.8 ? 0 : v < 7.35 ? 1 : v < 10.75 ? 2 : v < 12.2 ? 3 : 4;
    if (sc !== scene) { scene = sc; mark(rail, sc); }
    if (!sun) placeSun();
  }
  function safe(v) { try { frame(v); } catch (e) { broken = true; setMode(); try { console.error(e); } catch (x) { /* quiet */ } } }

  // ---------- scroll is the clock ----------
  // A wheel or a trackpad moves the film one beat at a time. Each gesture is one authored move with a quick
  // start and a long, soft landing, so no frame is ever left half way. The scroll bar, a touch screen and
  // the rail still take you anywhere, and the film then carries on to the nearest beat by itself.
  const raw = () => -reel.getBoundingClientRect().top / unit;
  const holdY = (hd) => Math.round(reel.getBoundingClientRect().top + scrollY + hd * unit);
  let auto = false, goal = 0, gid = 0, snapT = 0, dir = 1, lastRaw = 0, rest = 0;
  function loop() {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    T += (aim - T) * (1 - Math.exp(-dt * (auto ? 14 : 9))); if (Math.abs(aim - T) < 0.0004) T = aim;
    vis.at += (vis.to - vis.at) * (1 - Math.exp(-dt * 5)); if (Math.abs(vis.to - vis.at) < 0.002) vis.at = vis.to;
    tick = Math.max(dt, 0.001); safe(T); tick = 0;
    raf = filmMode && (T !== aim || vis.at !== vis.to || slab.y !== slab.to) ? requestAnimationFrame(loop) : 0;
  }
  function kick() { if (!filmMode || raf) return; last = performance.now(); raf = requestAnimationFrame(loop); }
  const span = (dist) => clamp(1080 + 340 * (dist - 1), 640, 1640);
  function glide(hd, ms) {
    const y0 = scrollY, y1 = holdY(hd), t0 = performance.now(), id = ++gid; let expect = y0; auto = true; goal = hd; clearTimeout(snapT);
    const step = () => {
      if (!auto || id !== gid) return;
      if ((opts.active && !opts.active()) || Math.abs(scrollY - expect) > 4) { auto = false; return; }
      // quick to answer the hand, slow to come to rest
      const k = clamp((performance.now() - t0) / ms, 0, 1), e = sm(1 - Math.pow(1 - k, 1.6));
      expect = Math.round(lerp(y0, y1, e)); scrollTo(0, expect);
      if (k < 1) requestAnimationFrame(step); else { auto = false; rest = hd; }
    };
    requestAnimationFrame(step);
  }
  // one beat on, or one beat back
  function beat(d) {
    const from = auto ? goal : raw();
    const next = d > 0 ? HOLDS.find((hd) => hd > from + 0.03) : HOLDS.slice().reverse().find((hd) => hd < from - 0.03);
    if (next == null) return false;
    if (auto && Math.abs(next - T) > 2.4) return true;                 // already two beats ahead of the picture
    glide(next, span(Math.abs(next - raw())));
    return true;
  }
  // when the scrolling stops between two beats, the film carries on to the next one
  function snap() {
    if (!filmMode || auto || opts.active && !opts.active()) return;
    const r = raw(); if (r <= 0.02 || r >= END - 0.01) { rest = r <= 0.02 ? 0 : END; return; }
    let best = HOLDS[0]; for (const hd of HOLDS) if (Math.abs(hd - r) < Math.abs(best - r)) best = hd;
    if (Math.abs(r - rest) > 0.09 && Math.abs(best - r) > 0.06) {
      const next = dir > 0 ? HOLDS.find((hd) => hd > r + 0.02) : HOLDS.slice().reverse().find((hd) => hd < r - 0.02);
      if (next != null) best = next;
    }
    const dist = Math.abs(best - r); if (dist < 0.025) { rest = best; return; }
    glide(best, clamp(520 + 620 * dist, 420, 1300));
  }
  function to(i) {
    if (!filmMode) return false;
    const hd = HOLDS[clamp(i, 0, HOLDS.length - 1)], dist = Math.abs(hd - T);
    if (dist <= 1.7 || !stage.animate) { glide(hd, span(dist)); return true; }
    // a long way: cut, as a film would
    auto = false; clearTimeout(snapT);
    const land = () => { scrollTo(0, holdY(hd)); rest = hd; T = aim = hd; safe(T); try { stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' }); } catch (e) { /* shown at once */ } };
    try { stage.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: 'ease-in' }).finished.then(land, land); } catch (e) { land(); }
    return true;
  }
  function onScroll() {
    if (opts.active && !opts.active()) return;
    // over the film the bar stays clear, like a title over a picture; it turns solid once the page moves on
    // in the flow it always stands in the strip of sky, so it never needs a back of its own
    nav.classList.toggle('is-stuck', filmMode ? raw() > END + 0.04 : false);
    if (!filmMode) { flowSafe(); return; }
    const r = raw(); if (Math.abs(r - lastRaw) > 0.0005) { dir = r > lastRaw ? 1 : -1; lastRaw = r; }
    aim = clamp(r, 0, END); kick();
    if (!auto) { clearTimeout(snapT); snapT = setTimeout(snap, 170); }
  }
  // A wheel sends many small pushes, and a trackpad keeps sending them after the fingers have left.
  // A new gesture is a push after a pause, a turn the other way, or a push that is clearly stronger than the fading ones.
  const wh = { last: -1e9, dir: 0, low: 0, lock: 0, sum: 0 };
  function onWheel(e) {
    if (!filmMode || (opts.active && !opts.active()) || e.ctrlKey || e.metaKey) return;
    let dy = e.deltaY; if (e.deltaMode === 1) dy *= 32; else if (e.deltaMode === 2) dy *= H;
    if (!dy || Math.abs(e.deltaX) > Math.abs(dy) * 1.2) return;
    const r = raw(), d = dy > 0 ? 1 : -1, now = performance.now(), mag = Math.abs(dy);
    // at the very top going up, and at the last frame going down, the page scrolls as any page does
    if ((r <= 0.002 && d < 0) || (r >= END - 0.002 && d > 0)) { wh.last = now; wh.dir = d; wh.low = mag; return; }
    if (e.cancelable) e.preventDefault();
    const late = now > wh.lock;
    // the fading tail of a flick only ever gets weaker; fingers that are still pushing go up and down
    if (late && mag > wh.low + 0.5) wh.sum += mag;
    const fresh = now - wh.last > 170 || d !== wh.dir || (late && (mag > wh.low * 2.2 + 12 || wh.sum > 600));
    wh.low = fresh || !late ? mag : Math.min(wh.low, mag); wh.last = now; wh.dir = d;
    if (!fresh) return;
    wh.lock = now + 460; wh.sum = 0;
    if (r > END + 0.002) glide(END, span(Math.min(1.6, r - END))); else beat(d);
  }
  function onKey(e) {
    if (!filmMode || (opts.active && !opts.active()) || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    const el = e.target, tag = el && el.tagName, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag || '') || (el && el.isContentEditable), press = typing || /^(BUTTON|A|SUMMARY)$/.test(tag || '');
    const d = e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : e.key === 'ArrowUp' || e.key === 'PageUp' ? -1 : e.key === ' ' && !press ? (e.shiftKey ? -1 : 1) : 0;
    if (!d || (typing && e.key !== 'PageDown' && e.key !== 'PageUp')) return;
    const r = raw(); if ((r <= 0.002 && d < 0) || (r >= END - 0.002 && d > 0)) return;
    e.preventDefault(); if (r > END + 0.002) glide(END, span(Math.min(1.6, r - END))); else beat(d);
  }
  const hands = () => { auto = false; };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('wheel', onWheel, { passive: false }); addEventListener('keydown', onKey);
  addEventListener('touchstart', hands, { passive: true }); addEventListener('pointerdown', hands, { passive: true });

  // ---------- the flow: the page scrolls as a page does, and the sky stays with you ----------
  // Three stages stay put while their scene plays: the opening, the addresses and the close. The parts between
  // them scroll freely under the sky, and show through an opening in the water that follows them down the page.
  const pw = (list, x) => { const i = clamp(Math.floor(x), 0, list.length - 2); return lerp(list[i], list[i + 1], sm(clamp(x - i, 0, 1))); };
  // the six answers, dealt out as a deck to swipe through. It is only built where the flow is shown
  let deck = null;
  function ensureDeck() {
    if (deck || !deckBox) return;
    const list = mountSheets(null, { store, loose: true, open: (arg, from) => go('niva', arg, from) }), dots = [];
    const cards = list.map((m, i) => {
      const c = CHAPTERS[i], goBtn = h('button', { type: 'button', class: 'rl-card-go', data: { go: 'niva', wipe: '', ask: m.ask, lang: m.lang } }, h('span', { text: 'Try this in Niva' }), icon('arrow'));
      m.changed = () => { goBtn.dataset.ask = m.ask; goBtn.dataset.lang = m.lang; requestAnimationFrame(() => deck && deck.fit()); };
      const el = h('article', { class: 'rl-card' },
        h('header', { class: 'rl-card-cap' }, h('b', { class: 'u-num', text: no(i) + ' / ' + no(list.length - 1) }), h('h3', { text: c.title }), h('p', { text: c.desc })),
        h('div', { class: 'rl-card-face' }, m.el, goBtn));
      dots.push(h('button', { type: 'button', 'aria-label': no(i) + ', ' + c.title, onclick: () => { try { el.scrollIntoView({ inline: 'start', block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { deckBox.scrollLeft = el.offsetLeft - deckBox.offsetLeft - F.left; } } }));
      return el;
    });
    let dr = 0, at = 0;
    const fit = () => { const hh = narrow.matches && cards[at] ? cards[at].offsetHeight : 0; deckBox.style.height = hh ? (hh + 12) + 'px' : ''; };
    const follow = () => { dr = 0; const x = deckBox.scrollLeft + deckBox.clientWidth * 0.4; let best = 0; cards.forEach((c, i) => { if (c.offsetLeft - deckBox.offsetLeft <= x) best = i; }); mark(dots, best); if (best !== at) { at = best; fit(); } };
    deckBox.addEventListener('scroll', () => { if (!dr) dr = requestAnimationFrame(follow); }, { passive: true });
    deckBox.append(...cards); if (dnav) dnav.append(...dots); mark(dots, 0);
    deck = { cards, dots, fit };
  }

  function flowMeasure() {
    const pin = pins[0];
    F.vh = (pin && pin.offsetHeight) || innerHeight || 800; F.w = reel.clientWidth || innerWidth || 390; F.live = !!(pin && pin.offsetHeight && hero.offsetHeight);
    F.park = Math.round(clamp(F.vh * 0.125, 92, 124)); F.hy0 = 0.57 * F.vh; F.left = askForm.offsetLeft || clamp(F.w * 0.04, 18, 56);
    F.heroLen = Math.max(1, hero.offsetHeight - F.vh); F.hEnd = Math.max(1.2, homesScene.offsetHeight / F.vh - 1); F.closeLen = Math.max(1, close.offsetHeight - F.vh);
    F.u = (arch.offsetWidth || 300) / 48; G.fresh = true; if (deck) deck.fit();
    if (!sun) { light.cw = F.w; light.ch = F.vh; }
  }

  function flow() {
    const vh = F.vh, ch = light.ch > 20 ? light.ch : vh, cw = light.cw > 20 ? light.cw : F.w, nar = narrow.matches, r0 = nar ? 0.046 : R;
    if (!F.live) { cur.fx = nar ? 0.84 : 0.78; cur.hor = 0.57; cur.sy = nar ? 0.06 : 0.078; cur.r = r0; cur.dusk = 1; cur.text = 1; sunFade = 1; light.win = [-2, -2]; F.p = 0; if (!sun) placeSun(); return; }
    const dB = does.getBoundingClientRect(), hT = homesScene.getBoundingClientRect().top, vB = visit.getBoundingClientRect(), cT = close.getBoundingClientRect().top;

    // between scenes the horizon rests near the top, and a small sun crosses that strip of sky as you go down the page
    const prog = clamp((F.park - dB.top) / Math.max(1, cT - dB.top), 0, 1);
    let hy = F.park, fx = lerp(nar ? 0.8 : 0.78, 0.2, prog), sy = 0.013, r = 0.021, dusk = 1;
    const mix = (w, hy2, fx2, sy2, r2) => { hy = lerp(hy, hy2, w); fx = lerp(fx, fx2, w); sy = lerp(sy, sy2, w); r = lerp(r, r2, w); };
    // 1. the opening lets go of the horizon once the question is on its way to the sun
    const p = F.p = clamp(scrollY / F.heroLen, 0, 1);
    if (p < 1) { const gulp = Math.sin(Math.PI * seg(p, 0.36, 0.8)); mix(1 - ss(p, 0.22, 1), F.hy0, nar ? 0.84 : 0.78, nar ? 0.06 : 0.078, r0 * (1 + 0.16 * gulp * gulp)); }
    // 3. the addresses: the horizon comes down for them, and the sun climbs a little for each
    const ht = -hT / vh, hA = clamp(1 - hT / vh, 0, 1), hEnd = F.hEnd, step = (hEnd - 0.82) / 3;
    const hw = ss(hA, 0.35, 1) * (1 - ss(ht, hEnd - 0.56, hEnd - 0.08));
    if (hw > 0) { const hi = clamp((ht - 0.2 - step / 2) / step, 0, 2); mix(hw, 0.44 * vh, pw(nar ? [0.8, 0.76, 0.72] : [0.5, 0.47, 0.42], hi), pw(nar ? [0.085, 0.2, 0.13] : [0.16, 0.22, 0.26], hi), r0); }
    // 5. the close: the sun goes to the middle and comes to rest in Niva's doorway
    // once its stage lets go at the very end of the page, the sky goes up with it, so the sun stays in the doorway
    const cp = clamp(-cT / F.closeLen, 0, 1), cA = clamp(1 - cT / vh, 0, 1), cw5 = ss(cA, 0.35, 1), over = Math.max(0, -cT - F.closeLen);
    if (cw5 > 0) { const e = ss(cp, 0, 0.5); mix(cw5, 0.52 * vh - over, lerp(0.2, 0.5, e), lerp(0.2, 11.5 * F.u / ch, e), lerp(r0, 5.8 * F.u / ch, e)); dusk = lerp(1, 0.3, ss(cp, 0.5, 0.9)); }
    cur.hor = hy / ch; cur.fx = fx; cur.sy = sy; cur.r = r; cur.dusk = dusk; cur.text = 1 - seg(p, 0, 0.22); sunFade = 1 - ss(p, 0.03, 0.24);

    // the opening in the water: the free part that is on screen shows through it, from just under the horizon to its own end
    let win = null; const top0 = hy + 0.012 * ch;
    for (const bx of [dB, vB]) { const t = Math.max(bx.top + 4, top0), bt = Math.min(bx.bottom, ch + 40); if (bx.top < ch && bt > t + 2) win = win ? [Math.min(win[0], t), Math.max(win[1], bt)] : [t, bt]; }
    light.win = win ? [0.5 - win[0] / ch, 0.5 - win[1] / ch] : [-2, -2];

    // 1. the opening: the question is drawn into the sun, and the page goes with the horizon
    const pin0 = pins[0], gone = p >= 1; if (pin0 && pin0._gone !== gone) { pin0._gone = gone; pin0.style.visibility = gone ? 'hidden' : ''; }
    if (!gone) {
      if (G.fresh) { G.fresh = false; let w = 0; ask.words().forEach((n) => { w = Math.max(w, n.offsetLeft + n.offsetWidth); }); G.qw = w || qbox.offsetWidth || 300; G.qh = ask.show.offsetHeight || 60; }
      const sunX = fx * cw, sunY = hy - sy * ch, a = ss(p, 0.03, 0.66), dy = hy - F.hy0, s = lerp(1, 0.08, a);
      put(qbox, 1 - ss(p, 0.34, 0.64), a * (sunX - G.qw * s / 2 - F.left), dy + a * (sunY - hy + G.qh * s / 2), s);
      put(say, 1 - ss(p, 0.01, 0.16), 0, dy - p * 70, 1);
      put(note, 1 - ss(p, 0.01, 0.14), 0, p * 40, 1);
      put(cue, 1 - ss(p, 0, 0.1), 0, 0, 1);
    }
    // back at the top after a long way down, the water needs the question drawn for it again
    if (p > 0.5) F.far = true; else if (p < 0.02 && F.far) { F.far = false; cancelAnimationFrame(inkRaf); inkRaf = requestAnimationFrame(mirror); }

    // 3. the addresses: one at a time, each drawn standing on the horizon
    const hs = ht > -0.4 && ht < hEnd + 0.15 ? 1 : 0;
    if (hs || F.hs !== hs) {
      F.hs = hs;
      put(hhead, hs ? ss(ht, 0.02, 0.2) * (1 - ss(ht, hEnd - 0.68, hEnd - 0.48)) : 0, 0, 0, 1);
      homes.forEach((m, i) => {
        const d = (ht - 0.2 - (i + 0.5) * step) / step, end = i === homes.length - 1;
        const inn = i === 0 ? ss(ht, 0.02, 0.26) : ss(d, -0.5, -0.2), out = end ? ss(ht, hEnd - 0.68, hEnd - 0.48) : ss(d, 0.3, 0.5), o = hs ? inn * (1 - out) : 0;
        put(m.art, o, (1 - inn - out) * cw * 0.09, 0, 1);
        const pq = hs ? sm(seg(inn, 0.08, 1)) : 0; if (m.p !== pq) { m.p = pq; m.draw.style.setProperty('--p', pq.toFixed(3)); }
        const lit = o > 0.92; if (m.lit !== lit) { m.lit = lit; m.art.classList.toggle('is-lit', lit); }
        put(m.copy, o, 0, (1 - inn) * 22 - out * 14, 1);
        const fi = ss(inn, 0.4, 1); put(m.facts, hs ? fi * (1 - ss(out, 0, 0.7)) : 0, 0, (1 - fi) * 26 - out * 14, 1);
      });
    }

    // 5. the close: the doorway is drawn around the sun, then the words
    const cs = cA > 0 ? 1 : 0;
    if (cs || F.cs !== cs) {
      F.cs = cs;
      const pa = cs ? sm(seg(cp, 0.24, 0.66)) : 0; if (arch._p !== pa) { arch._p = pa; arch.style.setProperty('--p', pa.toFixed(3)); }
      put(arch, cs ? seg(cp, 0.2, 0.34) : 0, 0, 0, 1);
      const e = cs ? ss(cp, 0.42, 0.74) : 0, e2 = cs ? ss(cp, 0.5, 0.84) : 0;
      put(ctitle, e, 0, (1 - e) * 22, 1); put(cunder, e2, 0, (1 - e2) * 18, 1);
    }

    if (!sun) { skyBox.style.setProperty('--hy', hy.toFixed(1) + 'px'); dsun.style.left = (fx * cw).toFixed(1) + 'px'; dsun.style.top = (hy - sy * ch).toFixed(1) + 'px'; placeSun(); }
    else if (reduced()) sun.draw();
    wake();
    F.state = { p, prog, ht, cp, hy, fx, sy, r, dusk, win: light.win.slice() };
  }
  function flowSafe() { try { flow(); } catch (e) { try { console.error(e); } catch (x) { /* quiet */ } } }
  function flowTo(id) {
    if (filmMode || !F.live) return false;
    const top = (el) => el.getBoundingClientRect().top + scrollY;
    const y = id === 'hero' ? 0 : id === 'does' ? top(does) - F.park - 28 : id === 'homes' ? top(homesScene) + 0.34 * F.vh : id === 'visit' ? top(visit) - F.park - 28 : id === 'cta' ? top(close) + F.closeLen : null;
    if (y == null) return false;
    try { scrollTo({ top: Math.max(0, Math.round(y)), behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { scrollTo(0, Math.max(0, Math.round(y))); }
    return true;
  }

  // ---------- one page, two ways of showing it ----------
  function setMode() {
    const want = !broken && !reduced() && innerWidth >= 1000 && innerHeight >= 620;
    if (want !== filmMode) {
      filmMode = want; html.classList.toggle('is-film', want);
      cancelAnimationFrame(raf); raf = 0; auto = false; clearTimeout(snapT);
      // nothing that one way of showing the page has set is left behind for the other
      moved.forEach((n) => { n.style.cssText = ''; }); arch.style.cssText = ''; reel.style.height = ''; skyBox.style.removeProperty('--hy');
      pins.forEach((n) => { n.style.visibility = ''; n._gone = null; });
      [hero, does, homesScene, visit, close].forEach((n) => { n._on = null; n.classList.remove('is-on'); });
      homes.forEach((m) => { m.p = null; m.lit = null; m.cut = null; m.art.classList.remove('is-lit'); }); arch._p = null; sheets.forEach((m) => { m.p = null; });
      slab.vh = -1; slab.ly = null; slab.up = null; slab.rp = null; slab.u = [0, 0, 0, 0]; slab.y = slab.to = slab.vy = 0; if (slab.el) slab.el.classList.remove('is-up');
      light.win = [-2, -2]; F.hs = F.cs = -1; F.p = 0; chapter = home = scene = -1;
      if (!want) ensureDeck(); else if (deckBox) deckBox.style.height = '';
    }
    if (filmMode) { measure(); T = aim = clamp(raw(), 0, END); lastRaw = T; safe(T); mirror(); safe(T); }
    else { flowMeasure(); mirror(); flowSafe(); }
    placeSun(); wake(); onScroll();
  }
  setMode();
  let sized = 0; const resized = () => { cancelAnimationFrame(sized); sized = requestAnimationFrame(setMode); };
  addEventListener('resize', resized);
  try { new ResizeObserver(resized).observe(stage); } catch (e) { /* sized once */ }
  try { document.fonts && document.fonts.ready && document.fonts.ready.then(resized, () => {}); } catch (e) { /* drawn with the first font */ }

  // for checking a frame by hand: __land.set(8.1)
  try { window.__land = { set(v) { T = aim = clamp(v, 0, END); safe(T); return T; }, live(v, dt) { T = aim = clamp(v, 0, END); tick = dt || 1 / 60; safe(T); tick = 0; return slab.y; }, slab: () => ({ y: slab.y, to: slab.to, h: slab.h, k: slab.k }), at: () => T, mode: () => (filmMode ? 'film' : 'laid'), flow: () => { flowSafe(); return F.state; }, holds: HOLDS, beat, goal: () => goal, moving: () => auto }; } catch (e) { /* no window to hang it on */ }

  return {
    start() { away = false; wake(); sun && sun.start(); }, stop() { away = true; wake(); sun && sun.stop(); auto = false; clearTimeout(snapT); },
    jump(id) { return !(id in JUMP) ? false : filmMode ? to(JUMP[id]) : flowTo(id); }, top() { return filmMode ? to(0) : false; },
    settle: setMode, dawn,
  };
}
