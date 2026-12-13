// Baked avatar frames (web/lib/cosmetics/frames/bake.mjs): a recipe's code layers evaluated offline into plain data, so a
// client that runs no downloaded code (the iPhone app) draws the very same pixels. Proves pixel equality for every layer
// kind that carries code, the free frames and – when the design sources are next to the checkout – every souldew+ frame,
// at every size class, every frame of the loop, the still and the intro; and that a client keeps only plain, well-formed
// data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { compileFrame, ART } from '../web/lib/cosmetics/frames/engine/index.mjs';
import { PARTS, bakedTime } from '../web/lib/cosmetics/frames/engine/core.mjs';
import { bakeRecipe, bakeRecipes, sizeClasses, proveBaked, hasCode } from '../web/lib/cosmetics/frames/bake.mjs';
import { encodeOps, readOps, encodeAnim, readAnim, cleanBaked, nearestBaked, BAKED_LAYER_TYPES, KEEP } from '../web/lib/cosmetics/frames/engine/baked.mjs';
import { od, noise2 } from '../web/lib/cosmetics/frames/recipe-lib.mjs';
import FREE from '../web/lib/cosmetics/content/frames-free.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ALL_SIZES = sizeClasses([1, 2, 3]);
const json = (v) => JSON.parse(JSON.stringify(v));

// every layer kind that can carry code, plus data effects drawn over / under them
const SYNTH = [
  {
    id: 'synth-paint', name: 'Synth Paint', seed: 7, loop: 2, still: 0.1, intro: { kind: 'trace', dur: 0.9 },
    pal: { o: '#000000', a: '#203040', b: '#405060', c: '#8090a0', d: '#e0e8f0', e: '#c04040' },
    layers: [
      ['ring', { d0: -1, d1: 2, ramp: ['a', 'b', 'c'], profile: 'round', outline: 'o', fn: (p) => (p.s > 0.6 && p.s < 0.7 ? 'e' : null) }],
      ['paint', { where: [2, 99], fn: (p, ctx) => (Math.abs(p.sd - (ctx.O - 1.5)) < 0.5 && Math.floor(p.along) % 3 === 0 ? 'd' : p.sd > ctx.O - 0.6 && p.s < 0.05 ? 'erase' : null) }],
      ['stamp', { art: 'gem5', map: { a: 'o', b: 'c', c: 'd', d: 'e', e: 'a' }, x: (ctx, sp) => ctx.G - sp.w - 1, y: (ctx) => Math.floor(ctx.O / 2) }],
      ['orn', { art: ['.d.', 'ded', '.d.'], at: 0.875, d: 1, map: { d: 'd', e: 'e' } }],
      ['live', { where: [-1, 2], only: (p) => p.ny < 0, fn: (p, t, ctx) => (od(p.x, p.y, 0.5 + 0.5 * Math.sin(Math.PI * 2 * (p.s * 3 - ctx.phase(t, 1)))) ? 'd' : null) }],
      ['glint', { every: 1, dur: 0.5, width: 1.5, map: { b: 'c', c: 'd' } }],
      ['sparkle', { n: 2, c: ['d', 'c'], every: 1, life: 0.3, d: 2 }],
    ],
    small: { layers: [['ring', { d0: -1, d1: 1, ramp: ['b'], profile: 'none', fn: (p) => (p.s < 0.25 ? 'c' : null) }], ['live', { where: [-1, 1], fn: (p, t, ctx) => (Math.floor(p.along + ctx.phase(t, 1) * ctx.geo.P) % 5 === 0 ? 'd' : null) }]] },
  },
  {
    id: 'synth-fire', name: 'Synth Fire', seed: 9, loop: 3, still: 1.5, shape: 'circle',
    pal: { o: '#000000', k: '#101010', f0: '#802010', f1: '#e06020', f2: '#f8d070', s: '#ffffff' },
    layers: [
      ['ring', { d0: -1, d1: 1, ramp: ['k'], profile: 'none', outline: 'o' }],
      ['flame', { base: 1, h: 4, ramp: ['f2', 'f1', 'f0'], weight: (s) => 0.6 + 0.4 * Math.cos(Math.PI * 2 * s), keep: (p) => p.s < 0.3 || p.s > 0.45, speed: 1.5 }],
      ['fall', { n: 5, art: ['drop'], map: { d: 's', c: 'f2' }, vy: -1, zone: (p) => p.ny < 0.2, cycles: [1, 2] }],
      ['draw', { clip: 0.5, fn: (t, ctx, plot) => { const [x, y] = ctx.geo.at(ctx.phase(t, 1), ctx.O - 1.5); plot(x, y, 's'); plot(x + 1, y, 'f2', true); } }],
    ],
    small: { shape: 'circle', layers: [['ring', { d0: -1, d1: 1, ramp: ['f0', 'f1'], profile: 'bevel' }], ['draw', { fn: (t, ctx, plot) => plot(...ctx.geo.at(ctx.phase(t, 1), 1), 'f2') }]] },
  },
  {
    id: 'synth-noise', name: 'Synth Noise', seed: 11, loop: 1, intro: { kind: 'grow' },
    pal: { o: '#000000', a: '#334455', b: '#556677', c: '#8899aa' },
    layers: [['live', { where: [-2, 99], fn: (p, t, ctx) => { const n = noise2(p.along * 0.2 - ctx.phase(t, 1) * 4, p.sd * 0.4, 11, 4); return n > 0.6 ? 'c' : n > 0.45 ? 'b' : p.sd < 1 ? 'a' : null; } }]],
  },
];
assert.ok(ART.gem5 && ART.drop, 'the sprite library has the gem the synthetic stamp uses');

