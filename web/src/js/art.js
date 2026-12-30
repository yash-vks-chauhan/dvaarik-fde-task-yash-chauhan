// Line and light: the two marks, and the three Sunrise Homes addresses drawn as fine elevations
// whose windows are lit. Everything here returns SVG text, so it can be used anywhere.

const INK = '#f5f4f0';
const PAPER = '#0b0b0c';

export const GRADS = `<linearGradient id="g-sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc46b"/><stop offset="1" stop-color="#ff5a1f"/></linearGradient><radialGradient id="g-orb" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff3df"/><stop offset=".45" stop-color="#ffb45a"/><stop offset="1" stop-color="#ff5a1f"/></radialGradient>`;

// One sun, two frames. Sunrise Homes: the sun rising under a roof. Niva: the same light in a doorway.
let n = 0;
export function markSvg(name) {
  const id = 'mk' + (++n);
  const stroke = 'stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" fill="none"';
  if (name === 'sunrise') return `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc46b"/><stop offset="1" stop-color="#ff5a1f"/></linearGradient></defs><path class="mk-roof" d="M9 24.5 24 11l15 13.5" ${stroke}/><path class="mk-sun" d="M13.5 37a10.5 10.5 0 0 1 21 0z" fill="url(#${id})"/></svg>`;
  return `<svg viewBox="0 0 48 48" aria-hidden="true"><defs><radialGradient id="${id}" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff3df"/><stop offset=".45" stop-color="#ffb45a"/><stop offset="1" stop-color="#ff5a1f"/></radialGradient></defs><path class="mk-arch" d="M13 39V23a11 11 0 0 1 22 0v16" ${stroke}/><circle class="mk-orb" cx="24" cy="27.5" r="5.8" fill="url(#${id})"/></svg>`;
}

// ---------- elevations ----------
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const f1 = (v) => Math.round(v * 10) / 10;
const line = (x1, y1, x2, y2, o, w) => `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${INK}" stroke-opacity="${o}" stroke-width="${w || 1}" fill="none" vector-effect="non-scaling-stroke"/>`;
const box = (x, y, w, h, o) => `<rect class="e-out" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" fill="${PAPER}" stroke="${INK}" stroke-opacity="${o == null ? 0.5 : o}" stroke-width="1" vector-effect="non-scaling-stroke" pathLength="1"/>`;

