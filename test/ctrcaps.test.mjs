// 3DS level caps (3.0.3): X/Y and Omega Ruby/Alpha Sapphire by the badges the game keeps in its Misc block, Sun/Moon
// and Ultra Sun/Ultra Moon – no badges there – by the island challenge's trials passed (their Z-Crystals in the bag).
// The run's cap, the stream API's, and a randomizer that changed the bosses' levels saying so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { vanillaCapFor, gymCapsFamily, trialsPassed, capsByTrials, TRIAL_CRYSTALS } from '../shared/routes.mjs';
import { levelCapOf } from '../shared/streamapi.mjs';
import { findEntry } from '../shared/live/parse.mjs';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');
const TABLE = JSON.parse(readFileSync(new URL('../shared/data/addresses.json', import.meta.url), 'utf8'));

const doc = () => {
  const d = new RunDoc('t');
  d._persistSoon = () => {};
  return d;
};
const run = (id) => ({ id: 'r', mode: 'nuzlocke', players: { p1: { name: 'Lou' } }, game: { id, system: '3ds' } });

test('3DS cap families: each game to its family, Gen 7 counted by trials', () => {
  for (const [id, f] of [['pokemon-x', 'xy'], ['pokemon-y', 'xy'], ['pokemon-omega-ruby', 'oras'], ['pokemon-alpha-sapphire', 'oras'],
    ['pokemon-sun', 'sm'], ['pokemon-moon', 'sm'], ['pokemon-ultra-sun', 'usum'], ['pokemon-ultra-moon', 'usum']]) assert.equal(gymCapsFamily(id), f, id);
  assert.deepEqual(['xy', 'oras', 'sm', 'usum', 'bw'].map(capsByTrials), [false, false, true, true, false]);
  // every cap has its boss, every trial its own crystal
  for (const f of ['xy', 'oras']) assert.equal(vanillaCapFor(f, 7).boss.leader !== undefined, true, f);
  assert.equal(new Set(TRIAL_CRYSTALS.sm).size, 11);
  assert.equal(new Set(TRIAL_CRYSTALS.usum).size, 12);
});

test('X/Y, Omega Ruby/Alpha Sapphire: the gym aces by badges, then the Elite Four', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => vanillaCapFor('xy', b).cap), [12, 25, 32, 34, 37, 42, 48, 59]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map((b) => vanillaCapFor('oras', b).cap), [14, 16, 21, 28, 30, 35, 45, 46]);
  assert.deepEqual(vanillaCapFor('xy', 0), { cap: 12, boss: { key: 'gym1', badge: 0, leader: 'Viola' } });
  assert.deepEqual(vanillaCapFor('oras', 8), { cap: 55, boss: { key: 'elite four', name: 'Elite Four' } });
  assert.equal(vanillaCapFor('xy', 8).cap, 65);

  const d = doc();
  d.set('live:p1', { badges: 3, at: Date.now() });
  const c = R.levelCap(d, run('pokemon-y'), 'p1');
  assert.equal(c.cap, 34);
  assert.equal(c.vanilla, true);
  assert.match(c.boss.name, /Ramos/);
  assert.equal(c.source, 'table');
  assert.equal(levelCapOf(run('pokemon-omega-ruby'), { levelCaps: 'warn' }, {}, 0).cap, 14);
});

test('Sun/Moon, Ultra Sun/Ultra Moon: the trials passed pick the next totem or kahuna', () => {
  // Ilima's entry is his trial's totem (T95), a kahuna's is a grand trial, Ultra Sun/Ultra Moon's Mina a captain's trial
  assert.deepEqual(vanillaCapFor('sm', 0), { cap: 12, boss: { key: 'trial1', name: 'Ilima', trial: 'totem' } });
  assert.deepEqual(vanillaCapFor('sm', 1), { cap: 15, boss: { key: 'trial2', name: 'Hala', trial: 'grand' } });
  assert.deepEqual(vanillaCapFor('sm', 10), { cap: 45, boss: { key: 'trial11', name: 'Vast Poni Canyon', trial: 'totem' } });
  assert.deepEqual(vanillaCapFor('sm', 11), { cap: 55, boss: { key: 'elite four', name: 'Elite Four' } });
  assert.deepEqual(vanillaCapFor('usum', 10), { cap: 55, boss: { key: 'trial11', name: 'Mina', trial: 'trial' } });
  assert.deepEqual(vanillaCapFor('usum', 12), { cap: 57, boss: { key: 'elite four', name: 'Elite Four' } });
  // Steelium Z (Molayne) and Sun/Moon's Fairium Z (Mina's gift) are no trial
  assert.equal(trialsPassed('sm', [807, 813, 817, 824]), 2);
  assert.equal(trialsPassed('usum', [807, 813, 824]), 3);

  const d = doc();
  const M = run('pokemon-moon');
  // the badge count isn't what counts there: without the trials read, no cap rather than a wrong one
  d.set('live:p1', { badges: 0, at: Date.now() });
  assert.deepEqual(R.levelCap(d, M, 'p1'), { cap: null, boss: null });
  assert.equal(levelCapOf(M, { levelCaps: 'warn' }, { 'live:p1': { v: { badges: 0 } } }, 0, 'p1'), null);
  d.set('live:p1', { badges: 0, trials: 2, at: Date.now() });
  assert.deepEqual(R.levelCap(d, M, 'p1'), { cap: 20, boss: { key: 'trial3', name: 'Trial: Lana', trial: 'totem' }, source: 'table', vanilla: true });
  assert.deepEqual(levelCapOf(M, { levelCaps: 'warn' }, { 'live:p1': { v: { trials: 2 } } }, 0, 'p1'), { cap: 20, boss: { key: 'trial3', name: 'Trial: Lana' } });
  d.set('live:p1', { badges: 0, trials: 1, at: Date.now() });
  assert.equal(R.levelCap(d, M, 'p1').boss.name, 'Grand trial: Hala');
});