test('ops and animation strings round-trip; malformed data throws', () => {
  const ops = [{ i: 3, col: 1, orn: false }, { i: 4, col: 1, orn: false }, { i: 5, col: 1, orn: false }, { next: true }, { i: 2, col: 255, orn: true }, { i: 40, erase: true }, { i: 41, erase: true }];
  const s = encodeOps(ops);
  assert.equal(s, '@3b3!@2^@40_2');
  const got = [];
  readOps(s, 64, { put: (i, col, orn) => got.push({ i, col, orn }), erase: (i) => got.push({ i, erase: true }), next: () => got.push({ next: true }) });
  assert.deepEqual(got, ops);
  for (const bad of ['@99a', 'a.', '!3', '@', 'b0', 'x', '+70a']) assert.throws(() => readOps(bad, 64, { put() {}, erase() {}, next() {} }), Error, bad);
  const frames = [[[5, 1], [9, 255]], [], [[5, 1]], [[5, 2], [6, 2], [7, 2]]];
  for (const still of [null, [[6, 0]]]) {
    const { px, anim } = encodeAnim(frames, still);
    const a = readAnim(px, anim, 4, 64, !!still);
    const expect = (f, w) => { const fr = a.frame(f); const m = new Map([...a.px].map((i, k) => [i, fr[k]])); for (const [i, c] of w) assert.equal(m.get(i), c); for (const [i, c] of m) if (!w.some(([j]) => j === i)) assert.equal(c, KEEP, `pixel ${i} unchanged`); };
    frames.forEach((w, f) => expect(f, w));
    if (still) expect(-1, still);
  }
  const { px, anim } = encodeAnim(frames, null);
  assert.throws(() => readAnim(px, anim, 5, 64, false), Error, 'frame count must match');
  assert.throws(() => readAnim([60, 10], anim, 4, 64, false), Error, 'pixels outside the canvas');
});

test('every code layer kind, the free frames: baked data draws the same pixels at every size, frame, still and intro', () => {
  let frames = 0, pixels = 0;
  for (const r of [...SYNTH, ...FREE]) {
    const { recipe } = bakeRecipe(r, { sizes: ALL_SIZES });
    assert.equal(hasCode(recipe), false, `${r.id}: no code left`);
    const [kept] = cleanBaked([json(recipe)]);
    assert.ok(kept, `${r.id}: a client keeps the baked recipe`);
    const proof = proveBaked(r, kept, ALL_SIZES);
    assert.deepEqual(proof.failures, [], `${r.id}: identical pixels`);
    assert.equal(proof.maxChannel, 0);
    frames += proof.frames;
    pixels += proof.pixels;
  }
  assert.ok(frames > 1000 && pixels > 1e6, `compared ${frames} frames, ${pixels} pixels`);
});

