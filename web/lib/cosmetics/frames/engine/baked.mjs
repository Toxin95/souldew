// The 'baked' layer's data: what a recipe's code layer drew, evaluated offline per avatar size (frames/bake.mjs) and
// written as short strings – plain data, read by the engine (parts.mjs 'baked') and checked by cleanBaked() before a
// client keeps any of it. Nothing in here is ever evaluated: the strings are pixels.
//
// Symbols (one pixel each): colour index c (0 … 11) → 'a'+c (a band pixel) / 'A'+c (an ornament pixel), transparent '~' / '^',
// erase '_', unchanged '.' (animation only). Any symbol may be followed by a decimal count: that many pixels in a row.
//
//   ops    the static pixels in the order the code put them, over a cursor that starts at pixel 0 and moves one pixel per
//          symbol: '@n' puts the cursor at pixel n, '+n' moves it n pixels on, '!' = the next ornament starts (the intro's
//          pop order). Replayed through ctx.put / ctx.erase, so every pixel's colour, role and intro key come out the same.
//   px     the pixels the animation touches: [start, length, start, length, …] (ascending runs)
//   anim   either { t: [one string per px pixel: its symbols over the loop's frames] } (pixels that change seldom)
//          or { u: [distinct frames, each a string over px], seq: [frame f → index in u] } (whatever is shorter);
//          s: the still frame (a string over px), only when the still time is off the frame grid.
export const KEEP = 254; // "unchanged" in a decoded table (palettes have at most 12 colours; 255 is transparent)
const TRANSPARENT = 255;
const COLOURS = 12; // core.mjs MAX_COLOURS: indices 0 … 11 → a … l / A … L

/** symbol → { col, orn, erase, keep } or null */
function sym(ch) {
  const c = ch.charCodeAt(0);
  if (c >= 97 && c < 97 + COLOURS) return { col: c - 97, orn: false };
  if (c >= 65 && c < 65 + COLOURS) return { col: c - 65, orn: true };
  if (ch === '~') return { col: TRANSPARENT, orn: false };
  if (ch === '^') return { col: TRANSPARENT, orn: true };
  if (ch === '_') return { erase: true };
  if (ch === '.') return { keep: true };
  return null;
}
const symOf = (col, orn = false) => {
  if (col === TRANSPARENT) return orn ? '^' : '~';
  if (!(col >= 0 && col < COLOURS) || col !== (col | 0)) throw new Error(`colour ${col} can't be baked (a palette has at most ${COLOURS})`);
  return String.fromCharCode((orn ? 65 : 97) + col);
};

/** runs of equal symbols: ['a','a','b'] → 'a2b' */
function runs(symbols) {
  let out = '';
  for (let i = 0; i < symbols.length;) {
    let j = i + 1;
    while (j < symbols.length && symbols[j] === symbols[i]) j++;
    out += symbols[i] + (j - i > 1 ? String(j - i) : '');
    i = j;
  }
  return out;
}

/** reads a string of symbols with counts; calls fn(symbol, count). Throws on anything else. */
function readRuns(s, fn, extra = null) {
  if (typeof s !== 'string') throw new Error('baked: not a string');
  let i = 0;
  while (i < s.length) {
    const ch = s[i++];
    let j = i;
    while (j < s.length && s.charCodeAt(j) >= 48 && s.charCodeAt(j) <= 57) j++;
    if (j - i > 7) throw new Error('baked: count too long');
    const n = j > i ? Number(s.slice(i, j)) : null;
    i = j;
    if (extra && extra(ch, n)) continue;
    const y = sym(ch);
    if (!y || (n !== null && n < 1)) throw new Error(`baked: unexpected "${ch}"`);
    fn(y, n ?? 1);
  }
}

// ------------------------------------------------------------------ ops (static pixels)
/** recorded ops [{ i, col, orn } | { i, erase: true } | { orn: 'next' }] → string */
export function encodeOps(ops) {
  const toks = [];
  let cur = 0;
  for (const o of ops) {
    if (o.next) { toks.push('!'); continue; }
    if (o.i !== cur) {
      const d = o.i - cur;
      toks.push(d > 0 && String(d).length < String(o.i).length ? `+${d}` : `@${o.i}`);
      cur = o.i;
    }
    toks.push(o.erase ? '_' : symOf(o.col, o.orn));
    cur++;
  }
  // a run of the same pixel symbol on consecutive pixels collapses (positions only move by one per symbol)
  let out = '';
  for (let k = 0; k < toks.length;) {
    let j = k + 1;
    if (toks[k].length === 1 && toks[k] !== '!') while (j < toks.length && toks[j] === toks[k]) j++;
    out += toks[k] + (j - k > 1 ? String(j - k) : '');
    k = j;
  }
  return out;
}

