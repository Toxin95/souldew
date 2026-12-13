// Level caps in randomized runs (3.1 blocker): ticket #25 (HeartGold rando with +45 % trainer levels – "cap 13",
// Falkner's Staryu at 19, six deaths), T94 (Ultra Moon rando: the unmodified game's caps), a Black 2 rando ("cap 13,
// gym 1": the curated table won over the caps read from its trainers), and randomized FireRed/Emerald whose caps
// weren't read at all once UPR ZX had rewritten their parties. One cap everywhere: board, play view, rule checks, stream
// API, the challenge modes' first cap, Tight caps on top.
//
// The numbers below were measured on real games randomized with souldew's own build (UPR ZX 4.6.1 + bridge, the
// "Nuzlocke hard mode" preset with +45 % trainer levels, seed 424242) – see test/randocaps-upr.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '/vendor/htm-preact.mjs') return next(ROOT + 'node_modules/htm/preact/standalone.module.js', ctx);
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { uprLevel, levelChange, baseCap, isHgssRun } = await import('../shared/caps.mjs');
const { VANILLA_CAPS } = await import('../shared/routes.mjs');
const { levelCapOf } = await import('../shared/streamapi.mjs');
const { partySizes } = await import('../shared/live/romcaps.mjs');
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');
const WM = await import('../web/lib/modes.mjs');

const doc = () => {
  const d = new RunDoc('t');
  d._persistSoon = () => {};
  return d;
};
const rando = (pct, more = {}) => ({ enabled: true, values: { trainersLevelModified: pct !== 0, trainersLevelModifier: pct, ...more } });

test('UPR ZX\'s level change: min(100, round(level × (1 + pct / 100))), halves up – as measured in randomized games', () => {
  // HeartGold +45 % (trainer files read by id): Falkner 13 → 19 (#25: his Staryu at 19), Bugsy 17 → 25, Morty 25 → 36,
  // Clair 41 → 59, Lance 50 → 73 (72.5: half up), Red 88 → 100 (127.6, at most 100)
  assert.deepEqual([13, 17, 19, 25, 31, 35, 34, 41, 50, 88].map((l) => uprLevel(l, 45)), [19, 25, 28, 36, 45, 51, 49, 59, 73, 100]);
  // FireRed +45 % (read from the ROM): 14 21 24 29 43 43 47 50, champion 63 → 20 30 35 42 62 62 68 73, 91
  assert.deepEqual([14, 21, 24, 29, 43, 43, 47, 50, 63].map((l) => uprLevel(l, 45)), [20, 30, 35, 42, 62, 62, 68, 73, 91]);
  // Emerald +45 %: 15 19 24 29 31 33 42 46, champion 58 → 22 28 35 42 45 48 61 67, 84
  assert.deepEqual([15, 19, 24, 29, 31, 33, 42, 46, 58].map((l) => uprLevel(l, 45)), [22, 28, 35, 42, 45, 48, 61, 67, 84]);
  // Black 2 +45 %: 13 18 24 30 33 39 48 51, champion 59 → 19 26 35 44 48 57 70 74, 86
  assert.deepEqual([13, 18, 24, 30, 33, 39, 48, 51, 59].map((l) => uprLevel(l, 45)), [19, 26, 35, 44, 48, 57, 70, 74, 86]);
  // lower levels: −50 % halves (6.5 → 7), +20 % (Nuzlocke hard mode) – nothing for 0
  assert.deepEqual([uprLevel(13, -50), uprLevel(12, 20), uprLevel(25, 20), uprLevel(13, 0), uprLevel(100, 50), uprLevel(1, -50)], [7, 14, 30, 13, 100, 1]);
  // Java computes level * (1.0 + pct / 100.0) in doubles and rounds half up: the same doubles here, for every level and
  // percentage UPR accepts (the bridge passes integers, −50 … 50)
  for (let pct = -50; pct <= 50; pct++) {
    for (let l = 1; l <= 100; l++) {
      const x = l * (1 + pct / 100);
      assert.equal(uprLevel(l, pct), Math.min(100, Math.floor(x + 0.5)), `${l} ${pct}`);
    }
  }
});

