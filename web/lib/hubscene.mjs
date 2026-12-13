// Community › Home: the weekly challenge hero's pixel scene (the approved hub-v2 design, design/hub-v2/d-mix/scene.mjs,
// ported). A week is data only ({ biome, weather, seed, accent, look }) – nothing is drawn by hand per week. Every scene is
// painted back to front into a BW × H pixel buffer and written out as one <path> per colour (an SVG the page scales by a
// whole number, so every scene pixel is exactly k × k screen pixels – never blurred, never uneven columns). Rules:
//   · composition  nothing ends in mid-air: seas, plains, fog and ridges span the frame, flows have a source and leave
//                  the frame, landmarks stand on ground. Far → mid → near → a dark foreground frame.
//   · wide buffer  the painting is 480 px wide although a hero shows 220–445 of them: the landmark is anchored right
//                  (painter x 230–380), and to its left lies the calm area (sky, far ridges, flat ground – x < CALM[biome],
//                  down to x = X0 = −100) the challenge card sits on. The page crops it from the left (lib/../community.css).
//   · light        the moon / sun hangs just right of the card, so everything on stage is lit from the upper left.
//   · palette      a fixed, hue-shifted ramp set per biome and time of day; no opacity, no blending, no sub-pixels.
//   · day / night  two separate paintings (own palette, lights, clouds, stars): night in dark looks, day in light skins.
//   · life         a few frame-swapped overlays (shimmer, lava, embers, lamps, fog) – their rules are in community.css
//                  (.hb-scene .px-fr …), off with prefers-reduced-motion.
// Deterministic: the same week gives the same picture on every computer (test/hubscene.test.mjs). No DOM.

const W = 380; // the painters' right edge (painter x runs X0 … W − 1)
/** how far the painting reaches left of the painters' 0 – the calm area the card sits on at wide windows */
export const EXT = 100;
export const X0 = -EXT;
/** the buffer: BW × H scene pixels */
export const BW = W + EXT;
export const H = 84;
/** per biome: the painter x left of which only calm things are (sky, far ridges, flat ground) – the card may cover it */
export const CALM = { coast: 162, volcano: 164, hollow: 164, quarry: 150, meadow: 164 };
export const BIOMES_LIST = ['coast', 'volcano', 'hollow', 'quarry', 'meadow'];
/** the full width a painter fills: from the buffer's left edge to the right one */
const SPAN = (W - X0) / W;

// ------------------------------------------------------------------------------------------------ engine
let B = null; // the buffer being painted (base or an overlay)
let LAY = []; // overlays: { cls, style, buf, show }
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dth = (x, y, lv) => BAYER[((y & 3) << 2) | (x & 3)] < lv * 16;
function px(x, y, c) { x = Math.round(x) + EXT; y = Math.round(y); if (c && x >= 0 && x < BW && y >= 0 && y < H) B[y * BW + x] = c; }
/** the colour painted at painter (x, y) so far (null outside) */
const get = (x, y) => (x >= X0 && x < W && y >= 0 && y < H ? B[y * BW + x + EXT] : null);

function box(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c); }
const hl = (x, y, w, c) => box(x, y, w, 1, c);
const vl = (x, y, h, c) => box(x, y, 1, h, c);
function spr(x, y, rows, map, flip = false) {
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = map[row[flip ? row.length - 1 - i : i]]; if (c) px(x + i, y + j, c); } });
}
/** sprite with a 1px outline around its silhouette */
function sprO(x, y, rows, map, ol, flip = false) {
  const h = rows.length, w = rows[0].length;
  const on = (i, j) => j >= 0 && j < h && i >= 0 && i < w && !!map[rows[j][flip ? w - 1 - i : i]];
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (!on(i, j) && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) px(x + i, y + j, ol);
  spr(x, y, rows, map, flip);
}
function disc(cx, cy, r, fn) { for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + r * 0.6) fn(cx + dx, cy + dy, dx, dy); }
function ell(cx, cy, rx, ry, fn) { for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) { const d = (dx / (rx + 0.4)) ** 2 + (dy / (ry + 0.4)) ** 2; if (d <= 1) fn(cx + dx, cy + dy, d); } }
/** swap ramp colours inside an ellipse (soft dithered rim) – lamp light, lava glow */
function relight(cx, cy, rx, ry, map, hard = 1) {
  ell(cx, cy, rx, ry, (x, y, d) => { if (x < X0 || x >= W || y < 0 || y >= H) return; const i = y * BW + x + EXT; const t = map[B[i]]; if (t && (d < hard || (hard < 1 && dth(x, y, 1 - (d - hard) / (1 - hard))))) B[i] = t; });
}
const zip = (a, b) => Object.fromEntries(a.map((c, i) => [c, b[i]]));
/** a pool of light in two hard steps: ramps = [[from, to], …]; the outer ring gets the lit ramp one step darker */
function pool(cx, cy, rx, ry, ramps) {
  const near = {}, far = {};
  ramps.forEach(([a, b]) => a.forEach((c, i) => { near[c] = b[i]; far[c] = b[Math.max(0, i - 1)]; }));
  const snap = B.slice();
  ell(cx, cy, rx, ry, (x, y, d) => { if (x < X0 || x >= W || y < 0 || y >= H) return; const i = y * BW + x + EXT; const t = (d < 0.36 ? near : far)[snap[i]]; if (t) B[i] = t; });
}
function overlay(cls, fn, style = '', show = true) { const save = B; B = new Array(BW * H).fill(null); fn(); LAY.push({ cls, style, buf: B, show }); B = save; }
/** n frame-swapped overlays over `dur` seconds; fn(f) paints frame f */
function frames(n, dur, fn) {
  for (let f = 0; f < n; f++) overlay(`px-fr px-k${n}${f ? '' : ' px-f0'}`, () => fn(f), `animation-duration:${dur}s;animation-delay:-${(((n - f) % n) * dur / n).toFixed(2)}s`, f === 0);
}
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise(r) { const g = Array.from({ length: 256 }, () => r()); return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return g[i & 255] * (1 - u) + g[(i + 1) & 255] * u; }; }
const sstep = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const pick = (r, a) => a[Math.floor(r() * a.length)];

/** a smooth curve through points, resolved per row (y must grow along the path) → cx[y] */
function rowsOf(pts) {
  const sx = [], n = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let t = 0; t <= 1; t += 0.01) {
      const t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      const y = Math.round(f(p0[1], p1[1], p2[1], p3[1])), x = f(p0[0], p1[0], p2[0], p3[0]);
      sx[y] = (sx[y] || 0) + x; n[y] = (n[y] || 0) + 1;
    }
  }
  const cx = []; for (const y in sx) cx[y] = sx[y] / n[y];
  return cx;
}

// ------------------------------------------------------------------------------------------------ shared painters
function sky(cols, y1) {
  const n = cols.length, bh = y1 / n;
  for (let y = 0; y < H; y++) {
    const f = y / bh, i = Math.min(n - 1, Math.floor(f)), rem = bh - (f - i) * bh;
    const lv = i < n - 1 && rem <= 1 ? 0.5 : 0;
    for (let x = X0; x < W; x++) px(x, y, lv && dth(x, y, lv) ? cols[i + 1] : cols[i]);
  }
}
function stars(r, C, yMax, mx, my) {
  const pts = [];
  for (let tries = 0; tries < 650 && pts.length < Math.round(46 * SPAN); tries++) {
    const x = X0 + 2 + Math.floor(r() * (W - X0 - 4)), y = 1 + Math.floor(r() * yMax * r() ** 0.35);
    if ((x - mx) ** 2 + (y - my) ** 2 < 20 * 20) continue;
    if (pts.some((p) => Math.abs(p[0] - x) < 7 && Math.abs(p[1] - y) < 5)) continue;
    pts.push([x, y, r()]);
  }
  pts.forEach(([x, y, k]) => { if (k > 0.93) { px(x, y, C.st2); px(x - 1, y, C.st0); px(x + 1, y, C.st0); px(x, y - 1, C.st0); px(x, y + 1, C.st0); } else px(x, y, k > 0.6 ? C.st1 : C.st0); });
  const tw = pts.filter((p) => p[2] > 0.45 && p[2] <= 0.93 && p[0] > 150).slice(0, 8);
  frames(4, 4.8, (f) => tw.forEach(([x, y], i) => { if (i % 4 === f) px(x, y, C.st2); }));
}
function moon(cx, cy, r, C) {
  disc(cx, cy, r + 5, (x, y) => { if (dth(x, y, 0.5)) px(x, y, C.halo); });
  disc(cx, cy, r + 2, (x, y) => px(x, y, C.halo));
  disc(cx, cy, r, (x, y, dx, dy) => px(x, y, (dx + 1.6) ** 2 + (dy + 1.6) ** 2 > (r - 0.2) ** 2 + r * 0.6 ? C.moonSh : C.moon));
  [[-0.45, -0.3], [0.1, 0.25], [-0.25, 0.5], [0.35, -0.45]].forEach(([a, b], i) => { const x = cx + Math.round(a * r), y = cy + Math.round(b * r); px(x, y, C.moonSh); if (i < 2 && r > 5) px(x + 1, y, C.moonSh); });
}
function sun(cx, cy, r, C) {
  disc(cx, cy, r + 5, (x, y) => { if (dth(x, y, 0.5)) px(x, y, C.halo); });
  disc(cx, cy, r + 3, (x, y) => px(x, y, C.halo));
  disc(cx, cy, r, (x, y, dx, dy) => px(x, y, dx * dx + dy * dy <= (r - 1.5) ** 2 ? C.sunHi : C.sun));
}
/** a flat-bottomed cumulus built from overlapping discs; cols = [shade, body, lit] */
function cumulus(r, x0, base, w, cols) {
  const n = Math.max(3, Math.round(w / 4)), cs = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), env = Math.sin(Math.PI * (0.1 + 0.8 * t)) ** 1.2;
    const rad = Math.max(1.5, (w / 6.5) * env * (0.7 + 0.6 * r()));
    cs.push([x0 + t * w, base - rad * 0.6, rad]);
  }
  const ins = (x, y) => y <= base && cs.some(([cx, cy, rd]) => (x - cx) ** 2 + (y - cy) ** 2 <= rd * rd);
  for (let y = base - Math.ceil(w / 2.5); y <= base; y++) for (let x = x0 - 6; x <= x0 + w + 6; x++) {
    if (!ins(x, y)) continue;
    let c = cols[1];
    if (!ins(x, y - 1) || !ins(x - 1, y - 1) || (!ins(x - 2, y - 1) && !ins(x, y - 2))) c = cols[2];
    if (y === base || (y === base - 1 && ins(x - 2, y - 3) && ins(x + 1, y - 1) && x % 5 !== 0)) c = cols[0];
    px(x, y, c);
  }
}
/** a long thin cloud bar (night skies, haze) */
function stratus(x, y, len, c, c2) {
  hl(x + Math.round(len * 0.18), y - 1, Math.round(len * 0.5), c2 || c);
  hl(x, y, len, c);
  hl(x + Math.round(len * 0.3), y + 1, Math.round(len * 0.55), c);
}
/** angular mountain range from alternating valleys and peaks; returns the top line */
function mountains(r, o) {
  const pts = []; let x = X0 - 30, up = r() < 0.5;
  while (x < W + 60) { pts.push([x, up ? lerp(o.hMin, o.hMax, r()) : o.hMin * (0.1 + 0.45 * r())]); x += lerp(o.stepMin, o.stepMax, r()); up = !up; }
  const q = [];
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; q.push(a, [lerp(a[0], b[0], 0.35 + 0.3 * r()), lerp(a[1], b[1], 0.5) + (r() - 0.5) * Math.abs(a[1] - b[1]) * 0.55]); }
  q.push(pts[pts.length - 1]);
  const top = [], rise = [];
  const amp = o.amp || (() => 1);
  for (let xx = X0 - 8; xx < W + 8; xx++) {
    let i = 0; while (i < q.length - 2 && q[i + 1][0] <= xx) i++;
    const a = q[i], b = q[i + 1], t = (xx - a[0]) / (b[0] - a[0]);
    top[xx] = Math.round(o.base - lerp(a[1], b[1], t) * amp(xx));
    let j = 0; while (j < pts.length - 2 && pts[j + 1][0] <= xx) j++;
    rise[xx] = pts[j + 1][1] > pts[j][1];
  }
  for (let xx = X0; xx < W; xx++) for (let y = Math.max(0, top[xx]); y < (o.y1 || H); y++) {
    let c = o.col;
    if (o.lit) { let ex = xx, ey = y; while (ey > top[Math.round(ex)] && ex > X0 - 7) { ey--; ex -= 0.55; } c = rise[Math.round(ex)] ? o.lit : o.col; }
    if (o.rim && y === top[xx] && top[xx - 1] >= top[xx] && rise[xx]) c = o.rim;
    px(xx, y, c);
  }
  return top;
}
/** soft hill line from value noise */
function hills(r, o) {
  const n1 = noise(r), n2 = noise(r), top = [];
  for (let x = X0 - 8; x < W + 8; x++) top[x] = Math.round(o.base - o.amp * (0.7 * n1(x * o.f) + 0.3 * n2(x * o.f * 2.7)) + (o.tilt ? o.tilt(x) : 0));
  return top;
}
function fill(top, c, y1 = H, x0 = X0, x1 = W) { for (let x = x0; x < x1; x++) for (let y = Math.max(0, top[x]); y < y1; y++) px(x, y, c); }
/** a row of pine silhouettes standing on a top line */
function pines(r, top, o) {
  let x = o.x0 ?? X0 - 2;
  while (x < (o.x1 ?? W + 2)) {
    const h = Math.round(lerp(o.hMin, o.hMax, r())), hw = Math.max(1, Math.round(h / 3.2)), by = top[Math.round(x)] + 1;
    for (let j = 0; j < h; j++) { const half = Math.min(hw, Math.floor((j * hw) / h + (j % 3 === 2 ? 1 : 0))); hl(x - half, by - h + j, 2 * half + 1, o.col); if (o.lit && half > 0 && j % 3 !== 0) px(x - half, by - h + j, o.lit); }
    x += Math.round(lerp(o.gapMin, o.gapMax, r()));
  }
}
const TRAINER = ['..ccc..', '.ccccc.', '.hhhhh.', '..sss..', '.tbbbt.', 'stbBbts', 'stbbbts', '.tbbbt.', '.ppppp.', '.pp.pp.', '.pp.pp.', '.oo.oo.'];
function trainer(x, feet, C) {
  hl(x - 1, feet + 1, 9, C.shadow); hl(x + 1, feet + 2, 5, C.shadow);
  sprO(x, feet - 11, TRAINER, { c: C.accent, h: C.tHair, s: C.tSkin, t: C.tShirt, b: C.tBag, B: C.tBagHi, p: C.tPants, o: C.tShoe }, C.ol);
}
function flag(x, yTop, hgt, C) {
  vl(x, yTop, hgt, C.ol); px(x, yTop - 1, C.ol);
  frames(2, 1.4, (f) => spr(x + 1, yTop, f ? ['aaAa.', 'aAaaa', 'aaaa.'] : ['aAaa.', 'aaaAa', '.aaaa'], { a: C.accent, A: C.accentHi }));
}
const DEAD_L = ['......o.....o..', '..o...o....o...', '...o..o...o..o.', '....o.oo..o.o..', '.....ooo.oo.o..', 'o.....oo.ooo...', '.oo...ooooo....', '...oo..ooo.....', '.....ooooo.....', '.......ooo.....', '.......oo......', '.......ooo.....', '.......ooo.....', '......oooo.....', '......ooooo....'];
const DEAD_S = ['...o...o.', '.o..o.o..', '..o.oo...', '...ooo.o.', '....oooo.', '....oo...', '....oo...', '...ooo...', '...oooo..'];
/** short strokes scattered on a surface, never touching each other */
function strokes(r, o) {
  const done = [];
  for (let i = 0; i < o.n * 6 && done.length < o.n; i++) {
    const y = Math.round(lerp(o.y0, o.y1, r())), t = (y - o.y0) / Math.max(1, o.y1 - o.y0), len = Math.round(lerp(o.l0, o.l1, t) * (0.6 + 0.8 * r())), x = Math.round(lerp(o.x0, o.x1, r()));
    if (o.ok && !(o.ok(x, y) && o.ok(x + len, y))) continue;
    if (done.some((d) => Math.abs(d[1] - y) < 2 && x < d[0] + d[2] + 4 && d[0] < x + len + 4)) continue;
    done.push([x, y, len]); hl(x, y, len, o.c); if (o.c2) hl(x + 1, y + 1, Math.max(1, len - 1), o.c2);
  }
}
/** lens-shaped mist bars that drift a few pixels */
function mist(r, list, c, c2) {
  list.forEach(([x, y, len], i) => overlay(`px-dr${i % 2 ? ' px-dr2' : ''}`, () => {
    hl(x + Math.round(len * 0.3), y - 1, Math.round(len * 0.4), c2 || c);
    hl(x + 3, y, len - 6, c); hl(x, y, 2, c); hl(x + len - 2, y, 2, c);
  }));
}