test('baked time: frames on the loop grid, the still keeps its own frame, unbaked sizes draw at the nearest baked one', () => {
  const bake = { fps: 12, frames: 24 };
  assert.deepEqual(bakedTime(bake, 0.5), { t: 0.5, f: 6 });
  assert.deepEqual(bakedTime(bake, 0.54), { t: 0.5, f: 6 });
  assert.deepEqual(bakedTime(bake, 2.5), { t: 0.5, f: 6 }, 'the loop repeats');
  assert.deepEqual(bakedTime({ ...bake, still: true }, 0.1, 0.1), { t: 0.1, f: -1 });
  const sizes = sizeClasses([2, 3]);
  const { recipe } = bakeRecipe(SYNTH[0], { sizes });
  assert.deepEqual(nearestBaked(recipe, 40, 6, false), { N: 40, O: 6 });
  assert.deepEqual(nearestBaked(recipe, 56, 8, false), { N: 46, O: 6 });
  assert.deepEqual(nearestBaked(recipe, 14, 2, true), { N: 16, O: 2 });
  assert.throws(() => compileFrame(recipe, { N: 56, O: 8 }), /not baked for 56:8:l/);
});

test('a client keeps only plain, well-formed baked data', () => {
  const { recipe } = bakeRecipe(SYNTH[0], { sizes: sizeClasses([2]) });
  const ok = json(recipe);
  assert.equal(cleanBaked([ok]).length, 1);
  assert.ok(BAKED_LAYER_TYPES.every((t) => PARTS[t]), 'every allowed layer type is an engine part');
  const variants = {
    'a function': (r) => { r.layers[0][1].fn = () => 1; },
    'code-shaped params': (r) => { r.layers[0][1].fn = 'p => 1'; },
    'a draw layer': (r) => { r.layers.push(['draw', {}]); },
    'an unknown layer': (r) => { r.layers.push(['eval', {}]); },
    'a stamp with a computed position': (r) => { r.layers.push(['stamp', { art: 'gem5', x: 'ctx.G', y: 1 }]); },
    'a bad size key': (r) => { r.layers.find(([t]) => t === 'baked')[1].sizes['40:6:x'] = {}; },
    'a small size in the large layers': (r) => { r.layers.find(([t]) => t === 'baked')[1].sizes['20:2:s'] = {}; },
    'ops that are not a string': (r) => { Object.values(r.layers.find(([t]) => t === 'baked')[1].sizes)[0].ops = [1, 2]; },
    'a wrong frame count': (r) => { r.baked.frames = 0; },
    'an odd colour': (r) => { r.pal.a = 'url(x)'; },
    'a bad id': (r) => { r.id = '../x'; },
    'no small variant': (r) => { delete r.small; },
    'a class instance': (r) => { r.layers[0][1].when = new Date(); },
    'baked layers without the frame grid': (r) => { delete r.baked; },
  };
  for (const [what, spoil] of Object.entries(variants)) {
    const r = json(recipe);
    spoil(r);
    assert.equal(cleanBaked([r]).length, 0, what);
  }
  assert.deepEqual(cleanBaked('[]'), []);
});

