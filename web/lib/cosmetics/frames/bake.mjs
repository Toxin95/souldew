// Bakes avatar-frame recipes into plain data, offline (scripts/plus-dev-pack.mjs, at pack-build time).
//
// A pack's frame recipes are code: their 'paint' / 'live' / 'draw' layers (and a ring's fn, a flame's weight, a fall's
// zone, a stamp's computed position …) are JavaScript functions of the pixel, the avatar size and the time. A client
// that must not run downloaded code (the iPhone app, App Store guideline 2.5.2) can still draw them exactly: every layer
// that carries code is run HERE, through the app's own engine, for every avatar size the runtime can ask for
// (sizing.mjs) and every animation frame of the loop, and replaced by a 'baked' layer (engine/parts.mjs) holding what it
// drew – the static pixels it put, in order, and the pixels it changed per frame. Layers that are data already (ring,
// orn, studs, sparkle, glint, orbit, ripple, blink …) stay as they are. The engine then draws the baked recipe from data
// alone, pixel for pixel the same picture at every frame time f / fps (test/cosmetics-baked.test.mjs proves it for every
// frame, size and a spread of times).
//
// Nothing here runs in the app: it imports the engine like the tools do.
import { compileFrame, PARTS, part, autoSmall } from './engine/core.mjs';
import { bakedKey } from './engine/parts.mjs';
import { encodeOps, encodeAnim } from './engine/baked.mjs';
import { sizing } from './sizing.mjs';

export const BAKE_VERSION = 1;
/** the device ratios baked by default: phones (2×, 3×) and 1× (an external screen, the tests) */
export const BAKE_DPRS = [1, 2, 3];

/** does this value carry code anywhere inside? */
export function hasCode(v, seen = new Set()) {
  if (typeof v === 'function') return true;
  if (!v || typeof v !== 'object' || seen.has(v)) return false;
  seen.add(v);
  return Object.values(v).some((x) => hasCode(x, seen));
}

/** every frame grid the runtime can ask for at these device ratios: [{ N, O, small, key }] (css 20 … maxCss px) */
export function sizeClasses(dprs = BAKE_DPRS, maxCss = 512) {
  const out = new Map();
  for (const dpr of dprs) {
    for (let css = 20; css <= maxCss; css++) {
      const z = sizing(css, dpr);
      const key = bakedKey(z.N, z.O, z.small);
      if (!out.has(key)) out.set(key, { N: z.N, O: z.O, small: z.small, key });
    }
  }
  return [...out.values()].sort((a, b) => a.small - b.small || a.N - b.N || a.O - b.O);
}

// The tracing layer: runs a code layer's real part and records what it does. Registered once; only the baker uses it.
if (!PARTS.__bake) {
  part('__bake', (ctx, q) => {
    const rec = q.rec;
    const ops = [];
    const { put, erase, nextOrn } = ctx;
    ctx.put = (x, y, col, kind = 'band') => {
      const X = x | 0, Y = y | 0;
      if (X >= 0 && Y >= 0 && X < ctx.G && Y < ctx.G && col != null) {
        const c = typeof col === 'number' ? col : ctx.c(col);
        ops.push({ i: Y * ctx.G + X, col: c, orn: kind === 'orn' });
      }
      return put(x, y, col, kind);
    };
    ctx.erase = (x, y) => {
      const X = x | 0, Y = y | 0;
      if (X >= 0 && Y >= 0 && X < ctx.G && Y < ctx.G) ops.push({ i: Y * ctx.G + X, erase: true });
      return erase(x, y);
    };
    ctx.nextOrn = () => {
      ops.push({ next: true });
      return nextOrn();
    };
    let res;
    try {
      res = PARTS[q.type](ctx, q.p);
    } finally {
      ctx.put = put;
      ctx.erase = erase;
      ctx.nextOrn = nextOrn;
    }
    rec.ops = ops;
    if (!res || !res.draw) return undefined;
    rec.anim = true;
    return { draw(fb, t) {
      const before = fb.slice();
      res.draw(fb, t);
      const w = [];
      for (let i = 0; i < fb.length; i++) if (fb[i] !== before[i]) w.push([i, fb[i]]);
      rec.writes = w;
    } };
  });
}