// ------------------------------------------------------------------------------------------------ palettes
const SKIN = { n: { tSkin: '#b98a6c', tHair: '#1a1418', tPants: '#232844', tShoe: '#120f14', tBag: '#4a3038', tBagHi: '#6e4a44' }, d: { tSkin: '#e7b58c', tHair: '#3a2a26', tPants: '#3b4468', tShoe: '#2a2026', tBag: '#7a4c3c', tBagHi: '#a87850' } };
const PAL = {
  volcano: {
    night: { ...SKIN.n, sky: ['#0d0812', '#150b17', '#200f1b', '#30141d', '#451b1f', '#5c2520'], st0: '#4a3440', st1: '#8a6e6e', st2: '#e0c2a0', moon: '#e2bd92', moonSh: '#b98d6c', halo: '#2a1320',
      far: '#34161f', farRim: '#4a1f22', mid: '#1f0f18', midRim: '#3a171c', cone: ['#150b13', '#20111a', '#301c26', '#463039'], coneG: ['#3a1418', '#5a1f1c', '#7e3220', '#a85028'],
      g: ['#160c14', '#251522', '#36222c', '#4c3238'], gG: ['#3c1517', '#5c211b', '#84361f', '#b05a2a'], fg: '#0a0509', fgRim: '#8a3a22',
      lava: ['#a02620', '#e0552a', '#f8983a', '#ffe08a'], smoke: ['#190e16', '#261620', '#38232c'], smokeG: ['#5a2420', '#8a3e26'], cloud: '#1c0d18', cloud2: '#28121c',
      accent: '#e8774d', accentHi: '#f6b17a', ol: '#0a0509', shadow: '#140b12', tShirt: '#6f8fc8', trunk: '#0e070c' },
    day: { ...SKIN.d, sky: ['#6494c2', '#82acd0', '#a6c3d6', '#c9d3d0', '#e6d6bd', '#f2cf9f'], sun: '#fff0c2', sunHi: '#fffbe6', halo: '#f7e2b8',
      far: '#8f8eb2', farLit: '#aaa7c2', mid: '#5f5884', midLit: '#7a7198', cone: ['#3c3050', '#544463', '#786276', '#a0888c'], coneG: ['#6e3840', '#8c4c44', '#b4684e', '#d48e62'],
      g: ['#463a50', '#655362', '#867072', '#a89088'], gG: ['#7a4448', '#9c5c4c', '#bc7856', '#dc9c6a'], fg: '#2e2440', fgRim: '#655362',
      lava: ['#b03028', '#e8602c', '#fa9e3c', '#ffe490'], smoke: ['#8a7f92', '#b0a5b0', '#d8cfd2'], smokeG: ['#c48e7c', '#e0aa86'], cloud: ['#b9c4d6', '#e6e8e6', '#fbf7ea'],
      accent: '#e8774d', accentHi: '#f8c08a', ol: '#2a2036', shadow: '#463a50', tShirt: '#4f7fd0', trunk: '#2e2440' },
  },
  coast: {
    night: { ...SKIN.n, sky: ['#090d20', '#0d142c', '#121e3a', '#182a4a', '#22395c', '#2f4c6c'], st0: '#3a4a70', st1: '#8fa3c8', st2: '#f2efd8', moon: '#f2ecd0', moonSh: '#c2c2b8', halo: '#16264a',
      cloud: '#16223e', cloud2: '#22345a', far: '#182846', farRim: '#223658', sea: ['#0b1730', '#10203e', '#172c4e', '#22405f'], seaHi: '#3a6084', glit: '#d8e2d4', glit2: '#7fa0b4', foam: '#9fc0cc', shal: '#1c3a56',
      sand: ['#3d3a4a', '#55506a', '#6c6878'], sandW: '#2c2e44', cl: ['#141a2e', '#1f2740', '#2e3956', '#44516e'], gr: ['#12302e', '#1b4438', '#2c6048'],
      lhW: ['#6a7694', '#9aa6be', '#d2d8de'], lhR: ['#5a2030', '#8a2e38', '#b84844'], lhDk: '#0c1020', lamp: '#ffe9a0', lampHi: '#fffbe0', beam: '#1c2c50', beam2: '#5a7698', roof: '#3a2030', wood: ['#2a1c24', '#42282c', '#5e3c34'],
      rock: ['#0e1426', '#1a2238', '#2a3550'], warm: null, accent: '#6fa8d8', accentHi: '#b8dcf4', ol: '#070a16', shadow: '#2c2e44', tShirt: '#d8a24a', rain: '#36507a', boat: '#0c1020' },
    day: { ...SKIN.d, sky: ['#4f9ad8', '#6eb0e2', '#90c6ea', '#b4d9f0', '#d4e9f2', '#eaf3ee'], sun: '#fff3b8', sunHi: '#fffce6', halo: '#e4f0e0',
      cloud: ['#a9c4e2', '#e4eef6', '#ffffff'], far: '#8fb6d4', farLit: '#a6c8dc', sea: ['#2a68b0', '#3484c4', '#4fa2d2', '#86c8e2'], seaHi: '#bfe6f0', glit: '#ffffff', glit2: '#d4f0f6', foam: '#ffffff', shal: '#5cc0c8',
      sand: ['#c8a674', '#e6cf98', '#f6e8b8'], sandW: '#b89a78', cl: ['#5c4c58', '#8a7468', '#b89c80', '#dcc4a0'], gr: ['#3f7e4e', '#5ea554', '#92cc68'],
      lhW: ['#b4b8d0', '#e6e4e0', '#ffffff'], lhR: ['#96302e', '#cc463a', '#ea6e52'], lhDk: '#3a3448', lamp: '#bfe2ee', lampHi: '#ffffff', roof: '#8a3c36', wood: ['#5a3c34', '#8a5c40', '#b88654'],
      rock: ['#4a4254', '#75686a', '#a08c80'], accent: '#3f86c8', accentHi: '#a8d4f2', ol: '#2c2838', shadow: '#b89a78', tShirt: '#e8a23a', rain: '#b4d9f0', boat: '#4a4254' },
  },
  hollow: {
    night: { ...SKIN.n, sky: ['#0a0c1a', '#0e1224', '#131a30', '#18253c', '#1f3348', '#284452'], st0: '#34406a', st1: '#7f92b8', st2: '#e6eef0', moon: '#e8f0ee', moonSh: '#b4c4cc', halo: '#17243c',
      cloud: '#141c34', cloud2: '#1f2c48', far: '#1c3246', far2: '#152838', fogA: '#2c4a5a', fogB: '#3a5c68', mid: '#0f1c2a',
      gr: ['#0c1820', '#12242a', '#1a3436', '#2a4c48'], path: ['#28384a', '#3a4c5c', '#52667a'], st: ['#161c2c', '#252e42', '#3a465c', '#58687c'], stG: ['#1c3a44', '#2c5660', '#48807e', '#74b0a4'],
      wisp: ['#3a8a8a', '#7fd4c8', '#e6fff6'], fg: '#06080f', fgRim: '#1c3246', trunk: '#080a14', iron: '#0a0e1a', dark: '#05060c',
      accent: '#9fd0cb', accentHi: '#e0f6f0', ol: '#05060c', shadow: '#0c1820', tShirt: '#b87ab0', mist: '#2c4a5a', mist2: '#3a5c68' },
    day: { ...SKIN.d, sky: ['#9aa8ba', '#aeb9c6', '#c2cad0', '#d4d8d6', '#e2e2d6', '#ece6d2'], sun: '#f8f4e2', sunHi: '#ffffff', halo: '#dcdcd4',
      cloud: ['#8e9cb0', '#b4bec8', '#d0d6d8'], far: '#a2b2b6', far2: '#84989c', fogA: '#dcdfd6', fogB: '#ecebdf', mid: '#5e7678',
      gr: ['#4a5a50', '#62744e', '#84944e', '#aab85e'], path: ['#9a8a70', '#c0ae8a', '#dcccaa'], st: ['#4e4e5e', '#747482', '#9c9ca0', '#c8c6bc'], stG: ['#4e4e5e', '#747482', '#9c9ca0', '#c8c6bc'],
      wisp: ['#4fa29a', '#9fdcd0', '#f0fff8'], fg: '#2a3038', fgRim: '#4a5a50', trunk: '#3a3038', iron: '#2c2c38', dark: '#22222c',
      accent: '#4f9a94', accentHi: '#bfe7e2', ol: '#22222c', shadow: '#4a5a50', tShirt: '#b4609c', mist: '#a9b88c', mist2: '#c4ccb0' },
  },
  quarry: {
    night: { ...SKIN.n, sky: ['#0b0d1c', '#101328', '#181a34', '#24213e', '#342944', '#463248'], st0: '#3a3a62', st1: '#8c88ac', st2: '#f2e6cc', moon: '#f0e2c0', moonSh: '#c2b09a', halo: '#1c1c3a',
      cloud: '#181a34', cloud2: '#28254a', far: '#2a2440', farRim: '#3a2c48', mid: '#1c1830', midRim: '#2c2440',
      rk: ['#120f20', '#1e1a30', '#2e2840', '#463c52', '#62546a'], rkG: ['#241828', '#3a2632', '#553a3c', '#7c5846', '#a88054'], fl: ['#1a1628', '#2a2440', '#3a3250', '#4e4462'], flG: ['#2c2030', '#44303c', '#5e4642', '#82644c'],
      wd: ['#1c1420', '#34222a', '#503430', '#6e4c3c'], wdG: ['#2c1c24', '#4a2c2a', '#6e4430', '#9a683c'], mt: ['#161a2c', '#2a3048', '#4a546c'], lamp: '#ffd27a', lampHi: '#fff4c8', dark: '#07060e', fg: '#0a0814', fgRim: '#2e2840',
      accent: '#e1b05a', accentHi: '#fbe6a4', red: '#b84a40', ol: '#07060e', shadow: '#1a1628', tShirt: '#5fa890', mist: '#463c5a', mist2: '#4e4462' },
    day: { ...SKIN.d, sky: ['#5aa6dc', '#7cbce6', '#a2d0ea', '#c8e0e6', '#e6e6d2', '#f4e2ba'], sun: '#fff2b4', sunHi: '#fffbe2', halo: '#f0ecc8',
      cloud: ['#b0c8de', '#e8eef0', '#ffffff'], far: '#c8a8a0', farLit: '#deb8a6', mid: '#b07c66', midLit: '#cc9872',
      rk: ['#5c3440', '#8a5044', '#b87a4c', '#dca462', '#f4cc88'], rkG: ['#5c3440', '#8a5044', '#b87a4c', '#dca462', '#f4cc88'], fl: ['#a87a54', '#c89c66', '#e2bc84', '#f2d8a4'], flG: ['#a87a54', '#c89c66', '#e2bc84', '#f2d8a4'],
      wd: ['#4a2c30', '#6e4434', '#96643e', '#bc8a52'], wdG: ['#4a2c30', '#6e4434', '#96643e', '#bc8a52'], mt: ['#4a4c5e', '#747a8a', '#a8b0b8'], lamp: '#f6e6b0', lampHi: '#ffffff', dark: '#33202c', fg: '#4a2c30', fgRim: '#8a5044',
      accent: '#d8962e', accentHi: '#fbdc8a', red: '#c8483a', ol: '#33202c', shadow: '#a87a54', tShirt: '#3f9a84', mist: '#ecd09c', mist2: '#f2d8a4' },
  },
  meadow: {
    night: { ...SKIN.n, sky: ['#090e1e', '#0d162a', '#122038', '#182d46', '#1f3c52', '#2a4e5c'], st0: '#34466a', st1: '#8498b8', st2: '#f0f0d8', moon: '#f0ecd0', moonSh: '#c0c2b4', halo: '#17284a',
      cloud: '#141f38', cloud2: '#20304e', far: '#1c3350', farRim: '#284460', hill: '#11283a', hillLit: '#183648',
      gr: ['#0b1c22', '#11302e', '#184238', '#266044'], tr: ['#0a1a20', '#0f2c2a', '#1a4636'], water: ['#0e2038', '#183656', '#2a5676', '#8fbcd0'], path: ['#28343e', '#3c4a50'],
      st: ['#1a2236', '#2a364e', '#42526a', '#617388'], roof: ['#3a2030', '#5a2c36'], wood: ['#1e1620', '#34242a', '#4c3632'], sail: ['#8c98ac', '#5c6a84'], lamp: '#ffe08a', fly: '#dcf28a', fg: '#060e14', white: '#aab8c8',
      accent: '#7fd08a', accentHi: '#c8f2b8', ol: '#060a12', shadow: '#11302e', tShirt: '#d89a4a' },
    day: { ...SKIN.d, sky: ['#54a4e0', '#74b8e8', '#98ccee', '#bcdff2', '#d8eeee', '#ecf5e0'], sun: '#fff2b4', sunHi: '#fffce6', halo: '#e6f2dc',
      cloud: ['#a8c6e4', '#e6f0f6', '#ffffff'], far: '#86a4cc', farLit: '#b0c6e0', hill: '#4a8a5c', hillLit: '#62a466',
      gr: ['#2f7446', '#4c9c4e', '#78c258', '#aede6c'], tr: ['#2a6644', '#44924c', '#74bc58'], water: ['#2c70b8', '#4496d4', '#78c0e6', '#e0f4fa'], path: ['#b89a6c', '#dcc490'],
      st: ['#6c6672', '#968e8e', '#c2baaa', '#e8e0ca'], roof: ['#8a3a34', '#b8503e'], wood: ['#4a3430', '#74503a', '#a07848'], sail: ['#f4eeda', '#cac2b2'], lamp: '#5a6478', fly: '#ffffff', fg: '#23583e', white: '#ffffff',
      accent: '#e8607a', accentHi: '#ffd0d8', ol: '#26303a', shadow: '#4c9c4e', tShirt: '#e8a23a' },
  },
};

