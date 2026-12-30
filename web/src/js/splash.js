// Two short openings, both drawn from the marks themselves.
// The site is a title card: a horizon is ruled across the dark, the sun comes up over it, the middle of the line lifts
// into a roof, and the name rises from behind the horizon one letter at a time, standing on it as on a baseline.
// Then the name sets again and the finished mark flies to its place in the header, while the same horizon
// becomes the one in the sky behind it.
// Niva is a door in a dark room: a thread of light on the floor line, the door opens onto a dawn with her small sun in it,
// light falls across the floor toward you, and then you go through it into the conversation, where that same sun comes
// down to rest on the line you write on. Leaving her, the same door plays backwards.
// Both keep one beat of 300 ms: every move starts and lands on it, so things arrive together.
// Every frame is a plain function of time, so a frame can be checked by hand: __splash.still('site', 1800).
import { $, clamp, lerp, reduced } from './dom.js';

const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const out3 = (k) => 1 - Math.pow(1 - k, 3);
const out5 = (k) => 1 - Math.pow(1 - k, 5);
const io3 = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const back = (k) => { const c = 1.3, x = k - 1; return 1 + (c + 1) * x * x * x + c * x * x; };   // lands a little past, then settles
const n2 = (v) => (Math.round(v * 100) / 100).toString();
const SCROLL_KEYS = /^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/;