/** a recipe variant's layers with every code layer traced: [layers, records] */
function traced(layers) {
  const recs = [];
  const out = layers.map(([type, p]) => {
    if (!hasCode(p)) return [type, p];
    if (!PARTS[type]) throw new Error(`unknown layer "${type}"`);
    const rec = { type, index: recs.length };
    recs.push(rec);
    return ['__bake', { type, p: p || {}, rec }];
  });
  return [out, recs];
}

/** a recipe without its layers must be data: no code outside the layers */
function assertDataOutsideLayers(recipe) {
  const { layers: _l, small, ...rest } = recipe; // eslint-disable-line no-unused-vars
  const { layers: _sl, ...smallRest } = small || {}; // eslint-disable-line no-unused-vars
  if (hasCode(rest) || hasCode(smallRest)) throw new Error(`${recipe.id}: code outside the layers can't be baked`);
}

/**
 * Bakes one recipe. opts.sizes: the frame grids (default sizeClasses()). Returns the baked recipe (plain data – JSON as
 * is) or the recipe itself, copied, when it has no code at all. stats: { layers, frames, ops, writes } per recipe.
 */
export function bakeRecipe(recipe, opts = {}) {
  assertDataOutsideLayers(recipe);
  const sizes = opts.sizes || sizeClasses();
  const small = recipe.small || autoSmall(recipe);
  const variants = { l: recipe.layers, s: small.layers };
  const codeIn = { l: recipe.layers.some(([, p]) => hasCode(p)), s: small.layers.some(([, p]) => hasCode(p)) };
  const plain = JSON.parse(JSON.stringify({ ...recipe, layers: undefined, small: undefined }));
  if (!codeIn.l && !codeIn.s) return { recipe: { ...plain, layers: recipe.layers, small }, stats: null };

  const fps = recipe.fps || 12;
  const L = recipe.loop || 12;
  const F = Math.round(L * fps);
  if (Math.abs(F - L * fps) > 1e-9 || F < 1) throw new Error(`${recipe.id}: loop ${L} s × ${fps} fps is not a whole number of frames`);
  const still = recipe.still ?? 0;
  const stillOff = !(Number.isInteger(Math.round(still * fps)) && Math.round(still * fps) / fps === still && still >= 0 && still * fps < F);

  // per variant: the baked layer params, filled size by size
  const baked = { l: null, s: null };
  const stats = { codeLayers: 0, sizes: 0, ops: 0, writes: 0, frames: 0 };
  for (const v of ['l', 's']) {
    if (!codeIn[v]) continue;
    const [, recs] = traced(variants[v]);
    baked[v] = recs.map((r) => ({ of: r.type, sizes: {} }));
    stats.codeLayers += recs.length;
  }

  for (const z of sizes) {
    const v = z.small ? 's' : 'l';
    if (!codeIn[v]) continue;
    const [layers, recs] = traced(variants[v]);
    const tr = { ...recipe, layers: z.small ? recipe.layers : layers, small: { ...small, layers: z.small ? layers : small.layers } };
    const scene = compileFrame(tr, { N: z.N, O: z.O, small: z.small });
    scene.noIntro = true;
    const anim = recs.filter((r) => r.anim);
    const frames = anim.map(() => []);
    const stillW = anim.map(() => null);
    const grab = (into) => anim.forEach((r, k) => { into[k] = r.writes || []; r.writes = null; });
    if (anim.length) {
      for (let f = 0; f < F; f++) {
        const row = [];
        scene.index(f / fps);
        grab(row);
        row.forEach((w, k) => { frames[k][f] = w; });
      }
      if (stillOff) {
        scene.index(still);
        grab(stillW);
      }
    }
    recs.forEach((r, k) => {
      const out = {};
      if (r.ops.length) out.ops = encodeOps(r.ops);
      stats.ops += r.ops.length;
      const ai = anim.indexOf(r);
      if (ai >= 0) {
        const { px, anim: a } = encodeAnim(frames[ai], stillOff ? stillW[ai] : null);
        out.px = px;
        out.anim = a;
        stats.frames += F;
        stats.writes += frames[ai].reduce((n, w) => n + w.length, 0);
      }
      baked[v][k].sizes[z.key] = out;
    });
    stats.sizes++;
  }

  const swap = (layers, list) => {
    let k = 0;
    return layers.map(([type, p]) => (hasCode(p) ? ['baked', list[k++]] : [type, p]));
  };
  const out = {
    ...plain,
    layers: codeIn.l ? swap(recipe.layers, baked.l) : recipe.layers,
    small: { ...JSON.parse(JSON.stringify({ ...small, layers: undefined })), layers: codeIn.s ? swap(small.layers, baked.s) : small.layers },
    baked: { v: BAKE_VERSION, fps, frames: F, ...(stillOff ? { still: true } : {}) },
  };
  if (hasCode(out)) throw new Error(`${recipe.id}: code left after baking`);
  return { recipe: JSON.parse(JSON.stringify(out)), stats };
}