test('the randomizer\'s level change from the run: only while randomized and switched on, totems on their own', () => {
  assert.deepEqual(levelChange({ randomizer: rando(45) }), { trainers: 45, totems: 0 });
  assert.equal(levelChange({ randomizer: rando(0) }), null);
  assert.equal(levelChange({ randomizer: { ...rando(45), enabled: false } }), null);
  assert.equal(levelChange({ randomizer: { enabled: true, values: { trainersLevelModified: false, trainersLevelModifier: 45 } } }), null);
  assert.deepEqual(levelChange({ randomizer: { enabled: true, values: { totemLevelsModified: true, totemLevelModifier: '-20' } } }), { trainers: 0, totems: -20 });
  assert.equal(levelChange(null), null);
  // a ROM hack keeps no table, randomized or not: only what its game says
  const hack = { game: { id: 'pokemon-black-2', hackId: 'blaze-black-2-redux' }, randomizer: rando(45) };
  assert.deepEqual(baseCap({ manifest: hack, badges: 0, badgesRead: true }), { cap: null, boss: null });
  assert.equal(baseCap({ manifest: hack, badges: 0, badgesRead: true, romcaps: { caps: [20, 25, 30, 35, 40, 45, 50, 55], final: null } }).source, 'rom');
  assert.deepEqual(baseCap(), { cap: null, boss: null });
});

const HG = { id: 'hg', mode: 'nuzlocke', players: { p1: { name: 'Lou' } }, game: { id: 'pokemon-heartgold', code: 'IPKS', system: 'nds' } };

test('HeartGold/SoulSilver rando (#25): Falkner\'s 13 with +45 % is 19 – on the strip, the routes list, the stream API, estimated', () => {
  assert.equal(isHgssRun(HG), true);
  const d = doc();
  d.set('rules', { levelCaps: 'warn' });
  d.set('live:p1', { badges: 0, at: Date.now() });
  // the unmodified game: unchanged
  assert.deepEqual(R.levelCap(d, HG, 'p1'), { cap: 13, boss: { key: 'falkner', name: 'Falkner' }, source: 'table' });
  const M = { ...HG, randomizer: rando(45) };
  assert.deepEqual(R.levelCap(d, M, 'p1'), { cap: 19, boss: { key: 'falkner', name: 'Falkner' }, source: 'scaled', pct: 45 });
  assert.deepEqual(levelCapOf(M, { levelCaps: 'warn' }, {}, 0, 'p1'), { cap: 19, boss: { key: 'falkner', name: 'Falkner' }, estimated: true, levelChange: 45 });
  // every boss of the route list, the same way (Lance 50 → 73, Red 88 → 100)
  const bosses = Object.fromEntries(R.progression(d, M).filter((x) => x.kind === 'boss').map((x) => [x.key, x]));
  for (const k of ['falkner', 'clair', 'lance', 'red']) assert.equal(bosses[k].cap, uprLevel(VANILLA_CAPS[k], 45), k);
  assert.equal(bosses.falkner.estimated, true);
  assert.equal(R.progression(d, HG).find((x) => x.key === 'falkner').cap, 13);
  assert.equal(R.progression(d, HG).find((x) => x.key === 'falkner').estimated, undefined);
  // the next boss as the badges and the board say: 5 badges → Jasmine 35 → 51; Pryce marked beaten later on
  d.set('live:p1', { badges: 5, at: Date.now() });
  assert.equal(R.levelCap(d, M, 'p1').cap, 51);
  // Tight caps on top of the changed cap – the strip, the list and the stream API alike
  d.set('rules', { levelCaps: 'warn', tightCaps: true });
  assert.deepEqual([R.levelCap(d, M, 'p1').cap, R.levelCap(d, M, 'p1').base, R.levelCap(d, M, 'p1').source], [46, 51, 'scaled']);
  assert.equal(R.progression(d, M).find((x) => x.key === 'jasmine').cap, 46);
  assert.equal(levelCapOf(M, { levelCaps: 'warn', tightCaps: true }, {}, 5, 'p1').cap, 46);
  // the challenge modes' first cap (the type lottery's pool) is the same cap
  d.set('rules', { levelCaps: 'warn' });
  assert.equal(WM.firstCap(d, M, 'p1'), 19);
  assert.equal(WM.firstCap(d, HG, 'p1'), 13);
  // a hack souldew has no list for: still none
  assert.deepEqual(R.levelCap(d, { ...M, patch: { name: 'sacred-gold.xdelta' } }, 'p1'), { cap: null, boss: null });
});