export function mountSplash() {
  const box = $('#sp'), html = document.documentElement;
  let busy = null;
  const can = () => !!box && !reduced() && typeof requestAnimationFrame === 'function';
  function clear() { if (!box) return; box.classList.remove('is-on', 'is-door'); box.replaceChildren(); box.removeAttribute('style'); }

  // plays one scene; a press, a key or a scroll moves straight on to its ending
  function play(scene) {
    if (busy) busy.finish();
    const t0 = performance.now(); let shift = 0, done = false, fired = 0, raf = 0, guard = 0;
    const marks = scene.marks || [];
    const now = () => performance.now() - t0 + shift;
    const fire = (t) => { while (fired < marks.length && t >= marks[fired][0]) { const fn = marks[fired++][1]; try { fn(); } catch (e) { /* the scene goes on */ } } };
    const hurry = (e) => {
      if (e.type === 'keydown') { if (e.key === 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return; if (SCROLL_KEYS.test(e.key) && e.cancelable) e.preventDefault(); }
      else if (e.type !== 'pointerdown' && e.cancelable) e.preventDefault();
      e.stopImmediatePropagation();
      const t = now(); if (t < scene.skipTo) shift += scene.skipTo - t;
    };
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    const off = () => evs.forEach((n) => removeEventListener(n, hurry, true));
    function finish() {
      if (done) return; done = true; cancelAnimationFrame(raf); clearTimeout(guard); off(); busy = null;
      fire(Infinity); clear();
      try { scene.end && scene.end(); } catch (e) { /* ended all the same */ }
    }
    function step() {
      if (done) return;
      const t = now();
      try { fire(t); scene.draw(Math.min(t, scene.total)); } catch (e) { finish(); return; }
      if (t >= scene.total) finish(); else raf = requestAnimationFrame(step);
    }
    evs.forEach((n) => addEventListener(n, hurry, { capture: true, passive: false }));
    guard = setTimeout(finish, scene.total + 2500);     // a tab in the background draws no frames
    busy = { finish };
    box.classList.add('is-on'); scene.draw(0); raf = requestAnimationFrame(step);
  }

  // ---------- the site: a horizon, a sun, a roof, and the name standing on the line ----------
  function siteScene() {
    const W = innerWidth, H = innerHeight;
    let top = 0, skyH = H; try { const c = $('#rl-sky').getBoundingClientRect(); if (c.height > H * 0.7 && c.height < H * 1.12 && c.top > -2 && c.top < H * 0.2) { top = c.top; skyH = c.height; } } catch (e) { /* the whole window then */ }
    const hy = Math.round(top + 0.57 * skyH), cx = W / 2;
    // the name is set as large as the window allows; the mark between its two words is sized from the type
    const F = Math.round(clamp(Math.min(skyH * 0.084, (W - 40) / 10.2), 24, 78)), r = F * 0.7, u = r / 10.5, gap = 15 * u + F * 0.5;
    const A = 'Sunrise', B = 'Homes', drop = F * 1.12, n = A.length - 1;
    // where the mark lives in the header, without the header's own entrance
    let to = null;
    try {
      const nav = $('.h-nav'), m = $('.h-nav .u-brand .u-mark'), b = m.getBoundingClientRect();
      if (b.width > 4) { let dy = 0; try { dy = new DOMMatrixReadOnly(getComputedStyle(nav).transform).m42 || 0; } catch (e) { dy = 0; } const un = b.width / 48; to = { x: b.left + 24 * un, y: b.top - dy + 37 * un, k: un / u }; }
    } catch (e) { to = null; }
    const wake = [[2.2, 0.26, 0.7], [1.62, 0.56, 0.5], [1.06, 0.92, 0.33], [0.56, 1.36, 0.19]];     // the sun's wake on the water: width, depth, strength
    box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>
      <linearGradient id="sp-l" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0"><stop offset="0" stop-color="#ffd9a0" stop-opacity="0"/><stop offset=".5" stop-color="#ffe9cc" stop-opacity=".8"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></linearGradient>
      <linearGradient id="sp-s" gradientUnits="userSpaceOnUse" x1="0" y1="${n2(hy - r)}" x2="0" y2="${hy}"><stop offset="0" stop-color="#ffc46b"/><stop offset="1" stop-color="#ff5a1f"/></linearGradient>
      <radialGradient id="sp-g" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${hy}" r="${n2(r * 6.5)}"><stop offset="0" stop-color="#ff8a3d" stop-opacity=".4"/><stop offset=".26" stop-color="#ff5a1f" stop-opacity=".13"/><stop offset=".6" stop-color="#ff5a1f" stop-opacity=".035"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></radialGradient>
      <clipPath id="sp-up" clipPathUnits="userSpaceOnUse"><rect x="0" y="0" width="${W}" height="${hy}"/></clipPath></defs>
      <g class="sp-air"><circle class="sp-glow" cx="${cx}" cy="${hy}" r="${n2(r * 6.5)}" fill="url(#sp-g)" clip-path="url(#sp-up)" opacity="0"/>
      <g class="sp-wake" stroke="#ffb45a" stroke-width="1.5" stroke-linecap="round">${wake.map((w) => `<line y1="${n2(hy + r * w[1])}" y2="${n2(hy + r * w[1])}" opacity="0"/>`).join('')}</g>
      <line class="sp-line" x1="${cx}" y1="${hy}" x2="${cx}" y2="${hy}" stroke="url(#sp-l)" stroke-width="1" opacity="0"/></g>
      <g class="sp-name" clip-path="url(#sp-up)" font-size="${F}" fill="#f5f4f0"><text class="sp-wa" x="${n2(cx - gap)}" y="${hy - 1}" text-anchor="end">${A}</text><text class="sp-wb" x="${n2(cx + gap)}" y="${hy - 1}">${B}</text></g>
      <g class="sp-mark"><g clip-path="url(#sp-up)"><circle class="sp-sun" cx="${cx}" cy="${n2(hy + r + 2)}" r="${n2(r)}" fill="url(#sp-s)"/></g>
      <path class="sp-roof" fill="none" stroke="#f5f4f0" stroke-linecap="round" stroke-linejoin="round" opacity="0"/></g></svg>`;
    const glow = $('.sp-glow', box), wakes = [...box.querySelectorAll('.sp-wake line')], line = $('.sp-line', box), mark = $('.sp-mark', box), sun = $('.sp-sun', box), roof = $('.sp-roof', box), wa = $('.sp-wa', box), wb = $('.sp-wb', box);
    // the line is ruled in two beats, the sun takes three, and the name, the roof and the wake all land together on the fifth
    const T = { l0: 0, l1: 600, s0: 300, s1: 1200, w0: 600, wd: 50, wl: 600, r0: 900, r1: 1500, x0: 2100, x1: 3000 };
    // each letter keeps its own distance below the line; a list of steps is how one piece of type takes that
    const steps = (word, t, near) => {
      let last = 0; const out = [];
      for (let i = 0; i < word.length; i += 1) {
        const dist = near ? i : word.length - 1 - i, t0 = T.w0 + dist * T.wd, q0 = T.x0 + (n - Math.min(n, dist)) * 25;
        const o = drop * (1 - out5(seg(t, t0, t0 + T.wl)) + Math.pow(seg(t, q0, q0 + 300), 3));
        out.push(n2(o - last)); last = o;
      }
      return out.join(' ');
    };
    function draw(t) {
      const x = seg(t, T.x0, T.x1), gone = 1 - seg(x, 0, 0.5);
      const L = out5(seg(t, T.l0, T.l1)) * W / 2;
      const s = out3(seg(t, T.s0, T.s1)), k = seg(t, T.r0, T.r1), kb = k > 0 ? back(k) : 0;
      box.style.backgroundColor = `rgba(10, 10, 11, ${n2(1 - io3(seg(x, 0, 2 / 3)))})`;
      line.setAttribute('x1', n2(cx - L)); line.setAttribute('x2', n2(cx + L));
      line.setAttribute('opacity', n2((L > 0.5 ? 1 : 0) * gone));
      sun.setAttribute('cy', n2(hy + (r + 2) * (1 - s)));
      glow.setAttribute('opacity', n2(s * gone));
      wakes.forEach((ln, i) => {
        const w = wake[i], a = out5(seg(t, T.w0 + i * 100, T.w0 + 600 + i * 100)), half = r * w[0] * 0.5 * a, sway = Math.sin(t / 540 + i * 1.9) * r * 0.035 * (i + 1);
        ln.setAttribute('x1', n2(cx + sway - half)); ln.setAttribute('x2', n2(cx + sway + half)); ln.setAttribute('opacity', n2((half > 0.4 ? w[2] : 0) * a * gone));
      });
      const ey = 12.5 * u * kb, ay = 26 * u * kb;
      roof.setAttribute('d', `M${n2(cx - 15 * u)} ${n2(hy - ey)}L${n2(cx)} ${n2(hy - ay)}L${n2(cx + 15 * u)} ${n2(hy - ey)}`);
      roof.setAttribute('stroke-width', n2(lerp(1, 3.4 * u, out3(k)))); roof.setAttribute('opacity', k > 0 ? '1' : '0');
      wa.setAttribute('dy', steps(A, t, false)); wb.setAttribute('dy', steps(B, t, true));
      if (x <= 0) { mark.removeAttribute('transform'); mark.removeAttribute('opacity'); }
      else if (to) {
        // the finished mark travels to the header on a slight curve and lands at the size it has there
        const ex = io3(x), ey2 = 1 - Math.pow(1 - io3(x), 1.3), sc = Math.pow(to.k, ex);
        mark.setAttribute('transform', `translate(${n2(lerp(cx, to.x, ex))} ${n2(lerp(hy, to.y, ey2))}) scale(${sc.toFixed(4)}) translate(${n2(-cx)} ${n2(-hy)})`);
      } else mark.setAttribute('opacity', n2(1 - x));
    }
    return { total: T.x1, skipTo: T.x0, draw, T };
  }
  function site(opts) {
    opts = opts || {};
    if (!can()) { clear(); if (opts.exit) opts.exit(); return false; }
    if (busy) busy.finish();     // a scene still playing ends first, so it cannot clear the one drawn next
    let scene = null; try { scene = siteScene(); } catch (e) { scene = null; }
    if (!scene) { clear(); if (opts.exit) opts.exit(); return false; }
    html.dataset.splash = 'on';
    scene.marks = [[scene.T.x0, () => { html.dataset.splash = 'out'; if (opts.exit) opts.exit(); }]];
    scene.end = () => { delete html.dataset.splash; if (opts.end) opts.end(); };
    play(scene); return true;
  }

  // ---------- Niva: a door in the dark that opens onto a dawn ----------
  function doorScene(full, covered) {
    const W = innerWidth, H = innerHeight, cx = W / 2;
    const u = clamp(Math.min(H * 0.0168, W * 0.029), 5.5, 16), R = 11 * u, fy = Math.round(H * 0.655), sy = fy - 11.5 * u, tall = 27 * u;
    const S = Math.max(W / 2 / R, (H - sy) / (11.5 * u), sy / (4.5 * u)) * 1.1, lnS = Math.log(S), lnB = Math.log(0.972);
    // the doorway of her mark: s scales it about the sun, o is how far the door stands open
    const arch = (s, o) => { const rx = Math.max(R * s * o, 0.75), yt = sy - 4.5 * u * s, yb = sy + 11.5 * u * s; return `M${n2(cx - rx)} ${n2(yb)}V${n2(yt)}A${n2(rx)} ${n2(R * s)} 0 0 1 ${n2(cx + rx)} ${n2(yt)}V${n2(yb)}`; };
    const whole = `M0 0H${W}V${H}H0Z`, Lmax = Math.min(W * 0.4, R * 3.4);
    box.classList.add('is-door');
    box.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>
      <radialGradient id="sp-o"><stop offset="0" stop-color="#fffaf0"/><stop offset=".34" stop-color="#ffe6b8"/><stop offset=".72" stop-color="#ffb45a"/><stop offset="1" stop-color="#ff6a26"/></radialGradient>
      <radialGradient id="sp-h"><stop offset="0" stop-color="#ffb066" stop-opacity=".62"/><stop offset=".36" stop-color="#ff6a26" stop-opacity=".2"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></radialGradient>
      <linearGradient id="sp-v" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${n2(fy - tall)}" y2="${fy}"><stop offset="0" stop-color="#0d0807"/><stop offset=".34" stop-color="#241009"/><stop offset=".6" stop-color="#5e210b"/><stop offset=".8" stop-color="#c14e17"/><stop offset=".93" stop-color="#ff9d47"/><stop offset="1" stop-color="#ffdcab"/></linearGradient>
      <linearGradient id="sp-f" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${fy}" y2="${n2(fy + (H - fy) * 0.92)}"><stop offset="0" stop-color="#ffab5c" stop-opacity=".125"/><stop offset=".16" stop-color="#ff8a3d" stop-opacity=".066"/><stop offset=".42" stop-color="#ff6a26" stop-opacity=".024"/><stop offset=".82" stop-color="#ff5a1f" stop-opacity="0"/></linearGradient>
      <linearGradient id="sp-fl" gradientUnits="userSpaceOnUse" x1="${n2(cx - Lmax)}" x2="${n2(cx + Lmax)}" y1="0" y2="0"><stop offset="0" stop-color="#ffd9a0" stop-opacity="0"/><stop offset=".5" stop-color="#ffe6c4" stop-opacity=".7"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></linearGradient>
      <clipPath id="sp-c1" clipPathUnits="userSpaceOnUse"><rect class="sp-grow" x="0" y="${fy}" width="${W}" height="0"/></clipPath>
      <clipPath id="sp-c2" clipPathUnits="userSpaceOnUse"><path class="sp-hole" d="${arch(1, 0)}Z"/></clipPath>
      <clipPath id="sp-c3" clipPathUnits="userSpaceOnUse"><rect class="sp-cut" x="0" y="0" width="${W}" height="${H}"/></clipPath></defs>
      <path class="sp-dark" fill="#0a0a0b" fill-rule="evenodd" d="${whole}"/>
      <g class="sp-spill" fill="url(#sp-f)" opacity="0"><path/><path/><path/><path/><path/></g>
      <g clip-path="url(#sp-c1)"><g clip-path="url(#sp-c2)">
        <rect class="sp-veil" fill="url(#sp-v)" opacity="0"/>
        <circle class="sp-halo" cx="${cx}" r="${n2(5.8 * u * 3.3)}" fill="url(#sp-h)" opacity="0"/></g></g>
      <g clip-path="url(#sp-c3)"><g clip-path="url(#sp-c2)"><circle class="sp-orb" cx="${cx}" r="${n2(5.8 * u)}" fill="url(#sp-o)" opacity="0"/></g></g>
      <line class="sp-floor" x1="${cx}" x2="${cx}" y1="${fy}" y2="${fy}" stroke="url(#sp-fl)" stroke-width="1" opacity="0"/>
      <line class="sp-slit2" x1="${cx}" x2="${cx}" y1="${fy}" y2="${fy}" stroke="#ff8a3d" stroke-width="9" stroke-linecap="round" opacity="0"/>
      <line class="sp-slit" x1="${cx}" x2="${cx}" y1="${fy}" y2="${fy}" stroke="#fff3df" stroke-width="1.5" stroke-linecap="round" opacity="0"/>
      <path class="sp-arch" fill="none" stroke="#fff3df" stroke-linecap="round" stroke-linejoin="round" opacity="0" d="${arch(1, 0)}"/></svg>
      <div class="sp-word" style="top:${Math.round(fy + clamp(H * 0.062, 30, 58))}px"><span>Niva</span></div>`;
    const dark = $('.sp-dark', box), veil = $('.sp-veil', box), halo = $('.sp-halo', box), orb = $('.sp-orb', box), line = $('.sp-arch', box), grad = $('#sp-v', box), word = $('.sp-word span', box);
    const grow = $('.sp-grow', box), cut = $('.sp-cut', box), hole = $('.sp-hole', box), spill = $('.sp-spill', box), beams = [...spill.children], floor = $('.sp-floor', box), slit = $('.sp-slit', box), slit2 = $('.sp-slit2', box);
    const T = full
      ? { c1: 300, f0: 0, f1: 600, a0: 150, a1: 600, o0: 600, o1: 1350, s0: 900, s1: 1500, w0: 900, w1: 1500, b0: 1500, b1: 1800, p0: 1800, p1: 2700 }
      : { c1: 200, f0: 0, f1: 400, a0: 0, a1: 400, o0: 200, o1: 800, s0: 400, s1: 800, w0: 1e7, w1: 1e7 + 1, b0: 800, b1: 1000, p0: 1000, p1: 1800 };
    let tgt = null;     // where her sun stands on the page behind the door
    function draw(t) {
      const cover = covered ? 1 : io3(seg(t, 0, T.c1));
      const g = out5(seg(t, T.a0, T.a1)), o = io3(seg(t, T.o0, T.o1)), up = out5(seg(t, T.s0, T.s1)), w = out5(seg(t, T.w0, T.w1)), b = io3(seg(t, T.b0, T.b1));
      const k = seg(t, T.p0, T.p1), s = k > 0 ? Math.exp(lerp(lnB, lnS, io3(k))) : Math.exp(lnB * b), d = arch(s, o);
      const yb = sy + 11.5 * u * s, top = yb - tall * s, rx = Math.max(R * s * o, 0.75), F = out5(seg(t, T.f0, T.f1));
      dark.setAttribute('d', k > 0 ? whole + d + 'Z' : whole); dark.setAttribute('fill-opacity', n2(cover));
      // the thread of light climbs from the floor, then the door opens out of it
      const gh = tall * 1.01 * g;
      if (k > 0) { grow.setAttribute('y', '0'); grow.setAttribute('height', String(H)); } else { grow.setAttribute('y', n2(yb - gh)); grow.setAttribute('height', n2(gh)); }
      hole.setAttribute('d', d + 'Z');
      veil.setAttribute('x', n2(cx - R * s)); veil.setAttribute('y', n2(top)); veil.setAttribute('width', n2(2 * R * s)); veil.setAttribute('height', n2(tall * s));
      veil.setAttribute('opacity', n2((g > 0.01 ? 1 : 0) * Math.pow(1 - seg(k, 0, 0.52), 1.5)));
      grad.setAttribute('y1', n2(top)); grad.setAttribute('y2', n2(yb));
      const thin = 1 - seg(o, 0.02, 0.3);
      slit.setAttribute('y1', n2(yb)); slit.setAttribute('y2', n2(yb - gh * 0.985)); slit.setAttribute('opacity', n2((g > 0.01 ? 1 : 0) * thin));
      slit2.setAttribute('y1', n2(yb)); slit2.setAttribute('y2', n2(yb - gh * 0.97)); slit2.setAttribute('opacity', n2(0.13 * g * thin));
      line.setAttribute('d', d); line.setAttribute('data-o', n2(o)); line.setAttribute('stroke-width', n2(1.5 * Math.pow(s, 0.5)));
      line.setAttribute('opacity', n2(seg(o, 0.04, 0.5) * 0.92 * (1 - seg(k, 0.1, 0.62))));
      // her sun comes up inside the doorway. Going through, it does not burn out: it comes down to the line of the page behind
      // and stays there as the sun you send with. With no such place to go, it swells into the light you walk into
      const oy = yb - (11.5 * u * s) * up + (1 - up) * 5.8 * u * 1.15, grown = Math.pow(s, 0.9);
      if (k > 0 && tgt) {
        const e = io3(k), r0 = 5.8 * u * 1.05 * Math.pow(0.972, 0.9);
        orb.setAttribute('cx', n2(lerp(cx, tgt.x, e))); orb.setAttribute('cy', n2(lerp(sy, tgt.y + tgt.at * 2 * tgt.r, Math.pow(e, 1.3))));
        orb.setAttribute('r', n2(Math.exp(lerp(Math.log(r0), Math.log(tgt.r), e)))); orb.setAttribute('opacity', '1'); cut.setAttribute('height', n2(tgt.y));
      } else {
        orb.setAttribute('cx', n2(cx)); orb.setAttribute('cy', n2(oy)); orb.setAttribute('r', n2(5.8 * u * grown * (1 + 0.05 * b))); orb.setAttribute('opacity', n2(seg(up, 0, 0.3) * (1 - seg(k, 0.02, 0.44)))); cut.setAttribute('height', String(H));
      }
      halo.setAttribute('cy', n2(oy)); halo.setAttribute('r', n2(5.8 * u * 3.3 * grown * (1 + 0.14 * b))); halo.setAttribute('opacity', n2(up * (0.8 + 0.2 * b) * (1 - seg(k, 0, 0.3))));
      // the floor line, and the light that falls across the floor toward you
      const L = Lmax * F;
      floor.setAttribute('x1', n2(cx - L)); floor.setAttribute('x2', n2(cx + L)); floor.setAttribute('y1', n2(yb)); floor.setAttribute('y2', n2(yb));
      floor.setAttribute('opacity', n2((L > 0.5 ? 1 : 0) * (1 - seg(k, 0, 0.3))));
      const depth = H - yb + 2;
      beams.forEach((bm, i) => { const sp = depth * (0.36 + i * 0.2) * (0.25 + 0.75 * o); bm.setAttribute('d', `M${n2(cx - rx)} ${n2(yb)}H${n2(cx + rx)}L${n2(cx + rx + sp)} ${n2(yb + depth)}H${n2(cx - rx - sp)}Z`); });
      spill.setAttribute('opacity', n2(seg(o, 0.02, 0.7) * (0.55 + 0.45 * up) * (1 - seg(k, 0, 0.26))));
      word.style.transform = `translateY(${n2((1 - w) * 115)}%)`; word.style.opacity = n2(w * (1 - seg(k, 0, 0.16)));
    }
    return { total: T.p1, skipTo: T.p0 - 40, draw, T, aim(v) { tgt = v && v.r > 1 && isFinite(v.x) && isFinite(v.y) ? { x: v.x, y: v.y, r: v.r, at: v.at || 0 } : null; } };
  }
  function door(opts) {
    opts = opts || {};
    const plain = () => { clear(); if (opts.enter) opts.enter(); if (opts.end) opts.end(); return false; };
    if (!can()) return plain();
    if (busy) busy.finish();
    let scene = null; try { scene = doorScene(!!opts.full, !!opts.covered); } catch (e) { scene = null; }
    if (!scene) return plain();
    const fwd = scene, aim = () => { try { fwd.aim(opts.sun ? opts.sun() : null); } catch (e) { fwd.aim(null); } };
    const end = () => { delete html.dataset.door; if (opts.end) opts.end(); };
    html.dataset.door = 'on';     // the page's own sun stays out of sight while this one is on its way to it
    if (opts.back) {
      // leaving: the same frames backwards and a little faster. Her sun lifts off the line and goes back into the doorway,
      // the dark closes round it, the page behind changes while the doorway is full of light, and the door shuts
      const rate = 1.3; aim();
      scene = { total: fwd.total / rate, skipTo: (fwd.total - 260) / rate, T: fwd.T, draw: (t) => fwd.draw(Math.max(0, fwd.total - t * rate)),
        marks: [[(fwd.total - fwd.T.p0 + 24) / rate, () => { if (opts.enter) opts.enter(); }]], end };
    } else {
      // the page behind changes two frames before the doorway starts to open, so it is ready when it shows
      scene.marks = [[scene.T.p0 - 34, () => { if (opts.enter) opts.enter(); aim(); }]];
      scene.end = end;
    }
    play(scene); return true;
  }

  try { window.__splash = { busy: () => !!busy, clear() { if (busy) busy.finish(); clear(); },
    still(kind, ms, full, sunAt) { if (busy) busy.finish(); clear(); const sc = kind === 'door' ? doorScene(full !== false, false) : siteScene(); if (sunAt && sc.aim) sc.aim(sunAt); box.classList.add('is-on'); sc.draw(clamp(ms, 0, sc.total)); return sc.total; } }; } catch (e) { /* no window to hang it on */ }

  return { can, site, door, drop() { if (busy) busy.finish(); clear(); } };
}