/** Bakes a list of recipes (a pack's RECIPES). Returns { recipes, stats }. */
export function bakeRecipes(recipes, opts = {}) {
  const sizes = opts.sizes || sizeClasses(opts.dprs);
  const out = [];
  const stats = {};
  for (const r of recipes) {
    const b = bakeRecipe(r, { sizes });
    out.push(b.recipe);
    if (b.stats) stats[r.id] = b.stats;
  }
  return { recipes: out, stats, sizes: sizes.map((z) => z.key) };
}

/**
 * The proof: draws a recipe with its code (original) and from its baked data (baked) through the same engine, for every
 * size and compares every pixel – the static picture with its intro keys and roles, every frame of the loop at
 * t = f / fps, the still frame, and the intro at `introSteps` + 1 times (from 0 to its end). Also the original one loop
 * later against the baked first loop (periodic: whether the code repeats itself exactly – the baked frame always does).
 * Returns { frames, pixels, differing, maxChannel, failures: [..], periodic: [..non-periodic ..] }.
 */
export function proveBaked(original, baked, sizes, { introSteps = 24 } = {}) {
  const res = { frames: 0, pixels: 0, differing: 0, maxChannel: 0, failures: [], nonPeriodic: [] };
  const fps = original.fps || 12, L = original.loop || 12, F = Math.round(L * fps);
  const cmp = (a, b) => {
    let d = 0, m = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      d++;
      for (let s = 0; s < 32; s += 8) m = Math.max(m, Math.abs(((a[i] >>> s) & 255) - ((b[i] >>> s) & 255)));
    }
    return [d, m];
  };
  for (const z of sizes) {
    const A = compileFrame(original, z), B = compileFrame(baked, z);
    for (const k of ['base', 'role', 'rev']) {
      const a = A.bitmaps[k], b = B.bitmaps[k];
      if (a.length !== b.length || a.some((v, i) => v !== b[i])) res.failures.push(`${original.id} ${z.key}: ${k} differs`);
    }
    const oa = new Uint32Array(A.G * A.G), ob = new Uint32Array(B.G * B.G);
    const draw = (S, out, t, intro) => { S.noIntro = !intro; out.fill(0); S.frame(t, out); };
    const check = (label, t, intro = false) => {
      draw(A, oa, t, intro);
      draw(B, ob, t, intro);
      const [d, m] = cmp(oa, ob);
      res.frames++;
      res.pixels += oa.length;
      res.differing += d;
      res.maxChannel = Math.max(res.maxChannel, m);
      if (d) res.failures.push(`${original.id} ${z.key}: ${label} – ${d} pixels`);
    };
    for (let f = 0; f < F; f++) check(`frame ${f}`, f / fps);
    check('still', original.still ?? 0);
    if (A.intro) for (let k = 0; k < introSteps; k++) check(`intro ${k}/${introSteps}`, (A.intro.dur * k) / introSteps, true);
    for (const f of [0, 1, Math.floor(F / 3), Math.floor(F / 2), F - 1]) {
      draw(A, oa, L + f / fps, false);
      draw(B, ob, f / fps, false);
      const [d] = cmp(oa, ob);
      if (d) res.nonPeriodic.push(`${original.id} ${z.key}: frame ${f} one loop later – ${d} pixels`);
    }
  }
  return res;
}