const B2 = { id: 'b2', mode: 'nuzlocke', players: { p1: { name: 'Lou' } }, game: { id: 'pokemon-black-2', code: 'IREO', system: 'nds' } };
// the caps read from that Black 2 rando (+45 %) by shared/live/romcaps.mjs
const B2_ROM = { caps: [19, 26, 35, 44, 48, 57, 70, 74], leaders: null, final: { name: 'Champion', cap: 86 } };

test('Black 2 rando: the caps read from its trainers win over the table; until they are there, the table changed by +45 %', () => {
  const d = doc();
  d.set('rules', { levelCaps: 'warn' });
  const M = { ...B2, randomizer: rando(45) };
  d.set('live:p1', { badges: 0, badgesRead: true, at: Date.now() });
  // not read yet: Cheren's 13 × 1.45 = 18.85 → 19, estimated
  assert.deepEqual(R.levelCap(d, M, 'p1'), { cap: 19, boss: { key: 'gym1', badge: 0, name: 'Gym 1' }, source: 'scaled', pct: 45, vanilla: true });
  assert.equal(WM.firstCap(d, M, 'p1'), 19);
  // read from the game: what its trainers have
  d.set('romcaps:p1', B2_ROM);
  assert.deepEqual(R.levelCap(d, M, 'p1'), { cap: 19, boss: { key: 'gym1', badge: 0, leader: null, name: 'Gym 1' }, source: 'rom' });
  d.set('live:p1', { badges: 6, badgesRead: true, at: Date.now() });
  assert.equal(R.levelCap(d, M, 'p1').cap, 70);
  const raw = { 'live:p1': { v: d.get('live:p1') }, 'romcaps:p1': { v: B2_ROM } };
  assert.deepEqual(levelCapOf(M, { levelCaps: 'warn' }, raw, 6, 'p1'), { cap: 70, boss: { key: 'gym7', name: 'Gym 7' } });
  // after the last badge the game's champion
  d.set('live:p1', { badges: 8, badgesRead: true, at: Date.now() });
  assert.deepEqual([R.levelCap(d, M, 'p1').cap, R.levelCap(d, M, 'p1').boss.key], [86, 'champion']);
  // randomized without a level change: the game's trainers too (a randomizer may add Pokémon to a boss's team)
  d.set('live:p1', { badges: 1, badgesRead: true, at: Date.now() });
  assert.equal(R.levelCap(d, { ...B2, randomizer: rando(0) }, 'p1').source, 'rom');
  // not randomized: the curated table as before, whatever was read
  assert.deepEqual(R.levelCap(d, B2, 'p1'), { cap: 18, boss: { key: 'gym2', badge: 1, name: 'Gym 2' }, source: 'table', vanilla: true });
  // badges not read from the game itself: the read caps wait, the table (changed) stands in
  d.set('live:p1', { badges: 1, at: Date.now() });
  assert.equal(R.levelCap(d, M, 'p1').source, 'scaled');
});