// ------------------------------------------------------------------------------------------------ volcano
function volcano(r, p, C, night) {
  const hz = 56, cx = 298, py = 16, by = 60;
  sky(C.sky, hz + 2);
  const mx = 176 + Math.round(r() * 18), my = 13 + Math.round(r() * 5);
  if (night) { stars(r, C, 40, mx, my); moon(mx, my, 5, C); for (let i = 0; i < 5; i++) stratus(X0 + Math.round(r() * (330 - X0)), 22 + i * 6 + Math.round(r() * 3), 22 + Math.round(r() * 30), C.cloud, i % 2 ? C.cloud2 : null); }
  else { sun(mx, my, 5, C); for (let i = 0; i < 3; i++) cumulus(r, 150 + i * 62 + Math.round(r() * 20) - (i === 2 ? 150 : 0), 24 + Math.round(r() * 14), 16 + Math.round(r() * 14), C.cloud); }
  mountains(r, { base: hz + 1, hMin: 7, hMax: 17, stepMin: 16, stepMax: 30, col: C.far, lit: C.farLit, rim: C.farRim });

  // smoke plume: rises from the crater and leans out of the frame to the upper right
  const puffs = []; const lean = 0.9 + r() * 0.5;
  for (let i = 0; i < 9; i++) puffs.push([cx + 1 + Math.round(i * i * 0.55 * lean + i * 2.2), py - 2 - Math.round(i * 3.6 - i * i * 0.12), 2.6 + i * 1.05 + r()]);
  const inP = (x, y, k = 0) => puffs.some(([a, b, rd]) => (x - a) ** 2 + (y - b) ** 2 <= (rd + k) ** 2);
  for (let y = -2; y < py + 2; y++) for (let x = cx - 8; x < W + 2; x++) {
    if (!inP(x, y)) continue;
    let c = C.smoke[1];
    if (!inP(x - 1, y - 1) || !inP(x - 2, y - 1) || !inP(x, y - 2)) c = C.smoke[2];
    else if (!inP(x + 1, y + 1) || !inP(x + 2, y + 2) || !inP(x, y + 3)) c = C.smoke[0];
    const dg = (x - cx) ** 2 + (y - py) ** 2;
    if (dg < 150 && (!inP(x, y + 2) || !inP(x - 1, y + 3))) c = dg < 60 ? C.smokeG[1] : C.smokeG[0];
    px(x, y, c);
  }

  // the cone: concave flanks, a notched rim, a ridge that splits light from shadow, rills down both sides
  const wob = noise(r), eL = [], eR = [];
  for (let y = py; y <= by; y++) {
    const t = (y - py) / (by - py);
    eL[y] = Math.round(cx - 6 - 74 * t ** 1.5 - (wob(y * 0.21) - 0.5) * 3 * t);
    eR[y] = Math.round(cx + 6 + 66 * t ** 1.55 + (wob(40 + y * 0.21) - 0.5) * 3 * t);
    const split = cx + 2 + Math.round((y - py) * 0.22 + [0, 1, 1, 2, 1, 0, -1, 0][Math.floor(y / 3) % 8]);
    for (let x = eL[y]; x <= eR[y]; x++) px(x, y, x < split ? C.cone[2] : C.cone[1]);
    px(eL[y], y, C.cone[3]);
  }
  hl(cx + 3, py - 1, 4, C.cone[1]); px(cx + 3, py - 1, C.cone[2]); hl(cx - 6, py, 3, C.cone[3]);
  [[0.78, 8, 0], [0.52, 4, 5], [0.27, 11, 2]].forEach(([k, y0, ph]) => { for (let y = py + y0; y <= by; y++) { if ((y + ph) % 14 > 10) continue; px(Math.round(cx - (cx - eL[y]) * k), y, C.cone[1]); } });
  [[0.3, 5, 3], [0.55, 8, 0], [0.8, 4, 6]].forEach(([k, y0, ph]) => { for (let y = py + y0; y <= by; y++) { if ((y + ph) % 14 > 10) continue; px(Math.round(cx + (eR[y] - cx) * k), y, C.cone[0]); } });
  pool(cx, py + 2, night ? 14 : 7, night ? 10 : 4, [[C.cone, C.coneG]]);
  box(cx - 2, py, 5, 3, C.lava[1]); hl(cx - 1, py, 3, C.lava[3]); hl(cx - 1, py + 1, 3, C.lava[2]);

  // low basalt ridge in front of the cone's foot – it opens where the lava comes through
  const river = rowsOf([[cx, py + 2], [cx - 3, 24], [cx - 9, 32], [cx - 12, 39], [cx - 20, 46], [cx - 32, 52], [cx - 46, 57], [cx - 60, 62], [cx - 70, 68], [cx - 86, 75], [cx - 100, 84], [cx - 108, 90]]);
  const rw = (y) => (y < 30 ? 1 : y < 44 ? 2 : y < 56 ? 3 : 3 + (y - 56) * 0.62);
  mountains(r, { base: hz + 3, hMin: 3, hMax: 8, stepMin: 12, stepMax: 24, col: C.mid, lit: C.midLit, rim: C.midRim, amp: (x) => 0.15 + 0.85 * sstep((Math.abs(x - (cx - 40)) - 10) / 40) });

  // the plain
  const gn = noise(r), gtop = [];
  for (let x = X0 - 8; x < W + 8; x++) gtop[x] = Math.round(hz + 1 + gn(x * 0.05) * 2);
  fill(gtop, C.g[1]);
  for (let x = X0; x < W; x++) px(x, gtop[x], C.g[2]);
  strokes(r, { n: Math.round(24 * SPAN), x0: X0, x1: W, y0: hz + 4, y1: H - 2, l0: 4, l1: 12, c: C.g[2], c2: C.g[0] });

  // the lava: source in the crater notch, down the flank, across the plain, out of the frame at the bottom
  const span = (y) => { const c = river[y], c2 = river[Math.min(89, y + 1)] ?? c, w = rw(y); const a = Math.min(c, c2), b = Math.max(c, c2); return [Math.round(a - w / 2), Math.round(a - w / 2) + Math.max(Math.round(w), Math.round(b - a + w)) - 1]; };
  const glow = zip([...C.cone, ...C.g, C.mid, C.far], [...C.coneG, ...C.gG, C.gG[0], C.coneG[0]]);
  for (let y = py + 3; y < H; y++) { const [a, b] = span(y), w = b - a + 1; const reach = night ? (y < 46 ? 1 : 3 + w * 0.4) : y < 46 ? 0 : 1 + w * 0.12; relight(Math.round((a + b) / 2), y, Math.round(w / 2 + reach), 1, glow); }
  for (let y = py + 3; y < H; y++) {
    const [a, b] = span(y), w = b - a + 1;
    for (let x = a; x <= b; x++) { const d = Math.min(x - a, b - x); px(x, y, w <= 2 ? C.lava[2] : w <= 4 ? (d === 0 ? C.lava[1] : C.lava[2]) : d === 0 ? C.lava[0] : d <= 1 + w * 0.08 ? C.lava[1] : C.lava[2]); }
    if (w > 4) { px(a - 1, y, C.g[0]); px(b + 1, y, C.g[0]); }
  }
  // flow: bright streaks and dark crust rafts that travel downstream
  frames(4, 2.4, (f) => {
    for (let k = 0; k < 18; k++) {
      const u = ((k * 0.61803) % 1) * 0.7 - 0.35, tt = ((k / 18 + f / 4 / 3) * 3) % 1, y = Math.round(py + 4 + (H + 4 - py) * tt ** 1.5);
      if (y >= H) continue; const [a, b] = span(y), w = b - a + 1, x = Math.round((a + b) / 2 + u * w);
      if (w <= 2) { if (k % 3 === 0) px(x, y, C.lava[3]); continue; }
      const len = Math.max(1, Math.round(w / 5)); const c = k % 4 === 3 && w > 6 ? C.lava[0] : C.lava[3];
      for (let j = 0; j < len; j++) { const yy = y + j; if (yy >= H) break; const [a2, b2] = span(yy); const xx = Math.round((a2 + b2) / 2 + u * (b2 - a2 + 1)); px(xx, yy, c); if (c === C.lava[0] && w > 9) px(xx + 1, yy, c); }
    }
  });

  // mid-ground: spires and charred trees standing on the plain
  const spire = (x, base, w, h) => { for (let j = 0; j < h; j++) { const ww = Math.max(1, Math.round((w * (j + 1)) / h + (j % 3 === 1 ? 1 : 0))); const x0 = x - Math.floor(ww * 0.4); for (let i = 0; i < ww; i++) px(x0 + i, base - h + j, i === 0 ? C.g[3] : i < ww * 0.45 ? C.g[2] : C.g[0]); } hl(x - Math.floor(w * 0.4) - 1, base, w + 3, C.g[0]); };
  spire(232 + Math.round(r() * 10), 60, 4, 6); spire(350 + Math.round(r() * 8), 64, 6, 10); spire(336, 63, 3, 5);
  spr(254 + Math.round(r() * 6), 50, DEAD_S, { o: C.trunk }, r() < 0.5);
  spr(322, 49, DEAD_L, { o: C.trunk }, true);

  // foreground frame: dark rock, rim-lit by the lava
  const fn1 = noise(r), fgl = [], fgr = [];
  for (let x = X0; x < W; x++) { fgl[x] = Math.round(77 + (Math.max(-60, x) / 150) * 6 - fn1(x * 0.09) * 5 + (x > 150 ? (x - 150) * 0.8 : 0)); fgr[x] = Math.round(86 - sstep((x - 300) / 70) * 22 - fn1(60 + x * 0.12) * 4); }
  for (let x = X0; x < W; x++) { const t = Math.min(fgl[x], fgr[x]); for (let y = t; y < H; y++) px(x, y, C.fg); if (t < H && ((x < 190 && fgl[x + 1] >= fgl[x]) || (x > 250 && fgr[x - 1] >= fgr[x]))) px(x, t, C.fgRim); }
  return { ground: (x) => gtop[x] + 12, range: [180, 196], embers: () => { const y = 58 + Math.floor(r() * 24); const [a, b] = span(y); return [Math.round(lerp(a, b, r())), y]; }, crater: [cx, py] };
}