// the souldew+ frames themselves – premium content, not in this repository: from the design sources next to the checkout
const DESIGN = process.env.SLS_PLUS_DESIGN || join(ROOT, '..', 'design-plus', 'design', 'plus');
const haveDesign = existsSync(join(DESIGN, 'frames', 'recipes', 'index.mjs'));
test('every souldew+ frame: the pack\'s baked files draw exactly what frames.mjs draws', { skip: haveDesign ? false : 'no design sources (set SLS_PLUS_DESIGN)', timeout: 600000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'souldew-baked-test-'));
  try {
    const src = join(dir, 'source');
    const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'plus-dev-pack.mjs'), '--design', DESIGN, '--source', src], { encoding: 'utf8' });
    if (r.status === 3) { t.skip(`the design sources don't match this checkout – ${r.stderr.trim()}`); return; }
    assert.equal(r.status, 0, r.stderr);
    const contents = JSON.parse(readFileSync(join(src, 'contents.json'), 'utf8'));
    assert.equal(contents.frames.baked.length, contents.frames.ids.length, 'one baked file per frame');
    const mod = join(dir, 'frames.mjs');
    writeFileSync(mod, readFileSync(join(src, 'frames.mjs'), 'utf8').replaceAll("'@cosmetics/", `'${pathToFileURL(join(ROOT, 'web', 'lib', 'cosmetics')).href}/`));
    const { RECIPES } = await import(pathToFileURL(mod).href);
    const baked = cleanBaked(readdirSync(join(src, 'frames')).map((f) => JSON.parse(readFileSync(join(src, 'frames', f), 'utf8'))));
    assert.equal(baked.length, RECIPES.length, 'a client keeps every baked frame');
    const byId = new Map(baked.map((b) => [b.id, b]));
    const sizes = sizeClasses([2, 3]);
    const sum = { frames: 0, pixels: 0, differing: 0, maxChannel: 0, failures: [] };
    for (const rec of RECIPES) {
      const p = proveBaked(rec, byId.get(rec.id), sizes);
      for (const k of ['frames', 'pixels', 'differing']) sum[k] += p[k];
      sum.maxChannel = Math.max(sum.maxChannel, p.maxChannel);
      sum.failures.push(...p.failures);
    }
    t.diagnostic(`${RECIPES.length} frames × ${sizes.length} sizes: ${sum.frames} pictures, ${sum.pixels} pixels, ${sum.differing} differ, max channel difference ${sum.maxChannel}`);
    assert.deepEqual(sum.failures.slice(0, 5), []);
    assert.equal(sum.differing, 0);
    // the same list once more through bakeRecipes: deterministic
    const again = bakeRecipes(RECIPES.slice(0, 3), { sizes });
    assert.deepEqual(again.recipes, RECIPES.slice(0, 3).map((x) => byId.get(x.id)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('worker host: takes baked recipes as data (checked again), draws them; a size it lacks at the nearest baked one', async () => {
  const out = [];
  const prev = globalThis.self;
  globalThis.self = { postMessage: (m) => out.push(m), onmessage: null };
  try {
    const { host } = await import('../web/lib/cosmetics/frames/worker-host.mjs');
    host(FREE);
    const { recipe } = bakeRecipe(SYNTH[0], { sizes: sizeClasses([2]) });
    const spoiled = { ...json(recipe), id: 'spoiled', layers: [['draw', { fn: 'x' }]] };
    const send = (m) => globalThis.self.onmessage({ data: m });
    send({ op: 'recipes', recipes: [json(recipe), spoiled, { ...json(recipe), id: 'plain' }] });
    let puts = 0;
    const canvas = () => ({ width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: () => puts++ }) });
    send({ op: 'mount', id: 1, recipe: 'synth-paint', canvas: canvas(), N: 40, O: 6, small: false });
    send({ op: 'mount', id: 2, recipe: 'synth-paint', canvas: canvas(), N: 58, O: 8, small: false });
    send({ op: 'mount', id: 3, recipe: 'spoiled', canvas: canvas(), N: 40, O: 6, small: false });
    const meta = (id) => out.find((m) => m.op === 'meta' && m.id === id);
    assert.deepEqual([meta(1).N, meta(1).O, meta(1).G, meta(1).animated], [40, 6, 52, true]);
    assert.deepEqual([meta(2).N, meta(2).O], [46, 6], 'drawn at the nearest baked size');
    assert.ok(out.some((m) => m.op === 'missing' && m.id === 3), 'a recipe that isn\'t clean data is never kept');
    send({ op: 'draw', id: 1, t: 0.3, noIntro: true });
    assert.equal(puts, 1);
    // the free 'plain' is the app's own: a baked recipe of the same id never replaces it
    send({ op: 'mount', id: 4, recipe: 'plain', canvas: canvas(), N: 40, O: 6, small: false });
    assert.equal(meta(4).animated, false);
  } finally {
    globalThis.self = prev;
  }
});