/** replays an ops string: put(i, col, orn) · erase(i) · next(); throws on malformed data or a pixel outside 0 … max-1 */
export function readOps(s, max, { put, erase, next }) {
  let cur = 0;
  readRuns(s, (y, n) => {
    if (y.keep) throw new Error('baked: "." in ops');
    for (let k = 0; k < n; k++) {
      if (cur >= max) throw new Error('baked: op outside the canvas');
      if (y.erase) erase(cur); else put(cur, y.col, y.orn);
      cur++;
    }
  }, (ch, n) => {
    if (ch === '!') { if (n !== null) throw new Error('baked: count after "!"'); next(); return true; }
    if (ch === '@' || ch === '+') {
      if (n === null) throw new Error(`baked: "${ch}" without a number`);
      cur = ch === '@' ? n : cur + n;
      if (cur > max) throw new Error('baked: cursor outside the canvas');
      return true;
    }
    return false;
  });
}

// ------------------------------------------------------------------ px (the animated pixels)
export function encodePixels(sorted) {
  const out = [];
  for (let k = 0; k < sorted.length;) {
    let j = k + 1;
    while (j < sorted.length && sorted[j] === sorted[j - 1] + 1) j++;
    out.push(sorted[k], j - k);
    k = j;
  }
  return out;
}
export function readPixels(runList, max) {
  if (!Array.isArray(runList) || runList.length % 2) throw new Error('baked: px');
  const px = [];
  let last = -1;
  for (let k = 0; k < runList.length; k += 2) {
    const a = runList[k], n = runList[k + 1];
    if (!Number.isInteger(a) || !Number.isInteger(n) || a <= last || n < 1 || a + n > max) throw new Error('baked: px out of order or outside the canvas');
    for (let i = 0; i < n; i++) px.push(a + i);
    last = a + n - 1;
  }
  return px;
}

// ------------------------------------------------------------------ anim
/**
 * frames: F arrays of [i, col] writes; still: the still frame's writes or null. Returns { px, anim } with the shorter of
 * the two encodings.
 */
export function encodeAnim(frames, still) {
  const set = new Set();
  for (const w of frames) for (const [i] of w) set.add(i);
  if (still) for (const [i] of still) set.add(i);
  const px = [...set].sort((a, b) => a - b);
  const pos = new Map(px.map((i, k) => [i, k]));
  const dense = (w) => { const a = new Array(px.length).fill('.'); for (const [i, c] of w) a[pos.get(i)] = symOf(c); return a; };
  const D = frames.map(dense);
  // per frame (distinct frames once)
  const u = [], ids = new Map();
  const seq = D.map((a) => { const s = runs(a); if (!ids.has(s)) { ids.set(s, u.length); u.push(s); } return ids.get(s); });
  const byFrame = { u, seq };
  // per pixel over time
  const byTime = { t: px.map((_, k) => runs(D.map((a) => a[k]))) };
  const size = (o) => JSON.stringify(o).length;
  const anim = size(byTime) < size(byFrame) ? byTime : byFrame;
  if (still) anim.s = runs(dense(still));
  return { px: encodePixels(px), anim };
}

/** one string of px symbols → Uint8Array(P) of colours (KEEP = unchanged) */
function readFrame(s, P) {
  const out = new Uint8Array(P);
  let k = 0;
  readRuns(s, (y, n) => {
    if (y.erase || y.orn) throw new Error('baked: unexpected symbol in a frame');
    if (k + n > P) throw new Error('baked: frame too long');
    out.fill(y.keep ? KEEP : y.col, k, k + n);
    k += n;
  });
  if (k !== P) throw new Error('baked: frame too short');
  return out;
}

/**
 * Decodes a baked layer's animation for F frames: { px: Int32Array, frame(f) → Uint8Array(P) | null, still() }.
 * Throws on malformed data (lengths, symbols, indices).
 */
export function readAnim(pxRuns, anim, F, max, hasStill) {
  const px = Int32Array.from(readPixels(pxRuns, max));
  const P = px.length;
  let frame;
  if (anim && Array.isArray(anim.t)) {
    if (anim.t.length !== P) throw new Error('baked: t');
    const table = new Uint8Array(F * P);
    anim.t.forEach((s, k) => {
      let f = 0;
      readRuns(s, (y, n) => {
        if (y.erase || y.orn) throw new Error('baked: unexpected symbol over time');
        if (f + n > F) throw new Error('baked: too many frames');
        for (let e = f + n; f < e; f++) table[f * P + k] = y.keep ? KEEP : y.col;
      });
      if (f !== F) throw new Error('baked: too few frames');
    });
    frame = (f) => table.subarray(f * P, f * P + P);
  } else if (anim && Array.isArray(anim.u) && Array.isArray(anim.seq)) {
    if (anim.seq.length !== F || anim.seq.some((x) => !Number.isInteger(x) || x < 0 || x >= anim.u.length)) throw new Error('baked: seq');
    const u = anim.u.map((s) => readFrame(s, P));
    frame = (f) => u[anim.seq[f]];
  } else throw new Error('baked: anim');
  const still = hasStill ? readFrame(anim.s, P) : null;
  if (hasStill && !still) throw new Error('baked: still frame missing');
  return { px, frame: (f) => (f < 0 ? still : frame(f)) };
}

// ------------------------------------------------------------------ sizes
const SIZE_KEY_RE = /^(\d{2}):(\d{1,2}):([sl])$/;
/**
 * The avatar size a baked recipe draws for a requested grid: the grid itself when every baked layer of that variant has
 * it, else the nearest grid they all have (closest N, then O) – { N, O } – or null when they share none.
 */