// a block of homes: floor lines, a grid of windows, some of them lit
function block(x, top, w, base, o) {
  const { floor = 10, bay = 9, lit = 0.16, seed = 1, balcony = 0, inset = 5 } = o;
  const r = rng(seed), h = base - top, out = [];
  out.push(box(x, top, w, h));
  const floors = Math.floor((h - 4) / floor);
  for (let i = 1; i <= floors; i++) {
    const y = base - i * floor;
    out.push(line(x - balcony, y, x + w + balcony, y, balcony ? 0.2 : 0.1));
  }
  const cols = Math.max(1, Math.floor((w - inset * 2) / bay)), gap = (w - inset * 2 - cols * bay) / 2;
  for (let i = 0; i < floors; i++) for (let c = 0; c < cols; c++) {
    const v = r(); if (v > lit) continue;
    const wx = x + inset + gap + c * bay + 1.5, wy = base - (i + 1) * floor + 2.4;
    const warm = r() > 0.5 ? '#ffd9a0' : '#ffb45a';
    out.push(`<rect class="e-win" x="${f1(wx)}" y="${f1(wy)}" width="${f1(bay - 2.8)}" height="${f1(floor - 4.6)}" rx=".6" fill="${warm}" fill-opacity="${f1(0.5 + r() * 0.5)}" style="--i:${Math.round(r() * 100)}"/>`);
  }
  return out.join('');
}
function tree(x, base, s, seed, sun) {
  const r = rng(seed), ry = s * (0.85 + r() * 0.45), rx = ry * 0.72, cy = base - ry - 4 - r() * 3, X = f1(x);
  let out = line(x, base, x, cy + ry * 0.2, 0.32);
  out += `<ellipse class="e-out" cx="${X}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${PAPER}" stroke="${INK}" stroke-opacity=".3" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
  if (sun) out += `<path class="e-rim" d="M${X} ${f1(cy - ry)}A${f1(rx)} ${f1(ry)} 0 0 ${sun < 0 ? 0 : 1} ${X} ${f1(cy + ry)}" stroke="#ffb45a" stroke-opacity=".75" stroke-width="1.3" fill="none" vector-effect="non-scaling-stroke"/>`;
  return out;
}

const glow = (x, y1, y2) => `<path class="e-rim" d="M${f1(x)} ${f1(y1)}L${f1(x)} ${f1(y2)}" stroke="#ffb45a" stroke-opacity=".95" stroke-width="1.6" fill="none" vector-effect="non-scaling-stroke"/>`;

// Each address, drawn standing on y = base with its middle at x = cx. sun: -1 when the light comes from the left.
const DRAW = {
  // Lakeview, Kondapur: two long blocks with deep balconies, by the water
  lakeview(cx, base, sun) {
    let s = '';
    s += box(cx - 100, base - 250, 20, 250, 0.4);                                  // lift core
    s += block(cx - 124, base - 198, 110, base, { floor: 9, bay: 7.6, balcony: 3.5, seed: 11, lit: 0.15 });
    s += block(cx - 116, base - 234, 94, base - 198, { floor: 9, bay: 7.6, balcony: 2.5, seed: 14, lit: 0.2 });
    s += box(cx + 70, base - 190, 18, 190, 0.4);
    s += block(cx - 4, base - 144, 134, base, { floor: 9, bay: 7.6, balcony: 3.5, seed: 12, lit: 0.18 });
    s += block(cx + 6, base - 171, 110, base - 144, { floor: 9, bay: 7.6, balcony: 2.5, seed: 13, lit: 0.22 });
    s += line(cx - 116, base - 234, cx - 22, base - 234, 0.9, 1.4) + line(cx + 6, base - 171, cx + 116, base - 171, 0.9, 1.4);
    if (sun) { const e = sun < 0; s += glow(e ? cx - 124 : cx - 14, base - 198, base) + glow(e ? cx - 4 : cx + 130, base - 144, base); }
    return s;
  },
  // Orchard, Tellapur: three low blocks among fruit trees
  orchard(cx, base, sun) {
    let s = '';
    s += block(cx - 136, base - 76, 82, base, { floor: 9.5, bay: 8.2, balcony: 3, seed: 21, lit: 0.26 });
    s += block(cx - 42, base - 104.5, 86, base, { floor: 9.5, bay: 8.2, balcony: 3, seed: 22, lit: 0.24 });
    s += block(cx + 56, base - 66.5, 82, base, { floor: 9.5, bay: 8.2, balcony: 3, seed: 23, lit: 0.28 });
    if (sun) { const e = sun < 0; s += glow(e ? cx - 136 : cx - 54, base - 76, base) + glow(e ? cx - 42 : cx + 44, base - 104.5, base) + glow(e ? cx + 56 : cx + 138, base - 66.5, base); }
    const xs = [-159, -144, -48, 50, 144, 160, 177];
    xs.forEach((dx, i) => { s += tree(cx + dx, base, 7.5, 40 + i, sun); });
    return s;
  },
  // Skyline, Gachibowli: one tall tower that steps in twice before its crown
  skyline(cx, base, sun) {
    let s = '';
    s += line(cx, base - 428, cx, base - 392, 0.6);                                 // mast
    s += block(cx - 20, base - 394, 40, base - 366, { floor: 9, bay: 7.5, seed: 31, lit: 0.34, inset: 4 });
    s += block(cx - 32, base - 366, 64, base - 300, { floor: 9.3, bay: 7.6, seed: 33, lit: 0.2, inset: 5 });
    s += block(cx - 42, base - 300, 84, base, { floor: 9.3, bay: 7.4, seed: 32, lit: 0.14, inset: 5 });
    s += line(cx - 14, base - 300, cx - 14, base, 0.2) + line(cx + 14, base - 300, cx + 14, base, 0.2);
    s += line(cx - 42, base - 300, cx + 42, base - 300, 0.9, 1.4) + line(cx - 32, base - 366, cx + 32, base - 366, 0.8, 1.2);
    if (sun) { const k = sun < 0 ? -1 : 1; s += glow(cx + 42 * k, base - 300, base) + glow(cx + 32 * k, base - 366, base - 300) + glow(cx + 20 * k, base - 394, base - 366); }
    return s;
  },
};

// one address in its own frame. flush: cut close, standing on the bottom edge, with no ground line
export const FLUSH = { lakeview: [280, 258], orchard: [380, 116], skyline: [110, 436] };
export function elevation(id, flush) {
  if (flush) { const [W, H] = FLUSH[id]; return `<svg class="elev elev-${id}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${DRAW[id](W / 2, H - 1)}</svg>`; }
  const W = id === 'skyline' ? 300 : 380, H = id === 'skyline' ? 456 : id === 'lakeview' ? 290 : 170, base = H - 14;
  return `<svg class="elev elev-${id}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${DRAW[id](W / 2, base)}${line(8, base, W - 8, base, 0.5)}</svg>`;
}

// the three together, standing on the horizon, lit by a sun that rises between them
export const SCENE = { w: 1280, h: 441, base: 440, sunX: 852, narrow: '520 0 760 441' };
export function skylineSvg() {
  const b = SCENE.base;
  return `<svg class="elev elev-all" viewBox="0 0 ${SCENE.w} ${SCENE.h}" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><circle class="e-sun-at" cx="${SCENE.sunX}" cy="${b}" r="0.01" fill="none"/><g class="e-g" data-id="orchard">${DRAW.orchard(660, b, 1)}</g><g class="e-g" data-id="skyline">${DRAW.skyline(950, b, -1)}</g><g class="e-g" data-id="lakeview">${DRAW.lakeview(1142, b, -1)}</g></svg>`;
}