// ------------------------------------------------------------------------------------------------ coast
function coast(r, p, C, night) {
  const hz = 48;
  sky(C.sky, hz + 1);
  const mx = 174 + Math.round(r() * 22), my = 12 + Math.round(r() * 6);
  if (night) { stars(r, C, 42, mx, my); for (let i = 0; i < 5; i++) stratus(X0 + Math.round(r() * (300 - X0)), 24 + i * 6 + Math.round(r() * 3), 26 + Math.round(r() * 34), C.cloud, i % 2 ? C.cloud2 : null); moon(mx, my, 5, C); }
  else { sun(mx, my, 5, C); [[-74, 24, 22], [28, 30, 26], [118, 20, 20], [214, 32, 24], [262, 15, 16], [350, 30, 22]].forEach(([x, y, w]) => cumulus(r, x + Math.round(r() * 16) - 8, y + Math.round(r() * 5), w + Math.round(r() * 8), C.cloud)); }

  // far islands: whole shapes sitting on the horizon
  const isl = (x0, w, h) => { const nn = noise(r); for (let i = 0; i < w; i++) { const t = i / (w - 1), e = Math.sin(Math.PI * t) ** 0.7, hh = Math.round(h * e * (0.55 + 0.6 * nn(i * 0.16))); for (let j = 0; j < hh; j++) px(x0 + i, hz - 1 - j, j === hh - 1 && C.farRim && t < 0.6 ? C.farRim : C.farLit && j >= hh - 2 && t < 0.7 ? C.farLit : C.far); } };
  isl(-86 + Math.round(r() * 20), 44 + Math.round(r() * 16), 5); isl(34 + Math.round(r() * 30), 60 + Math.round(r() * 26), 7); isl(196 + Math.round(r() * 20), 34 + Math.round(r() * 16), 5);

  // the sea, full width: bands, then wavelets that get longer towards the viewer
  for (let y = hz; y < H; y++) { const i = y < hz + 2 ? 3 : y < hz + 8 ? 2 : y < hz + 20 ? 1 : 0; for (let x = X0; x < W; x++) px(x, y, C.sea[i]); }
  [[hz + 2, 3, 2], [hz + 8, 2, 1], [hz + 20, 1, 0]].forEach(([y, hi, lo]) => { let x = X0 - Math.floor(r() * 6); while (x < W) { const l = 3 + Math.floor(r() * 8); hl(x, y - 1, l, C.sea[lo]); x += l + 2 + Math.floor(r() * 7); const l2 = 3 + Math.floor(r() * 8); hl(x, y, l2, C.sea[hi]); x += l2 + 1 + Math.floor(r() * 5); } });
  strokes(r, { n: Math.round(30 * SPAN), x0: X0, x1: W, y0: hz + 3, y1: hz + 19, l0: 3, l1: 7, c: C.sea[2] });
  strokes(r, { n: Math.round(26 * SPAN), x0: X0, x1: W, y0: hz + 21, y1: H - 2, l0: 6, l1: 12, c: C.sea[1] });
  strokes(r, { n: 10, x0: 150, x1: W, y0: hz + 6, y1: H - 3, l0: 2, l1: 5, c: C.seaHi });
  // light path under the moon / sun
  const glitter = (f, c, n) => { const rr = rng(900 + f * 31 + (p.seed || 0)); for (let i = 0; i < n; i++) { const t = rr() ** 1.6, y = hz + Math.round(t * (H - hz - 1)), hw = 2 + t * 13, x = mx + Math.round((rr() - 0.5) * 2 * hw), l = 1 + Math.round(t * 3 * rr()); if (y < H) hl(x - (l >> 1), y, l + 1, c); } };
  glitter(9, C.glit2, 26); hl(mx - 3, hz, 7, C.glit2);
  frames(3, 2.1, (f) => { glitter(f, C.glit, 14); hl(mx - 1 - (f % 2), hz, 3 + (f % 2) * 2, C.glit); });

  // a distant sail
  const bx = 232 + Math.round(r() * 22); spr(bx, hz - 5, ['..a..', '..aa.', '.aaa.', '.aaaa', 'bbbbb'], { a: night ? C.far : C.cloud[2], b: C.boat });

  // the headland: lit flank, strata, grass cap – runs out of the frame on the right
  const cn = noise(r), ctop = [];
  for (let x = 250; x < W + 8; x++) { const t = (x - 262) / 15; ctop[x] = t < 0 ? 99 : t < 1 ? Math.round(61 - 21 * t ** 0.7) - (Math.floor(t * 5) % 2) : 40 - Math.round(cn(x * 0.07) * 2.4) + (x > 356 ? Math.round((x - 356) * 0.12) : 0); }
  const flank = (y) => 271 + Math.round((y - 40) * 0.42);
  for (let x = 262; x < W; x++) for (let y = ctop[x]; y <= 63; y++) px(x, y, x < flank(y) ? C.cl[2] : C.cl[1]);
  for (let x = 262; x < 278; x++) { px(x, ctop[x], C.cl[3]); if (ctop[x - 1] > ctop[x] + 1) vl(x, ctop[x], Math.min(3, ctop[x - 1] - ctop[x]), C.cl[3]); }
  // the front face: a darker foot with a ragged edge, a few cracks, a few light chips under the grass
  const sn = noise(r);
  for (let x = 262; x < W; x++) { const t = 56 + Math.round(sn(300 + x * 0.09) * 5 - (x < 282 ? (282 - x) * 0.25 : 0)); for (let y = Math.max(t, ctop[x] + 3); y <= 63; y++) px(x, y, x < flank(y) ? C.cl[1] : C.cl[0]); }
  let px0 = 284 + Math.round(r() * 4);
  while (px0 < W) {
    const y0 = ctop[px0] + 3 + Math.round(r() * 5), len = 4 + Math.round(r() * 8), jog = 2 + Math.round(r() * 4), dir = r() < 0.5 ? 1 : -1;
    for (let j = 0; j < len && y0 + j < 62; j++) px(px0 + (j > jog ? dir : 0), y0 + j, C.cl[0]);
    px0 += 9 + Math.round(r() * 12);
  }
  for (let i = 0; i < 9; i++) { const x = 282 + Math.round(i * 11 + r() * 6), y = ctop[Math.min(W, x)] + 4 + Math.round(r() * 5); if (get(x, y) === C.cl[1] && get(x + 3, y) === C.cl[1]) hl(x, y, 2 + Math.round(r() * 2), C.cl[2]); }
  for (let x = 275; x < W; x++) { const t = ctop[x]; px(x, t, C.gr[2]); px(x, t + 1, C.gr[1]); const g = sn(200 + x * 0.35); px(x, t + 2, g > 0.35 ? C.gr[0] : null); if (g > 0.66) px(x, t + 3, C.gr[0]); if (g < 0.2 && x % 3 === 0) px(x, t - 1, C.gr[2]); }

  // lighthouse + keeper's house on the plateau
  const lx = 316, lb = ctop[lx] + 1;
  if (night) { // the beam sweeps: long to the left, towards the viewer, out to the right
    const ly = lb - 26;
    const beam = (dir, len) => { for (let i = 4; i < len; i++) { const x = lx + dir * i, hw = 0.5 + i * 0.02, yc = ly - i * 0.1; for (let y = Math.round(yc - hw); y <= Math.round(yc + hw); y++) px(x, y, i < 22 && Math.abs(y - yc) < 1.2 ? C.beam2 : C.beam); } };
    frames(4, 8, (f) => { if (f === 0) beam(-1, 240); if (f === 2) beam(1, 80); if (f === 1 || f === 3) { hl(lx - 6, ly, 13, C.beam2); vl(lx, ly - 4, 9, C.beam2); box(lx - 3, ly - 1, 7, 3, C.beam2); } });
  }
  const house = lx + 12;
  box(house, lb - 6, 14, 6, C.lhW[1]); box(house + 10, lb - 6, 4, 6, C.lhW[0]); hl(house, lb - 6, 14, C.lhW[0]);
  for (let j = 0; j < 4; j++) hl(house - 1 + j, lb - 7 - j, 16 - 2 * j, j === 3 ? C.lhR[1] : C.roof);
  box(house + 10, lb - 12, 2, 3, C.lhW[0]); box(house + 3, lb - 4, 2, 2, night ? C.lamp : C.lhDk); box(house + 7, lb - 4, 2, 4, C.lhDk);
  const th = 23, ty = lb - th;
  for (let y = ty; y < lb; y++) { const hw = 3 + Math.round(((y - ty) / th) * 2.4), red = Math.floor((y - ty) / 5) % 2 === 1, k = red ? C.lhR : C.lhW; for (let x = lx - hw; x <= lx + hw; x++) { const u = (x - (lx - hw)) / (2 * hw); px(x, y, u < 0.22 ? k[2] : u > 0.6 ? k[0] : k[1]); } }
  box(lx - 1, lb - 4, 3, 4, C.lhDk); px(lx - 1, ty + 7, night ? C.lamp : C.lhDk); px(lx + 1, ty + 13, night ? C.lamp : C.lhDk);
  hl(lx - 4, ty, 9, C.lhDk); hl(lx - 5, ty - 1, 11, C.lhDk); px(lx - 5, ty - 2, C.lhDk); px(lx + 5, ty - 2, C.lhDk);
  box(lx - 3, ty - 6, 7, 5, C.lhDk); box(lx - 2, ty - 5, 5, 3, C.lamp); px(lx - 2, ty - 5, C.lampHi); px(lx - 1, ty - 5, C.lampHi); px(lx - 2, ty - 4, C.lampHi);
  hl(lx - 4, ty - 7, 9, C.lhR[0]); hl(lx - 3, ty - 8, 7, C.lhR[1]); hl(lx - 2, ty - 9, 5, C.lhR[1]); px(lx - 2, ty - 9, C.lhR[2]); px(lx - 3, ty - 8, C.lhR[2]); hl(lx - 1, ty - 10, 3, C.lhR[1]); vl(lx, ty - 12, 2, C.lhDk);
  if (night) frames(6, 3, (f) => { if (f === 2 || f === 5) { box(lx - 2, ty - 5, 5, 3, C.lampHi); } });
  for (let x = 281; x < 304; x++) { px(x, ctop[x] - 3, C.wood[1]); if ((x - 281) % 5 === 0) vl(x, ctop[x] - 4, 4, C.wood[2]); }
  flag(house + 18, lb - 15, 15, C);
  [[house + 24, 5], [house + 33, 4], [296, 3]].forEach(([x, w]) => { for (let j = 0; j < 3; j++) { const ww = j === 0 ? w - 2 : w; hl(x - (ww >> 1), ctop[x] - 3 + j, ww, j === 0 ? C.gr[2] : C.gr[1]); } px(x + (w >> 1) - 1, ctop[x] - 1, C.gr[0]); });

  // the beach: from the bottom edge up to the cliff's foot; wet sand and a foam line follow the shore
  const shore = (y) => 262 - 104 * Math.max(0, (y - 60) / 24) ** 0.72;
  const bn = noise(r);
  for (let y = 60; y < H; y++) { const sx = Math.round(shore(y) + (bn(y * 0.3) - 0.5) * 4); for (let x = sx - 9; x < W; x++) { if (x >= 262 && y < 64) continue; const d = x - sx; if (d < -5) { if (dth(x, y, 0.5)) px(x, y, C.shal); } else if (d < 0) px(x, y, C.shal); else px(x, y, d < 3 ? C.sandW : C.sand[1]); } }
  for (let x = 262; x < W; x++) { const yy = 64 + Math.round(bn(50 + x * 0.1) * 1.4); for (let y = 63; y <= yy; y++) px(x, y, C.cl[0]); }
  strokes(r, { n: 12, x0: 190, x1: W, y0: 67, y1: H - 2, l0: 4, l1: 10, c: C.sand[2], ok: (x, y) => x > shore(y) + 7 });
  strokes(r, { n: 5, x0: 200, x1: W, y0: 68, y1: H - 2, l0: 2, l1: 3, c: C.sand[0], ok: (x, y) => x > shore(y) + 8 });
  frames(2, 2.6, (f) => { for (let y = 60; y < H; y++) { const sx = Math.round(shore(y) + (bn(y * 0.3) - 0.5) * 4) - 1 - f * 2; const g = bn(300 + y * 0.9); if (g > 0.25) { px(sx, y, C.foam); if (g > 0.5) px(sx - 1, y, C.foam); if (f && g > 0.62) px(sx + 2, y, C.foam); } } });
  // rocks at the point, a boat pulled ashore, beach grass
  const rock = (x, y, w, h) => { for (let j = 0; j < h; j++) { const ww = Math.round(w * Math.sin((Math.PI * (j + 1)) / (h + 1.4)) ** 0.6); const x0 = x - (ww >> 1); for (let i = 0; i < ww; i++) px(x0 + i, y - h + j, j === 0 || i === 0 ? C.rock[2] : i > ww * 0.55 || j === h - 1 ? C.rock[0] : C.rock[1]); } };
  rock(254, 62, 8, 5); rock(244, 63, 5, 3); rock(262, 64, 6, 4);
  const sr = 196 + Math.round(r() * 14); rock(sr, 59, 7, 5); rock(sr + 6, 59, 4, 3);
  frames(2, 2.6, (f) => { hl(sr - 5 + f, 59, 5 - f, C.foam); hl(sr + 2, 59, 7 - f * 2, C.foam); hl(241 - f, 63, 4, C.foam); hl(250, 62 + f, 3, C.foam); });
  sprO(300 + Math.round(r() * 16), 70, ['a........a', 'baaaaaaaab', '.bccccccb.', '..bbbbbb..'], { a: C.wood[2], b: C.wood[0], c: C.wood[1] }, C.ol);
  for (let i = 0; i < 6; i++) { const x = 276 + Math.round(i * 17 + r() * 8), y = 66; px(x, y, C.gr[1]); px(x - 1, y - 1, C.gr[1]); px(x + 1, y - 2, C.gr[2]); px(x + 1, y - 1, C.gr[1]); }
  // a buoy with a light
  const ux = 166 + Math.round(r() * 14); box(ux - 1, 62, 3, 2, C.lhR[1]); px(ux - 1, 62, C.lhR[2]); px(ux, 61, C.lhDk); hl(ux - 2, 64, 5, C.sea[2]);
  frames(6, 3.6, (f) => px(ux, 60, f < 2 ? C.lamp : night ? C.lhR[1] : C.lhR[0]));
  if (!night) frames(2, 0.9, (f) => { [[206, 22], [222, 27], [268, 20]].forEach(([x, y], i) => { const g = f ^ (i & 1); spr(x, y, g ? ['o...o', '.o.o.', '..o..'] : ['.....', 'oo.oo', '..o..'], { o: C.lhDk }); }); });
  return { ground: (x) => 76, range: [214, 246] };
}