export function nearestBaked(recipe, N, O, small) {
  const layers = (small ? recipe.small?.layers : recipe.layers) || [];
  const baked = layers.filter(([t]) => t === 'baked');
  if (!baked.length) return { N, O };
  let keys = null;
  for (const [, p] of baked) {
    const ks = Object.keys(p.sizes || {});
    keys = keys ? keys.filter((k) => ks.includes(k)) : ks;
  }
  let best = null;
  for (const k of keys) {
    const m = SIZE_KEY_RE.exec(k);
    if (!m || (m[3] === 's') !== small) continue;
    const z = { N: Number(m[1]), O: Number(m[2]) };
    if (z.N === N && z.O === O) return z;
    const d = Math.abs(z.N - N) * 100 + Math.abs(z.O - O);
    if (!best || d < best.d) best = { ...z, d };
  }
  return best && { N: best.N, O: best.O };
}

// ------------------------------------------------------------------ checking a baked recipe list (what a client keeps)
/** the engine's layer types that may appear in a baked recipe (parts.mjs) – code-only 'draw' is never left after baking */
export const BAKED_LAYER_TYPES = ['ring', 'paint', 'orn', 'studs', 'live', 'glint', 'sparkle', 'orbit', 'fall', 'flame', 'ripple', 'blink', 'stamp', 'baked'];
const CODE_KEYS = new Set(['fn', 'only', 'weight', 'keep', 'zone']);
const isPlain = (v, depth = 0) => {
  if (depth > 12) return false;
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every((x) => isPlain(x, depth + 1));
  if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.values(v).every((x) => isPlain(x, depth + 1));
  return false;
};

/** a layer list a client may draw: [type, params] with no code-shaped params; baked layers well-formed */
function cleanLayers(layers, known, small, F, hasStill) {
  if (!Array.isArray(layers) || layers.length > 64) return false;
  for (const l of layers) {
    if (!Array.isArray(l) || l.length !== 2 || typeof l[0] !== 'string' || !known.has(l[0])) return false;
    const [type, p] = l;
    if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
    if (Object.keys(p).some((k) => CODE_KEYS.has(k))) return false;
    if (type === 'stamp' && (typeof p.x !== 'number' || typeof p.y !== 'number')) return false;
    if (type === 'draw') return false; // only ever code
    if (type !== 'baked') continue;
    if (typeof p.of !== 'string' || !p.sizes || typeof p.sizes !== 'object') return false;
    for (const [key, b] of Object.entries(p.sizes)) {
      const m = SIZE_KEY_RE.exec(key);
      if (!m || (m[3] === 's') !== small || !b || typeof b !== 'object') return false;
      if (b.ops !== undefined && typeof b.ops !== 'string') return false;
      if (b.anim !== undefined) {
        if (!Array.isArray(b.px) || !b.anim || typeof b.anim !== 'object') return false;
        const a = b.anim;
        const strings = Array.isArray(a.t) ? a.t : Array.isArray(a.u) ? a.u : null;
        if (!strings || strings.some((s) => typeof s !== 'string')) return false;
        if (Array.isArray(a.u) && (!Array.isArray(a.seq) || a.seq.length !== F)) return false;
        if (hasStill !== (typeof a.s === 'string')) return false;
      }
    }
  }
  return true;
}

/**
 * Keeps the recipes of a baked frame list that are plain data and well-formed (others are dropped, never "fixed"):
 * JSON values only (no functions can come out of JSON.parse – this also refuses anything else handed in), known layer
 * types, no code-shaped params (fn / only / weight / keep / zone, a stamp's computed position, 'draw'), and every baked
 * layer's sizes, symbols and frame counts in shape. The engine checks every count and index again when it decodes.
 * known: the layer types allowed (default BAKED_LAYER_TYPES).
 */
export function cleanBaked(list, known = BAKED_LAYER_TYPES) {
  if (!Array.isArray(list)) return [];
  const types = new Set([...known].filter((k) => !k.startsWith('__')));
  const out = [];
  for (const r of list) {
    if (!r || typeof r !== 'object' || !isPlain(r)) continue;
    if (typeof r.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(r.id)) continue;
    if (!r.pal || typeof r.pal !== 'object' || Object.values(r.pal).some((c) => typeof c !== 'string' || !/^#[0-9a-f]{6}$/i.test(c))) continue;
    const b = r.baked;
    if (b !== undefined && (!b || b.v !== 1 || !Number.isInteger(b.fps) || b.fps < 1 || b.fps > 60 || !Number.isInteger(b.frames) || b.frames < 1 || b.frames > 3600)) continue;
    const F = b ? b.frames : 0, hasStill = !!b?.still;
    if (!r.small || typeof r.small !== 'object') continue;
    if (!cleanLayers(r.layers, types, false, F, hasStill) || !cleanLayers(r.small.layers, types, true, F, hasStill)) continue;
    if (!b && [...r.layers, ...r.small.layers].some(([t]) => t === 'baked')) continue;
    out.push(r);
  }
  return out;
}