test('the trials go into the run with each snapshot and stay while one comes without them (a battle)', () => {
  const d = doc();
  const M = run('pokemon-ultra-moon');
  const mon = { key: 'k1', species: 722, nickname: 'Rowlet', level: 9, hp: 25, maxHp: 25 };
  R.applySnapshot(d, M, 7, 'p1', { source: 'live', party: [mon], trials: 1 });
  assert.equal(d.get('live:p1').trials, 1);
  R.applySnapshot(d, M, 7, 'p1', { source: 'live', party: [mon] });
  assert.equal(d.get('live:p1').trials, 1);
  assert.equal(R.levelCap(d, M, 'p1').cap, 16);
});

test('a randomizer that changed the bosses’ levels (T94): the unmodified game’s cap changed by its level change, marked as estimated', () => {
  const d = doc();
  d.set('live:p1', { badges: 1, at: Date.now() });
  const rnd = (id, values) => ({ ...run(id), randomizer: { enabled: true, values } });
  // X: Grant's 25, +20 % → 30 – in the app and the stream API alike, Tight caps on top
  const x20 = rnd('pokemon-x', { trainersLevelModified: true, trainersLevelModifier: 20 });
  assert.deepEqual(R.levelCap(d, x20, 'p1'), { cap: 30, boss: { key: 'gym2', badge: 1, leader: 'Grant', name: 'Grant (gym 2)' }, source: 'scaled', pct: 20, vanilla: true });
  assert.deepEqual(levelCapOf(x20, { levelCaps: 'warn' }, {}, 1, 'p1'), { cap: 30, boss: { key: 'gym2', name: 'Grant (gym 2)' }, estimated: true, levelChange: 20 });
  d.set('rules', { levelCaps: 'warn', tightCaps: true });
  assert.deepEqual([R.levelCap(d, x20, 'p1').cap, R.levelCap(d, x20, 'p1').base], [25, 30]);
  assert.deepEqual(levelCapOf(x20, { levelCaps: 'warn', tightCaps: true }, {}, 1, 'p1'), { cap: 25, base: 30, tight: 5, boss: { key: 'gym2', name: 'Grant (gym 2)' }, estimated: true, levelChange: 20 });
  d.set('rules', { levelCaps: 'warn' });
  // switched off or 0: the unmodified game's – exact then
  assert.deepEqual(R.levelCap(d, rnd('pokemon-x', { trainersLevelModified: true, trainersLevelModifier: 0 }), 'p1').cap, 25);
  assert.equal(R.levelCap(d, rnd('pokemon-x', { trainersLevelModified: false, trainersLevelModifier: 20 }), 'p1').source, 'table');
  // Ultra Moon: a totem's battle goes by the totem level change, a kahuna's grand trial and Mina's trial by the trainers'
  const um = rnd('pokemon-ultra-moon', { trainersLevelModified: true, trainersLevelModifier: 10, totemLevelsModified: true, totemLevelModifier: 30 });
  const at = (trials) => {
    d.set('live:p1', { badges: 0, trials, at: Date.now() });
    return R.levelCap(d, um, 'p1');
  };
  assert.deepEqual([at(0).cap, at(0).pct], [16, 30], 'Totem Gumshoos 12 × 1.3 = 15.6 → 16');
  assert.deepEqual([at(1).cap, at(1).pct], [18, 10], 'Hala 16 × 1.1 = 17.6 → 18');
  assert.deepEqual([at(10).cap, at(10).pct], [61, 10], 'Mina 55 × 1.1 = 60.5 → 61');
  assert.deepEqual([at(12).cap, at(12).pct], [63, 10], 'Elite Four 57 × 1.1 = 62.7 → 63');
  // only the totems changed: the kahunas stay exact
  const totemsOnly = rnd('pokemon-ultra-moon', { totemLevelsModified: true, totemLevelModifier: -10 });
  d.set('live:p1', { badges: 0, trials: 1, at: Date.now() });
  assert.equal(R.levelCap(d, totemsOnly, 'p1').source, 'table');
  assert.equal(R.levelsChanged({ randomizer: { enabled: true, values: { totemLevelsModified: true, totemLevelModifier: -10 } } }), true);
  assert.equal(R.levelsChanged({ randomizer: { enabled: false, values: { trainersLevelModified: true, trainersLevelModifier: 20 } } }), false);
});

test('X/Y, ORAS: the badges byte is the Misc block’s (+0xC, PKHeX Misc6) at the Misc address checked live', () => {
  // the money cheat's Misc blocks (shared/live/cheats.mjs CTR, checked live in Y 1.0 and Omega Ruby 1.0): the badge byte
  // the reader takes sits 0xC behind each
  const y = findEntry(TABLE, { platform: '3ds', titleId: '0004000000055E00' });
  const or = findEntry(TABLE, { platform: '3ds', titleId: '000400000011C400' });
  const badgesOf = (e) => (e.partyAddrs || []).map((a) => a.badges).filter(Boolean).map((h) => parseInt(h, 16));
  assert.ok(badgesOf(y).includes(0x08c67554 + 0x3140 + 0xc), 'Y 1.0');
  assert.ok(badgesOf(or).includes(0x08c6ac80 + 0x3148 + 0xc), 'Omega Ruby 1.0');
  // (the updates' – X/Y 1.5, ORAS 1.4 – move by the same distance as their bag)
  for (const e of [y, or]) for (const a of e.partyAddrs) assert.equal(parseInt(a.badges, 16) - parseInt(a.bag, 16), e === y ? 0x314c : 0x3154, a.version);
});