// ------------------------------------------------------------------------------------------------ hollow
const TOMBS = [['.222.', '23221', '22221', '22211', '22211'], ['..2..', '.222.', '..2..', '..2..', '.221.'], ['.22.', '2321', '2221', '2211'], ['2221.', '.2221', '.2211', '..221']];
function hollow(r, p, C, night) {
  const hz = 52;
  sky(C.sky, hz);
  const mx = 180 + Math.round(r() * 20), my = 15 + Math.round(r() * 4);
  if (night) { stars(r, C, 38, mx, my); moon(mx, my, 8, C); stratus(mx - 16, my + 3, 22, C.cloud2, null); stratus(mx + 4, my - 4, 16, C.cloud2); for (let i = 0; i < 4; i++) stratus(X0 + Math.round(r() * (320 - X0)), 20 + i * 8 + Math.round(r() * 3), 24 + Math.round(r() * 30), C.cloud, C.cloud2); }
  else { sun(mx, my, 5, C); for (let i = 0; i < 6; i++) stratus(X0 + Math.round(r() * (330 - X0)) - 10, 10 + i * 7 + Math.round(r() * 3), 40 + Math.round(r() * 40), C.cloud[2], C.cloud[1]); stratus(mx - 14, my + 2, 30, C.cloud[2], C.cloud[2]); }

  // two forest ridges with fog lying between them
  const t1 = hills(r, { base: 44, amp: 8, f: 0.02 }); fill(t1, C.far); pines(r, t1, { hMin: 3, hMax: 6, gapMin: 2, gapMax: 4, col: C.far });
  for (let y = 43; y < 48; y++) for (let x = X0; x < W; x++) if (y > 44 || dth(x, y, y === 43 ? 0.25 : 0.5)) px(x, y, C.fogA);
  const t2 = hills(r, { base: 52, amp: 9, f: 0.026 }); fill(t2, C.far2); pines(r, t2, { hMin: 5, hMax: 10, gapMin: 3, gapMax: 6, col: C.far2 });
  for (let y = 51; y < 57; y++) for (let x = X0; x < W; x++) if (y > 52 || dth(x, y, y === 51 ? 0.25 : 0.5)) px(x, y, C.fogB);

  // the hill: low on the left, rising to the ruin on the right
  const gn = noise(r), g = [];
  for (let x = X0 - 8; x < W + 8; x++) g[x] = Math.round(67 - 21 * sstep((x - 160) / 150) + (gn(x * 0.06) - 0.5) * 3 + (x > 345 ? (x - 345) * 0.18 : 0));
  fill(g, C.gr[1]);
  for (let x = X0; x < W; x++) { px(x, g[x], C.gr[3]); if (gn(90 + x * 0.4) > 0.45) px(x, g[x] + 1, C.gr[2]); for (let y = g[x] + 9 + Math.round(gn(700 + x * 0.05) * 4); y < H; y++) px(x, y, C.gr[0]); }
  strokes(r, { n: 22, x0: 150, x1: W, y0: 56, y1: H - 3, l0: 2, l1: 4, c: C.gr[2], ok: (x, y) => y > g[x] + 2 && y < g[x] + 9 });

  // the ruin
  const cxr = 322, cb = g[cxr] + 1, S = C.st;
  const wall = (x, y, w, h) => { box(x, y, w, h, S[2]); vl(x, y, h, S[3]); box(x + w - 2, y, 2, h, S[1]); };
  wall(cxr - 2, cb - 13, 26, 14);
  [[0, 3], [4, 6], [9, 2], [13, 5], [19, 3], [22, 1]].forEach(([dx, hh]) => { box(cxr - 2 + dx, cb - 13 - hh, dx === 22 ? 2 : 4, hh, dx === 22 ? S[1] : S[2]); px(cxr - 2 + dx, cb - 13 - hh, S[3]); });
  wall(cxr - 12, cb - 27, 10, 28); hl(cxr - 13, cb - 27, 12, S[3]); [[0, 3], [4, 2], [8, 3]].forEach(([dx, hh]) => { box(cxr - 12 + dx, cb - 27 - hh, 2, hh, S[2]); px(cxr - 12 + dx, cb - 27 - hh, S[3]); });
  box(cxr - 9, cb - 22, 4, 5, C.dark); hl(cxr - 8, cb - 23, 2, C.dark); // belfry opening
  box(cxr - 9, cb - 6, 4, 7, C.dark); hl(cxr - 8, cb - 7, 2, C.dark); // door
  [[6, 0], [15, 0]].forEach(([dx]) => { box(cxr + dx, cb - 9, 3, 5, night ? C.wisp[0] : C.dark); px(cxr + dx + 1, cb - 10, night ? C.wisp[0] : C.dark); if (night) { px(cxr + dx + 1, cb - 8, C.wisp[1]); px(cxr + dx + 1, cb - 7, C.wisp[1]); } });
  for (let i = 0; i < 13; i++) { const x = cxr - 10 + Math.round(r() * 30), y = cb - 3 - Math.round(r() * 20); if (get(x, y) === S[2] && get(x + 1, y) === S[2]) { hl(x, y, 2, S[1]); } }
  for (let x = cxr - 13; x < cxr + 26; x++) { if (gn(400 + x * 0.5) > 0.4) px(x, cb, C.gr[2]); if (gn(400 + x * 0.5) > 0.62) px(x, cb - 1, C.gr[2]); }
  if (night) { frames(6, 5.4, (f) => { if (f === 3) { px(cxr - 8, cb - 20, C.wisp[2]); px(cxr - 6, cb - 20, C.wisp[2]); } }); }

  // the path: from the door down the hill, out of the frame at the bottom
  const path = rowsOf([[cxr - 7, cb], [cxr - 20, cb + 4], [cxr - 44, cb + 8], [cxr - 62, cb + 13], [cxr - 74, cb + 19], [cxr - 92, cb + 26], [cxr - 112, cb + 33], [cxr - 122, cb + 42]]);
  const pw = (y) => 2.5 + (y - cb) * 0.3;
  for (let y = cb + 1; y < H; y++) { if (path[y] == null) continue; const c = path[y], c2 = path[y + 1] ?? c, w = pw(y), a = Math.round(Math.min(c, c2) - w / 2), b = Math.round(Math.max(c, c2) + w / 2); for (let x = a; x <= b; x++) px(x, y, x === a ? C.path[2] : x >= b - 1 ? C.path[0] : C.path[1]); }

  // fence, graves, dead trees
  for (let x = 196; x < 300; x++) { const broken = (x > 228 && x < 240) || (x > 268 && x < 276); if (broken) continue; const y = g[x]; px(x, y - 3, C.iron); if (x % 4 === 0) { vl(x, y - 5, 5, C.iron); } if (x % 16 === 0) { vl(x, y - 6, 6, C.iron); px(x, y - 7, C.iron); } }
  const slots = [[204, 5], [220, 8], [236, 4], [250, 9], [262, 3], [278, 9], [292, 4], [346, 6], [360, 4]];
  slots.forEach(([x, d], i) => { if (r() < 0.25) return; const tb = pick(r, TOMBS), y = g[x] + d; if (Math.abs((path[y] ?? -99) - x) < pw(y) / 2 + 5) return; hl(x - 1, y + 1, tb[0].length + 2, C.gr[0]); spr(x, y - tb.length + 1, tb, { 1: S[1], 2: S[2], 3: S[3] }, r() < 0.4); });
  spr(184 + Math.round(r() * 8), g[190] - 8, DEAD_S, { o: C.trunk }); spr(254 + Math.round(r() * 10), g[262] - 14, DEAD_L, { o: C.trunk }, r() < 0.5);

  // foreground frame: a big dead tree on the right edge, brambles along the bottom
  const fx = 364;
  for (let y = 0; y < H; y++) { const w = 5 + Math.round((y / H) ** 2 * 6 + Math.sin(y * 0.35) * 1); for (let x = fx - (w >> 1) + Math.round(Math.sin(y * 0.09) * 3); x < fx + w + 2; x++) px(x, y, C.fg); px(fx - (w >> 1) + Math.round(Math.sin(y * 0.09) * 3), y, C.fgRim); }
  [[fx - 2, 30, -34, -14], [fx - 2, 46, -22, -5], [fx, 14, -24, -12], [fx - 16, 24, -10, -10], [fx - 20, 20, 6, -12]].forEach(([x0, y0, dx, dy]) => { const n = Math.max(Math.abs(dx), Math.abs(dy)); for (let i = 0; i <= n; i++) { const t = i / n; const x = x0 + dx * t, y = y0 + dy * t + Math.sin(t * 3) * 2; px(x, y, C.fg); if (t < 0.5) px(x, y + 1, C.fg); } });
  const bn = noise(r);
  for (let x = X0; x < W; x++) { const t = Math.round(82 - bn(x * 0.11) * 4 - (x < 150 ? 1 : 0)); for (let y = t; y < H; y++) px(x, y, C.fg); if (bn(500 + x * 0.7) > 0.6) { px(x, t - 1, C.fg); if (bn(700 + x * 0.9) > 0.55) px(x + 1, t - 2, C.fg); } }

  // bats by night, crows by day
  frames(2, 0.8, (f) => { [[cxr - 30, cb - 34], [cxr - 44, cb - 27], [cxr + 8, cb - 30]].forEach(([x, y], i) => { const up = f ^ (i & 1); spr(x + i * 2, y, up ? ['o...o', '.ooo.'] : ['.....', 'ooooo', '..o..'].slice(1), { o: C.dark }); }); });

  // wisps
  const wl = [[230 + Math.round(r() * 10), 44], [286 + Math.round(r() * 8), 36], [342, 30 + Math.round(r() * 6)]];
  frames(2, 2.2, (f) => wl.forEach(([x, y], i) => { const o = (f + i) % 2; spr(x - 1, y - 3 - o, o ? ['.a.', '.b.', 'aba', 'bcb', 'aba'] : ['a..', '.b.', 'aba', 'bcb', 'aba'], { a: C.wisp[0], b: C.wisp[1], c: C.wisp[2] }); if (night && !o) { px(x - 3, y - 1, C.wisp[0]); px(x + 3, y - 1, C.wisp[0]); px(x, y + 3, C.wisp[0]); } }));
  return { ground: (x) => Math.max(g[x] + 6, 70), range: [176, 200] };
}