test('FireRed/Emerald rando: only the caps read from the game (no table) – Gen 1/2 rando: the table changed', () => {
  const d = doc();
  const FR = { id: 'fr', mode: 'nuzlocke', players: { p1: { name: 'Lou' } }, game: { id: 'pokemon-firered', code: 'BPRE', system: 'gba' }, randomizer: rando(45) };
  d.set('live:p1', { badges: 2, badgesRead: true, at: Date.now() });
  assert.deepEqual(R.levelCap(d, FR, 'p1'), { cap: null, boss: null });
  d.set('romcaps:p1', { caps: [20, 30, 35, 42, 62, 62, 68, 73], leaders: ['BROCK', 'MISTY', 'LT. SURGE', 'ERIKA', 'KOGA', 'SABRINA', 'BLAINE', 'GIOVANNI'], final: { name: 'Champion', cap: 91 } });
  const c = R.levelCap(d, FR, 'p1');
  assert.deepEqual([c.cap, c.source, c.boss.name], [35, 'rom', 'Lt. Surge (gym 3)']);
  // Crystal randomized with +20 %: Falkner 9 → 11, the Elite Four's Lance 50 → 60
  const CR = { id: 'cr', mode: 'nuzlocke', players: { p1: { name: 'Lou' } }, game: { id: 'pokemon-crystal', system: 'gbc' }, randomizer: rando(20) };
  d.set('live:p1', { badges: 0, at: Date.now() });
  assert.deepEqual([R.levelCap(d, CR, 'p1').cap, R.levelCap(d, CR, 'p1').source], [11, 'scaled']);
  d.set('live:p1', { badges: 8, at: Date.now() });
  assert.equal(R.levelCap(d, CR, 'p1').cap, 60);
});

test('a 3DS rando by its manifest alone (T94): Ultra Moon\'s caps with +20 % trainers and totems, Tight caps on top', () => {
  const d = doc();
  const UM = { id: 'um', mode: 'nuzlocke', players: { p1: { name: 'Lou' } }, game: { id: 'pokemon-ultra-moon', system: '3ds' },
    randomizer: rando(20, { totemLevelsModified: true, totemLevelModifier: 20 }) };
  d.set('live:p1', { badges: 0, trials: 0, at: Date.now() });
  // T94's example: Ilima's trial 12 → 14 (14.4)
  const c = R.levelCap(d, UM, 'p1');
  assert.deepEqual([c.cap, c.source, c.pct, c.boss.name], [14, 'scaled', 20, 'Trial: Ilima']);
  d.set('rules', { levelCaps: 'warn', tightCaps: true });
  assert.deepEqual([R.levelCap(d, UM, 'p1').cap, R.levelCap(d, UM, 'p1').base], [9, 14]);
  assert.deepEqual(levelCapOf(UM, { levelCaps: 'warn', tightCaps: true }, { 'live:p1': { v: { trials: 0 } } }, 0, 'p1'),
    { cap: 9, base: 14, tight: 5, boss: { key: 'trial1', name: 'Trial: Ilima' }, estimated: true, levelChange: 20 });
  assert.equal(R.capEstimateText(20).includes('+20 %'), true);
  assert.equal(R.capEstimateText(-15).includes('−15 %'), true);
});

test('caps of a GBA game whose parties UPR ZX wrote anew: 4 bytes after each party, the member size is still 16', () => {
  // (a randomized FireRed: "Brock" with 3 members at 0x8003ec, the next party 52 bytes on – 48 + 4)
  const list = [];
  let ptr = 0x800000;
  const counts = [2, 1, 2, 3, 1, 2, 4, 2, 1, 2, 3, 5, 2, 1, 2];
  counts.forEach((n, i) => {
    list.push({ id: i + 1, flags: 1, n, ptr });
    ptr += n * 16 + 4;
  });
  assert.deepEqual(partySizes(list), { 1: 16 });
  // the retail layout (no gap) still reads as it did
  ptr = 0x23c000;
  const retail = counts.map((n, i) => {
    const t = { id: i + 1, flags: 0, n, ptr };
    ptr += n * 8;
    return t;
  });
  assert.deepEqual(partySizes(retail), { 0: 8 });
});

test('the hint is said where the cap is shown: strip, board, routes list (an estimated cap is never shown bare)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = (f) => readFileSync(new URL(`../web/views/${f}`, import.meta.url), 'utf8');
  assert.match(src('session-info.mjs'), /source === 'scaled' \? capEstimateText\(pct\)/);
  assert.match(src('session-info.mjs'), /rs-est/);
  assert.match(src('board.mjs'), /board\.capEstimated/);
  assert.match(src('board.mjs'), /routes\.capEstimated/);
  assert.match(src('board.mjs'), /capEstimateText\(pct\)/);
});