// ------------------------------------------------------------------------------------------------ quarry
function mesas(r, o) {
  const top = []; for (let x = X0 - 8; x < W + 8; x++) top[x] = o.base;
  let x = X0 - 20 + Math.round(r() * 20);
  while (x < W + 20) {
    const w = Math.round(lerp(o.wMin, o.wMax, r())), h = Math.round(lerp(o.hMin, o.hMax, r()));
    for (let i = 0; i < w; i++) { const e = Math.min(i, w - 1 - i), hh = Math.min(h, Math.floor(e * 1.6) + (e % 3 === 0 ? 0 : 1)); const notch = i > w * 0.6 && i < w * 0.75 ? 1 : 0; const xx = x + i; if (xx >= X0 - 8 && xx < W + 8) top[xx] = Math.min(top[xx], o.base - Math.max(0, hh - notch)); }
    x += w + Math.round(lerp(o.gMin, o.gMax, r()));
  }
  for (let xx = X0; xx < W; xx++) for (let y = top[xx]; y < o.y1; y++) px(xx, y, o.lit && (top[xx - 1] > top[xx] || top[xx - 2] > top[xx] || (y === top[xx])) ? o.lit : o.col);
  return top;
}
function quarry(r, p, C, night) {
  const hz = 54, floor = 64;
  sky(C.sky, hz);
  const mx = 172 + Math.round(r() * 20), my = 12 + Math.round(r() * 5);
  if (night) { stars(r, C, 40, mx, my); moon(mx, my, 5, C); for (let i = 0; i < 4; i++) stratus(X0 + Math.round(r() * (320 - X0)), 24 + i * 7 + Math.round(r() * 3), 24 + Math.round(r() * 30), C.cloud, C.cloud2); }
  else { sun(mx, my, 5, C); [[-70, 22, 20], [40, 26, 22], [128, 16, 16], [206, 30, 20]].forEach(([x, y, w]) => cumulus(r, x + Math.round(r() * 14), y + Math.round(r() * 5), w + Math.round(r() * 8), C.cloud)); }
  mesas(r, { base: hz, wMin: 26, wMax: 60, hMin: 5, hMax: 12, gMin: 10, gMax: 34, col: C.far, lit: C.farLit || C.farRim, y1: hz + 4 });
  mesas(r, { base: hz + 3, wMin: 18, wMax: 44, hMin: 3, hMax: 7, gMin: 22, gMax: 50, col: C.mid, lit: C.midLit || C.midRim, y1: floor + 2 });

  // floor, full width
  const fnz = noise(r), ft = [];
  for (let x = X0 - 8; x < W + 8; x++) ft[x] = Math.round(floor - 3 + fnz(x * 0.04) * 2);
  fill(ft, C.fl[2]); for (let x = X0; x < W; x++) px(x, ft[x], C.fl[3]);
  for (let x = X0; x < W; x++) for (let y = 77 + Math.round(fnz(30 + x * 0.045) * 4 - (x > 250 ? (x - 250) * 0.03 : 0)); y < H; y++) px(x, y, C.fl[1]);
  strokes(r, { n: Math.round(14 * SPAN), x0: X0, x1: 232, y0: 65, y1: 74, l0: 4, l1: 10, c: C.fl[3], c2: null });
  strokes(r, { n: Math.round(8 * SPAN), x0: X0, x1: W, y0: 66, y1: H - 2, l0: 2, l1: 4, c: C.fl[0] });

  // the benches: cut in steps – a lit top, a shadow under its lip, a face with block joints and drill lines
  const K = C.rk;
  const benches = [[342, 6], [306, 19], [272, 33], [238, 48]];
  benches.forEach(([x0, ty], k) => {
    const yb = k === 3 ? floor + 1 : benches[k + 1][1]; noise(r); // keeps the draw order of the approved stills
    const xe = (y) => x0 - Math.floor(Math.max(0, y - ty - 2) / 5) * 2;
    for (let y = ty; y <= yb + 1; y++) { const e = y < ty + 2 ? x0 - 2 : xe(y); for (let x = e; x < W; x++) px(x, y, y < ty + 2 ? K[4] : x < e + 3 ? K[3] : K[2]); }
    hl(x0 + 1, ty + 2, W, K[1]); if (dth(0, k, 0.5)) hl(x0 - 2, ty + 1, 7, K[3]);
    for (let x = x0 + 16 + Math.round(r() * 8); x < W; x += 20 + Math.round(r() * 14)) { vl(x, ty + 3, yb - ty - 2, K[1]); vl(x + 1, ty + 3, Math.round((yb - ty) * 0.5), K[3]); }
    for (let x = x0 + 7 + Math.round(r() * 4); x < W; x += 5 + Math.round(r() * 6)) { const l = 2 + Math.round(r() * 3); if (get(x, ty + 4) === K[2]) vl(x, ty + 4, Math.min(l, yb - ty - 5), K[1]); }
    for (let i = 0; i < 3; i++) { const x = x0 + 8 + Math.round(r() * (W - x0 - 12)); hl(x, ty - 1, 2 + (i % 2), K[3]); px(x, ty - 1, K[4]); }
  });
  // talus at the wall's corner, boulders
  const boulder = (x, y, w, h, ramp = K) => { for (let j = 0; j < h; j++) { const ww = Math.round(w * Math.sin((Math.PI * (j + 1.2)) / (h + 1.6)) ** 0.55); const x0 = x - (ww >> 1); for (let i = 0; i < ww; i++) px(x0 + i, y - h + j, j === 0 || i === 0 ? ramp[4] : i >= ww * 0.6 || j === h - 1 ? ramp[1] : ramp[2]); } hl(x - (w >> 1), y, w + 2, C.fl[0]); };
  boulder(232, 65, 9, 5); boulder(223, 66, 5, 3); boulder(241, 66, 6, 4); boulder(216, 64, 3, 2);

  // the adit and the rails: out of the tunnel, across the floor, out of the frame bottom-left
  const ax = 290, ay = floor, WD = C.wd;
  box(ax - 6, ay - 11, 13, 12, C.dark); box(ax - 7, ay - 12, 2, 13, WD[2]); vl(ax - 7, ay - 12, 13, WD[3]); box(ax + 6, ay - 12, 2, 13, WD[1]); box(ax - 9, ay - 14, 19, 2, WD[2]); hl(ax - 9, ay - 14, 19, WD[3]); px(ax - 3, ay - 12, WD[1]); px(ax + 3, ay - 12, WD[1]);
  const rail = (x) => { const t = (ax - x) / (ax - 150); return [ay + 1 + 19 * t ** 1.35, 2 + 4.5 * t]; };
  for (let x = ax + 3; x > 120; x--) { const [yc, gg] = rail(Math.min(ax, x)); const y1 = Math.round(yc - gg / 2), y2 = Math.round(yc + gg / 2); if (y1 >= H) break; const step = Math.max(3, Math.round(2 + gg)); if (x % step === 0) { for (let y = y1 - 1; y <= y2 + 1; y++) { px(x, y, WD[1]); if (gg > 4) px(x - 1, y, WD[1]); } } }
  for (let x = ax + 3; x > 120; x--) { const [yc, gg] = rail(Math.min(ax, x)); const y1 = Math.round(yc - gg / 2), y2 = Math.round(yc + gg / 2); px(x, y1, C.mt[2]); px(x, y2, C.mt[2]); px(x, y2 + 1, C.fl[0]); }
  // lantern and warning sign at the adit, mine cart on the rails
  const lxn = ax + 12; vl(lxn, ay - 9, 10, WD[1]); hl(lxn - 2, ay - 10, 3, WD[1]); box(lxn - 3, ay - 9, 2, 3, C.lamp); px(lxn - 3, ay - 9, C.lampHi);
  if (night) pool(lxn - 2, ay - 6, 15, 11, [[K, C.rkG], [C.fl, C.flG], [WD, C.wdG]]);
  if (night) frames(6, 2.8, (f) => { if (f === 1 || f === 4) { box(lxn - 3, ay - 9, 2, 3, C.lampHi); } });
  spr(ax - 22, ay - 13, ['...a...', '..aAa..', '..ada..', '.aadaa.', '.aaaaa.', 'aaadaaa', 'ooooooo'], { a: C.accent, A: C.accentHi, d: C.dark, o: C.dark });
  const cxm = 252 + Math.round(r() * 10), [cyc, cgg] = rail(cxm), cyb = Math.round(cyc + cgg / 2);
  sprO(cxm - 6, cyb - 9, ['...ga.g.a...', '..gaggagga..', 'hmmmmmmmmmml', '.hmmmmmmmml.', '.hmmmmmmmml.', '..hmmmmmml..', '..llllllll..', '..ww....ww..', '..ww....ww..'], { g: K[3], a: C.accent, h: C.mt[2], m: C.mt[1], l: C.mt[0], w: C.dark }, C.ol);
  hl(cxm - 5, cyb + 1, 11, C.fl[0]);

  // hoist tower on the second bench
  const hx = 322, hb = benches[2][1];
  for (let j = 0; j < 20; j++) { const off = Math.round(j * 0.25); px(hx - 2 - off, hb - 20 + j, WD[3]); px(hx - 1 - off, hb - 20 + j, WD[2]); px(hx + 5 + off, hb - 20 + j, WD[2]); px(hx + 6 + off, hb - 20 + j, WD[1]); }
  [[-17, 0], [-11, 1], [-5, 3]].forEach(([dy, o]) => hl(hx - 2 - o, hb + dy, 9 + 2 * o, WD[2]));
  for (let j = 0; j < 6; j++) { px(hx + j, hb - 16 + j, WD[1]); px(hx + 5 - j, hb - 16 + j, WD[1]); px(hx - 1 + Math.round(j * 1.3), hb - 10 + j, WD[1]); px(hx + 6 - Math.round(j * 1.3), hb - 10 + j, WD[1]); }
  box(hx - 3, hb - 22, 11, 2, WD[2]); hl(hx - 3, hb - 22, 11, WD[3]); disc(hx + 2, hb - 25, 2, (x, y, dx, dy) => px(x, y, dx * dx + dy * dy > 2 ? C.mt[1] : C.mt[0])); px(hx + 2, hb - 25, C.mt[2]);
  vl(hx + 2, hb - 22, 14, C.dark); box(hx, hb - 8, 5, 4, K[3]); hl(hx, hb - 8, 5, K[4]); vl(hx + 4, hb - 8, 4, K[1]);
  flag(hx - 3, hb - 31, 9, C);

  // crates, a barrel, the detonator and its fuse – all behind the rails
  const cr = 198 + Math.round(r() * 6), cyy = 70;
  const crate = (x, y, mark) => { box(x, y - 7, 9, 8, WD[2]); hl(x, y - 7, 9, WD[3]); vl(x, y - 7, 8, WD[3]); vl(x + 8, y - 7, 8, WD[1]); hl(x, y, 9, WD[1]); hl(x + 1, y - 4, 7, WD[1]); if (mark) { box(x + 3, y - 6, 3, 2, C.red); } };
  hl(cr - 2, cyy + 1, 28, C.fl[0]);
  crate(cr, cyy, true); crate(cr + 10, cyy, false); crate(cr + 5, cyy - 8, true);
  box(cr + 21, cyy - 6, 5, 7, WD[1]); vl(cr + 21, cyy - 6, 7, WD[2]); hl(cr + 21, cyy - 4, 5, C.mt[1]); hl(cr + 21, cyy - 1, 5, C.mt[1]); hl(cr + 21, cyy - 6, 5, WD[3]);
  const dx0 = cr - 22; box(dx0, cyy - 3, 6, 4, C.red); hl(dx0, cyy - 3, 6, C.accentHi); vl(dx0 + 3, cyy - 7, 4, C.mt[2]); hl(dx0 + 1, cyy - 7, 5, C.mt[2]); hl(dx0 - 1, cyy + 1, 8, C.fl[0]);
  for (let x = dx0 + 6; x < cr; x++) px(x, cyy + (x > dx0 + 8 && x < cr - 3 ? 1 : 0), C.dark);
  frames(3, 0.9, (f) => { const sx = dx0 + 10 + f; px(sx, cyy + 1, C.lampHi); px(sx + (f === 1 ? 1 : -1), cyy - 1, C.accent); if (f === 2) px(sx, cyy - 2, C.accentHi); });

  // foreground: shaded boulders in the right corner
  const DK = [K[0], K[0], K[1], K[2], K[2]];
  boulder(372, 87, 26, 16, DK); boulder(350, 87, 22, 9, DK); boulder(332, 86, 9, 4, DK);
  return { ground: (x) => 73, range: [158, 166] };
}

// ------------------------------------------------------------------------------------------------ meadow
function meadow(r, p, C, night) {
  const hz = 54, vx = 266;
  sky(C.sky, hz + 1);
  const mx = 176 + Math.round(r() * 18), my = 12 + Math.round(r() * 5);
  if (night) { stars(r, C, 40, mx, my); moon(mx, my, 5, C); for (let i = 0; i < 4; i++) stratus(X0 + Math.round(r() * (320 - X0)), 24 + i * 7 + Math.round(r() * 3), 24 + Math.round(r() * 30), C.cloud, C.cloud2); }
  else { sun(mx, my, 5, C); [[-66, 24, 22], [36, 28, 24], [122, 18, 18], [214, 30, 22], [276, 14, 18], [338, 26, 20]].forEach(([x, y, w]) => cumulus(r, x + Math.round(r() * 14) - 7, y + Math.round(r() * 5), w + Math.round(r() * 8), C.cloud)); }
  mountains(r, { base: hz + 1, hMin: 10, hMax: 24, stepMin: 24, stepMax: 42, col: C.far, lit: C.farLit, rim: C.farRim });

  // wooded hills, parting where the river comes through
  const h1 = hills(r, { base: hz + 1, amp: 9, f: 0.03 });
  for (let x = X0 - 8; x < W + 8; x++) h1[x] = Math.round(lerp(hz + 3, h1[x], sstep((Math.abs(x - vx) - 3) / 26)));
  fill(h1, C.hill);
  for (let x = X0 - 2; x < W + 2; x += 3 + Math.round(r() * 2)) { if (Math.abs(x - vx) < 8) continue; const rad = 2 + Math.round(r()); disc(x, h1[x], rad, (a, b, dx, dy) => px(a, b, dx + dy < -rad * 0.6 ? C.hillLit : C.hill)); }

  // the meadow, full width, with a knoll for the mill
  const gn = noise(r), gt = [];
  for (let x = X0 - 8; x < W + 8; x++) gt[x] = Math.round(hz + 3 + gn(x * 0.04) * 2 - 6 * Math.max(0, 1 - ((x - 322) / 36) ** 2));
  fill(gt, C.gr[2]);
  for (let x = X0; x < W; x++) { px(x, gt[x], C.gr[3]); for (let y = 75 + Math.round(gn(40 + x * 0.05) * 4); y < H; y++) px(x, y, C.gr[1]); }
  strokes(r, { n: Math.round(16 * SPAN), x0: X0, x1: W, y0: hz + 6, y1: 73, l0: 2, l1: 6, c: C.gr[3], ok: (x, y) => y > gt[x] + 2 });
  strokes(r, { n: Math.round(12 * SPAN), x0: X0, x1: W, y0: hz + 7, y1: H - 3, l0: 2, l1: 3, c: C.gr[1], ok: (x, y) => y > gt[x] + 3 && y < 73 });

  // the river: out of the valley, a bend under the bridge, out of the frame at the bottom
  const river = rowsOf([[vx, hz + 2], [vx - 7, 59], [vx - 15, 63], [vx - 14, 67], [vx - 20, 72], [vx - 38, 78], [vx - 58, 84], [vx - 68, 90]]);
  const rw = (y) => 2 + (y - hz - 2) * 0.52;
  const span = (y) => { const c = river[y], c2 = river[Math.min(89, y + 1)] ?? c, w = rw(y); const a = Math.min(c, c2), b = Math.max(c, c2); return [Math.round(a - w / 2), Math.round(a - w / 2) + Math.max(Math.round(w), Math.round(b - a + w)) - 1]; };
  for (let y = hz + 3; y < H; y++) { const [a, b] = span(y), w = b - a + 1; for (let x = a; x <= b; x++) px(x, y, w > 4 && x === a ? C.water[0] : w > 6 && x > a + w * 0.3 && x < a + w * 0.62 ? C.water[2] : C.water[1]); px(a - 1, y, C.gr[1]); if (w > 3) px(b + 1, y, C.gr[3]); }
  frames(3, 1.8, (f) => { for (let k = 0; k < 12; k++) { const u = ((k * 0.61803) % 1) * 0.6 - 0.3, tt = (k / 12 + f / 9) % 1, y = Math.round(hz + 4 + (H - hz - 4) * tt ** 1.4); if (y >= H || Math.abs(y - 65) < 5) continue; const [a, b] = span(y), w = b - a + 1; if (w < 3) { if (k % 2) px(a, y, C.water[3]); continue; } hl(Math.round((a + b) / 2 + u * w), y, Math.max(1, Math.round(w / 5)), C.water[3]); } });

  // the path: in from the left edge, over the bridge, up to the mill's door
  const wx = 322, wb = gt[wx] + 1;
  const py = rowsOf([[72, X0 - 12], [73, -40], [72, -12], [74, 60], [72, 130], [73, 190], [68, 232], [66, 250], [65, 270], [61, 292], [wb + 1, wx - 4], [wb + 1, wx + 2]]);
  for (let x = X0; x < wx - 2; x++) { const y = Math.round(py[x] ?? 72); px(x, y, C.path[1]); px(x, y + 1, C.path[0]); if (x < 236) px(x, y - 1, C.path[1]); }
  const by = Math.round(py[252]), [ba, bb] = span(by);
  for (let y = by - 1; y <= by + 2; y++) { const [a, b] = span(y); for (let x = a; x <= b; x++) px(x, y, y === by + 2 ? C.water[0] : C.wood[y === by - 1 ? 2 : 1]); }
  hl(ba - 3, by - 1, bb - ba + 7, C.wood[2]); hl(ba - 3, by, bb - ba + 7, C.wood[1]); hl(ba - 2, by + 1, bb - ba + 5, C.wood[0]);
  hl(ba - 3, by - 4, bb - ba + 7, C.wood[1]); for (let x = ba - 3; x <= bb + 3; x += 3) vl(x, by - 4, 3, C.wood[2]);

  // the windmill on its knoll
  const th = 20, ty = wb - th, S = C.st;
  for (let y = ty; y < wb; y++) { const hw = 3 + Math.round(((y - ty) / th) * 3); for (let x = wx - hw; x <= wx + hw; x++) { const u = (x - (wx - hw)) / (2 * hw); px(x, y, u < 0.22 ? S[3] : u > 0.62 ? S[1] : S[2]); } }
  hl(wx - 4, ty - 1, 9, C.roof[0]); hl(wx - 4, ty - 2, 9, C.roof[1]); hl(wx - 3, ty - 3, 7, C.roof[1]); hl(wx - 2, ty - 4, 5, C.roof[1]); px(wx - 3, ty - 3, C.roof[0]);
  box(wx - 1, wb - 4, 3, 4, C.wood[0]); px(wx + 1, ty + 9, night ? C.lamp : C.wood[0]); px(wx - 1, ty + 5, night ? C.lamp : C.wood[0]);
  hl(wx - 7, wb, 15, C.gr[1]);
  const hub = ty + 1;
  frames(2, 2.6, (f) => {
    const dirs = f ? [[1, -1], [1, 1], [-1, 1], [-1, -1]] : [[0, -1], [1, 0], [0, 1], [-1, 0]], L = f ? 9 : 12;
    dirs.forEach(([dx, dy]) => { const qx = -dy, qy = dx; for (let k = 1; k <= L; k++) { const x = wx + dx * k, y = hub + dy * k; if (k > 2) { if (f) { px(x + qx, y, C.sail[0]); px(x, y + qy, C.sail[1]); } else { px(x + qx, y + qy, C.sail[0]); px(x + 2 * qx, y + 2 * qy, C.sail[1]); } } px(x, y, C.wood[0]); } });
    px(wx, hub, C.wood[2]);
  });

  // trees, flowers, a foreground of tall grass
  const tree = (x, base, rad, T = C.tr) => {
    hl(x - rad, base + 1, rad * 2 + 1, C.gr[1]); box(x, base - rad, 2, rad + 1, C.wood[0]); px(x, base - rad + 1, C.wood[1]);
    const cs = [[x, base - rad * 2, rad], [x - rad * 0.8, base - rad * 1.5, rad * 0.75], [x + rad * 0.9, base - rad * 1.45, rad * 0.7]];
    for (let yy = base - rad * 3 - 1; yy <= base - rad * 0.6; yy++) for (let xx = x - rad * 2; xx <= x + rad * 2; xx++) { const hit = cs.filter(([a, b, rd]) => (xx - a) ** 2 + (yy - b) ** 2 <= rd * rd + rd * 0.5); if (!hit.length) continue; const [a, b, rd] = hit[0]; const k = (xx - a + (yy - b)) / rd; px(xx, yy, k < -0.5 ? T[2] : k > 0.75 ? T[0] : T[1]); }
  };
  tree(350 + Math.round(r() * 6), gt[352] + 3, 5); tree(292 + Math.round(r() * 4), gt[294] + 2, 3); tree(206 + Math.round(r() * 8), gt[210] + 3, 4);
  for (let i = 0; i < 7; i++) { const x = 196 + Math.round(i * 26 + r() * 12), y = 70 + Math.round(r() * 8); if (Math.abs(x - (river[y] ?? -99)) < rw(y) / 2 + 4 || Math.abs(y - (py[x] ?? 0)) < 3) continue; px(x, y, C.accent); px(x + 2, y + 1, i % 2 ? C.white : C.accent); px(x - 1, y + 2, C.accentHi); px(x + 3, y - 1, C.accentHi); }
  const bn = noise(r);
  for (let x = X0; x < W; x++) { const t = Math.round(83 - bn(x * 0.13) * 3); for (let y = t; y < H; y++) px(x, y, C.fg); if (bn(500 + x * 0.8) > 0.55) { px(x, t - 1, C.fg); if (bn(700 + x * 0.9) > 0.5) px(x, t - 2, C.fg); } }
  if (night) { const fl = Array.from({ length: 12 }, () => [160 + Math.round(r() * 210), 44 + Math.round(r() * 32), Math.floor(r() * 4)]); frames(4, 3.6, (f) => fl.forEach(([x, y, ph]) => { const k = (f + ph) % 4; if (k < 2) px(x + k, y - k, C.fly); })); }
  else frames(2, 0.9, (f) => { [[212, 20], [232, 26], [300, 10]].forEach(([x, y], i) => spr(x, y, f ^ (i & 1) ? ['o...o', '.o.o.', '..o..'] : ['.....', 'oo.oo', '..o..'], { o: C.ol })); });
  return { ground: (x) => Math.round(py[x] ?? 72) + 1, range: [170, 184] };
}

// ------------------------------------------------------------------------------------------------ weather
function weather(r, kind, C, info, night) {
  if (kind === 'drizzle') frames(6, 0.72, (f) => { const rr = rng(77); for (let i = 0; i < Math.round(44 * SPAN); i++) { const x = X0 + Math.floor(rr() * (W - X0)), y = (Math.floor(rr() * H) + f * 14) % H; if (x < 168 && y < 76) continue; vl(x, y, night ? 3 : 2, C.rain); } });
  if (kind === 'embers') {
    const src = Array.from({ length: 22 }, (_, i) => { const [x, y] = i % 5 === 0 ? [info.crater[0] - 2 + Math.round(r() * 5), info.crater[1] - 1] : info.embers(); return [x, y, Math.floor(r() * 6), r() < 0.5 ? 1 : -1]; });
    frames(6, 3, (f) => src.forEach(([x, y, ph, dir]) => { const k = (f + ph) % 6; px(x + dir * [0, 0, 1, 1, 2, 2][k], y - 1 - k * 3, k < 2 ? C.lava[3] : k < 4 ? C.lava[2] : C.lava[1]); }));
  }
  if (kind === 'fog') mist(r, [[214, 75, 36], [244, 63, 30], [300, 79, 40], [40, 76, 56], [200, 51, 30], [-80, 78, 50]], C.mist, C.mist2);
  if (kind === 'dust') mist(r, [[176, 64, 26], [300, 72, 34], [40, 70, 50], [226, 81, 40], [-76, 74, 44]], C.mist, C.mist2);
}

// ------------------------------------------------------------------------------------------------ compose
const BIOMES = { coast, volcano, hollow, quarry, meadow };
const WEATHER = { coast: 'drizzle', volcano: 'embers', hollow: 'fog', quarry: 'dust', meadow: null };

/** a week's scene, made complete: unknown biomes are the meadow, the weather follows the biome unless given */
export function sceneParams(p = {}) {
  const biome = BIOMES[p.biome] ? p.biome : 'meadow';
  const seed = Number.isFinite(Number(p.seed)) && Number(p.seed) > 0 ? Math.floor(Number(p.seed)) : 49;
  const accent = /^#[0-9a-f]{6}$/i.test(p.accent || '') ? p.accent.toLowerCase() : null;
  const weather = p.weather === undefined ? WEATHER[biome] : p.weather || null;
  return { biome, seed, accent, weather, look: p.look === 'day' ? 'day' : 'night' };
}

function paint(p) {
  const night = p.look !== 'day';
  const C = { ...PAL[p.biome][night ? 'night' : 'day'] };
  if (p.accent) { C.accent = p.accent; C.accentHi = mix(p.accent, '#ffffff', 0.45); }
  const base = new Array(BW * H).fill(null);
  B = base; LAY = [];
  const r = rng(p.seed * 7919 + 13);
  const info = BIOMES[p.biome](r, p, C, night);
  const tx = Math.round((info.range[0] + info.range[1]) / 2 + (r() - 0.5) * (info.range[1] - info.range[0]));
  trainer(tx, info.ground(tx), C);
  if (p.weather) weather(rng(p.seed + 5), p.weather, C, info, night);
  const out = { base, layers: LAY, sky: C.sky[0] };
  B = null; LAY = [];
  return out;
}

/** two #rrggbb colours mixed (t = share of b) */
function mix(a, b, t) {
  const h = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(h(a, i) * (1 - t) + h(b, i) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** the scene's pixels (BW × H, colour or null) with the first animation frame on top – for stills and tests */
export function scenePixels(p) {
  const { base, layers } = paint(sceneParams(p));
  const out = base.slice();
  layers.forEach((l) => { if (l.show) l.buf.forEach((c, i) => { if (c) out[i] = c; }); });
  return out;
}

function toPaths(buf) {
  const by = new Map(); let prev = new Map();
  const rects = [];
  for (let y = 0; y < H; y++) {
    const cur = new Map(); let x = 0;
    while (x < BW) {
      const c = buf[y * BW + x]; if (!c) { x++; continue; }
      let w = 1; while (x + w < BW && buf[y * BW + x + w] === c) w++;
      const key = `${x},${w},${c}`, pr = prev.get(key);
      if (pr) { pr.h++; cur.set(key, pr); } else { const o = { x, y, w, h: 1, c }; rects.push(o); cur.set(key, o); }
      x += w;
    }
    prev = cur;
  }
  rects.forEach((o) => by.set(o.c, (by.get(o.c) || '') + `M${o.x} ${o.y}h${o.w}v${o.h}h-${o.w}z`));
  return [...by];
}
const pathsSvg = (list) => list.map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('');

const cache = new Map();
/**
 * A week’s scene – { biome, weather?, seed, accent?, look: "night" | "day" } → { svg (a string, for stills),
 * parts ({ base: [[colour, path]], layers: [{ cls, style, paths }]} – what the page renders as elements),
 * sky (the top sky colour: what a taller box shows above the painting), calm (painter x, see CALM), x0 (= X0),
 * width (BW), height (H) }. The SVG has no size: the page sets it to BW·k × H·k CSS px (k a whole number).
 */
export function sceneFor(p) {
  const q = sceneParams(p);
  const key = JSON.stringify(q);
  if (cache.has(key)) return cache.get(key);
  const { base, layers, sky } = paint(q);
  const parts = { base: toPaths(base), layers: layers.map((l) => ({ cls: l.cls, style: l.style || '', paths: toPaths(l.buf) })) };
  const svg = `<svg class="hb-scene-svg" viewBox="0 0 ${BW} ${H}" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${pathsSvg(parts.base)}${parts.layers.map((l) => `<g class="${l.cls}"${l.style ? ` style="${l.style}"` : ''}>${pathsSvg(l.paths)}</g>`).join('')}</svg>`;
  const out = { svg, parts, sky, calm: CALM[q.biome], x0: X0, width: BW, height: H, biome: q.biome };
  if (cache.size > 12) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  return out;
}
