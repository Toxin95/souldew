// The challenge modes (3.1, shared/modes.mjs, web/lib/run.mjs, web/lib/modes.mjs): every rule as a pure function, the
// state derived from the run document, the host's seeded draws (the same seed and candidates give the same pick), what
// a death sets off and how undoing it takes that back, the interactions (the roulette over the bomb, Random link's
// victim being the pick), the signed draws, older partners (run pack @6, `app:<slot>`) and runs from before 3.1, which
// behave exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { generateKeyPairSync, sign, createPublicKey } from 'node:crypto';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '/vendor/htm-preact.mjs') return next(ROOT + 'node_modules/htm/preact/standalone.module.js', ctx);
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});

const M = await import('../shared/modes.mjs');
const { rulesWithDefaults, DEFAULT_RULES } = await import('../shared/rules.mjs');
const { packFormatOf, PACK_FORMATS, PACK_FORMAT, PACK_FORMAT_MODES, PACK_FORMAT_TMS, packFormatState } = await import('../shared/runpack.mjs');
const { PACK_FORMATS: CODE_FORMATS } = await import('../web/lib/invitecode.mjs');
const H = await import('../shared/hostrules.mjs');
const { livesLeft, deathsIn } = await import('../shared/lives.mjs');
const { hardCapWant } = await import('../shared/live/hardcap.mjs');
const { isBossTrainer, GEN3_BOSS_CLASSES } = await import('../shared/live/bosses.mjs');
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');
const WM = await import('../web/lib/modes.mjs');
const WH = await import('../web/lib/hostrules.mjs');

const HG = { id: 'run1', game: { code: 'IPKE', system: 'nds' } };
const SOLO = { ...HG, mode: 'nuzlocke', players: { p1: { name: 'Lou' } } };
const PAIR = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' } } };
const TRIO = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' }, p3: { name: 'Kai' } } };
const TOGETHER = { ...PAIR, mode: 'together' };

function mkDoc(rules, by = 'a') {
  const d = new RunDoc('t');
  d.by = by;
  d._persistSoon = () => {};
  if (rules) d.set('rules', rules);
  return d;
}
let clock = Date.now();
const at = (fn) => {
  const real = Date.now;
  clock += 1000;
  Date.now = () => clock;
  try {
    return fn();
  } finally {
    Date.now = real;
  }
};
const status = (d) => d.get('run:status', null);
const slotsOf = (m) => Object.keys(m.players);

/** A doc where every player caught the same six areas (a1…a6), all in their teams. */
function teams(m, rules, { n = 6, badges = 0 } = {}) {
  const d = mkDoc(rules);
  const areas = Array.from({ length: n }, (_, i) => `a${i + 1}`);
  let k = 0;
  for (const s of slotsOf(m)) {
    for (const a of areas) d.set(`enc:${a}:${s}`, { outcome: 'caught', species: 16 + (k % 100), key: `${s}-${a}`, at: 1000 + k++, level: 10 });
    d.set(`party:${s}`, areas.slice(0, 6));
    d.set(`live:${s}`, { badges, party: [], at: Date.now() });
  }
  return { d, areas };
}
const st = (d, m) => R.modeStateOf(d, m);
const die = (d, m, area, slot, o = {}) => at(() => R.markDead(d, m, area, { slot, ...o }));

// ---- rules, defaults, older apps ------------------------------------------------------------------------------------

test('rules: every mode off by default, runs from before 3.1 have none, Play together can never have one', () => {
  for (const k of M.NEW_MODES) assert.equal(DEFAULT_RULES[k], false, k);
  assert.equal(DEFAULT_RULES.rouletteRespin, true);
  assert.equal(DEFAULT_RULES.bombBlast, 'run');
  assert.deepEqual(M.activeModes(rulesWithDefaults({}, 'soullink')), [], 'a run from before: nothing on');
  assert.deepEqual(M.activeModes(rulesWithDefaults({ lives: 5 }, 'soullink')), ['lives']);
  const all = Object.fromEntries(M.NEW_MODES.map((k) => [k, true]));
  assert.deepEqual(M.activeModes(rulesWithDefaults(all, 'soullink')), M.NEW_MODES);
  assert.deepEqual(M.activeModes(rulesWithDefaults(all, 'nuzlocke'), 'nuzlocke'), M.NEW_MODES.filter((k) => k !== 'randomLink'), 'Random link: SoulLink only');
  const t = rulesWithDefaults({ ...all, lives: 9 }, 'together');
  for (const k of M.NEW_MODES) assert.equal(t[k], false, `together: ${k} fixed off`);
  assert.deepEqual(M.activeModes(t, 'together'), []);
  assert.ok(M.MODE_RULE_KEYS.every((k) => H.SOULLINK_RULE_KEYS.includes(k)), 'the host sets every mode rule');
  assert.equal(M.usesNewModes({ lives: 3 }), false, 'the lives rule alone needs no 3.1');
  assert.equal(M.usesNewModes({ randomLink: true }, 'nuzlocke'), false);
  assert.equal(M.usesNewModes({ tightCaps: true }, 'nuzlocke'), true);
});

test('older apps: a run with a mode travels as run pack @6 ("update to 3.1.0"), every other run keeps its format', () => {
  assert.deepEqual(packFormatOf({ mode: 'soullink', rules: { roulette: true } }), { format: PACK_FORMAT_MODES, minVersion: '3.1.0' });
  assert.deepEqual(packFormatOf({ mode: 'nuzlocke', rules: { tightCaps: true } }), { format: PACK_FORMAT_MODES, minVersion: '3.1.0' });
  assert.deepEqual(packFormatOf({ mode: 'soullink', rules: { lives: 4 } }), { format: PACK_FORMAT }, 'lives alone: as before');
  assert.deepEqual(packFormatOf({ mode: 'soullink', rules: { startAtBalls: true } }).format, PACK_FORMAT_TMS, 'as before');
  assert.equal(packFormatOf({ mode: 'together', rules: { roulette: true } }).format, 'soullink-studio/run-pack@5', 'Play together: no modes');
  assert.ok(PACK_FORMATS.includes(PACK_FORMAT_MODES));
  assert.deepEqual(CODE_FORMATS, PACK_FORMATS, 'the code invite reads the same formats');
  // a 3.0 app (formats @1–@5) calls an @6 pack newer – it says to update instead of building another game
  const old = (p) => (['@1', '@2', '@3', '@4', '@5'].some((f) => p.format.endsWith(f)) ? 'ok' : /run-pack@\d+$/.test(p.format) ? 'newer' : 'invalid');
  assert.equal(old({ format: PACK_FORMAT_MODES }), 'newer');
  assert.equal(packFormatState({ format: PACK_FORMAT_MODES }), 'ok');
});

test('older partners mid-run: the board knows whose app has the modes (app:<slot>), announcing is once', () => {
  const d = mkDoc({});
  assert.deepEqual(WM.modesUnknownTo(d, PAIR), ['p1', 'p2']);
  WM.announceModes(d, 'p1');
  assert.deepEqual(WM.modesUnknownTo(d, PAIR), ['p2'], 'a 3.0 partner never writes it');
  const t0 = d.entries['app:p1'].t;
  WM.announceModes(d, 'p1');
  assert.equal(d.entries['app:p1'].t, t0, 'no second write');
  WM.announceModes(d, 'p2');
  assert.deepEqual(WM.modesUnknownTo(d, PAIR), []);
});

test('rule helpers: Tight caps switches level caps on, the bomb\'s lives option needs lives, numbers stay in range', () => {
  assert.equal(M.withModeRules({ levelCaps: false }, { tightCaps: true }).levelCaps, true);
  assert.equal(M.withModeRules({ levelCaps: false }, { tightCaps: true }, 'nuzlocke').levelCaps, 'warn');
  assert.equal(M.withModeRules({ levelCaps: 'strict' }, { tightCaps: true }, 'nuzlocke').levelCaps, 'strict');
  assert.equal(M.withModeRules({ lives: 0 }, { bombBlast: 'lives' }).bombBlast, 'run');
  assert.equal(M.withModeRules({ lives: 5 }, { bombBlast: 'lives', bombLives: 50 }).bombLives, M.BOMB_LIVES_MAX);
  assert.equal(M.bombBlastOf({ bombBlast: 'lives', lives: 0 }), 'run');
  assert.equal(M.tightCap(20, { tightCaps: true }), 15);
  assert.equal(M.tightCap(4, { tightCaps: true }), 1, 'never below 1');
  assert.equal(M.tightCap(20, { tightCaps: false }), 20);
  assert.equal(M.tightCap(null, { tightCaps: true }), null);
});

// ---- seeded draws ---------------------------------------------------------------------------------------------------

test('draws: the same seed gives the same pick everywhere, different salts draw independently, picks spread', () => {
  assert.equal(M.drawIndex(6, 'abc', 'roulette'), M.drawIndex(6, 'abc', 'roulette'));
  const counts = Array(6).fill(0);
  for (let i = 0; i < 6000; i++) counts[M.drawIndex(6, `s${i}`, 'roulette')]++;
  assert.ok(counts.every((c) => c > 800 && c < 1200), `roughly even: ${counts}`);
  assert.equal(M.drawIndex(0, 'x'), -1);
  assert.notEqual(M.newSeed(), M.newSeed());
});

// ---- Hardcore Roulette ----------------------------------------------------------------------------------------------

test('roulette: spins once every team holds six linked groups, picks one of them, spins again after the next badge', () => {
  const { d, areas } = teams(PAIR, { roulette: true }, { n: 5 });
  assert.equal(M.rouletteDue(st(d, PAIR)), null, 'five linked groups: not full yet');
  d.set('enc:a6:p1', { outcome: 'caught', species: 1, key: 'p1-a6', at: 5 });
  d.set('enc:a6:p2', { outcome: 'caught', species: 4, key: 'p2-a6', at: 6 });
  d.set('party:p1', [...areas, 'a6']);
  assert.equal(M.rouletteDue(st(d, PAIR)), null, 'only in one team');
  d.set('party:p2', [...areas, 'a6']);
  assert.equal(M.rouletteDue(st(d, PAIR)), 'full');
  const v = M.drawRoulette(st(d, PAIR), 'seed-1', { reason: 'full', at: 1 });
  assert.equal(v, M.drawRoulette(st(d, PAIR), 'seed-1', { reason: 'full', at: 1 }) && v);
  assert.deepEqual(M.drawRoulette(st(d, PAIR), 'seed-1', { reason: 'full', at: 1 }), v, 'deterministic');
  assert.ok(v.cands.includes(v.area) && v.cands.length === 6 && v.seq === 1 && v.badges === 0);
  d.set('draw:roulette', v);
  assert.equal(M.rouletteDue(st(d, PAIR)), null);
  d.set('live:p1', { badges: 1, party: [] });
  assert.equal(M.rouletteDue(st(d, PAIR)), null, 'SoulLink: once the last player has the badge');
  d.set('live:p2', { badges: 1, party: [] });
  assert.equal(M.rouletteDue(st(d, PAIR)), 'badge');
  assert.equal(M.drawRoulette(st(d, PAIR), 's2').seq, 2);
  d.set('rules', { roulette: true, rouletteRespin: false });
  assert.equal(M.rouletteDue(st(d, PAIR)), null, 'spin only once');
  // a dead or boxed group is no candidate
  const s = st(d, PAIR);
  s.pairs.a1 = { state: 'dead' };
  assert.ok(!M.linkedTeam(s).includes('a1'));
});

test('roulette: the pick falls → the run is over (lives don\'t help), undo reopens it, "play on" doesn\'t end it again', () => {
  const { d } = teams(PAIR, { roulette: true, lives: 20 });
  d.set('draw:roulette', { area: 'a3', seq: 1, badges: 0, cands: ['a1', 'a2', 'a3'] });
  die(d, PAIR, 'a1', 'p1');
  assert.equal(status(d), null, 'another group: an ordinary death (one life)');
  assert.equal(R.lives(d, PAIR).pools.all.used, 1);
  die(d, PAIR, 'a3', 'p2');
  assert.equal(d.get('pair:a3').roulette, 1, 'the death record keeps which pick it was');
  assert.equal(status(d)?.reason, 'roulette');
  assert.equal(status(d).by, 'p2');
  assert.equal(R.feedList(d).filter((f) => f.type === 'run').length, 1);
  // twice (a second computer answering the same death): one end, one log line
  R.settleModes(d, PAIR);
  assert.equal(R.feedList(d).filter((f) => f.type === 'run').length, 1);
  R.revive(d, 'a3', PAIR);
  assert.equal(status(d), null, 'undoing the death reopens the run');
  die(d, PAIR, 'a3', 'p1');
  assert.equal(status(d)?.reason, 'roulette', 'again');
  R.resumeRun(d, 'p1');
  R.settleModes(d, PAIR);
  assert.equal(status(d), null, '"play on": the death from before doesn\'t end it again');
  // a run from before 3.1 (no modes): the same death marks nothing
  const old = teams(PAIR, {}).d;
  old.set('draw:roulette', { area: 'a3', seq: 1 });
  die(old, PAIR, 'a3', 'p1');
  assert.equal(old.get('pair:a3').roulette, undefined);
  assert.equal(status(old), null);
});

test('roulette: the pick in the box when a battle starts counts as its death', () => {
  const { d, areas } = teams(SOLO, { roulette: true, autoDeath: true });
  d.set('draw:roulette', { area: 'a2', seq: 1 });
  const ms = st(d, SOLO);
  assert.equal(M.boxedPick(ms, 'p1', areas), null, 'in the team');
  assert.equal(M.boxedPick(ms, 'p1', areas.filter((a) => a !== 'a2')), 'a2');
  ms.status = { state: 'failed' };
  assert.equal(M.boxedPick(ms, 'p1', []), null, 'not after the run ended');
});

// ---- the bomb -------------------------------------------------------------------------------------------------------

test('bomb: placed on a team member, jumps after each battle, explodes with its carrier (run over or N lives)', () => {
  const { d } = teams(PAIR, { bomb: true });
  assert.equal(M.bombDue(st(d, PAIR)), 'place');
  const v = M.drawBomb(st(d, PAIR), 'b1', { kind: 'place', at: 1 });
  assert.deepEqual(M.drawBomb(st(d, PAIR), 'b1', { kind: 'place', at: 1 }), v);
  d.set('draw:bomb', v);
  assert.equal(M.bombDue(st(d, PAIR)), null);
  d.set('bout:p2', { n: 1 });
  assert.equal(M.bombDue(st(d, PAIR)), 'jump', 'a battle of any player');
  const j = M.drawBomb(st(d, PAIR), 'b2', { kind: 'jump' });
  assert.notEqual(j.area, v.area, 'to another team member');
  assert.equal(j.from, v.area);
  d.set('draw:bomb', j);
  assert.equal(M.bombDue(st(d, PAIR)), null, 'the battle is counted');
  die(d, PAIR, j.area, 'p1');
  assert.equal(status(d)?.reason, 'bomb');
  assert.equal(M.bombDue(st(d, PAIR)), null, 'over: nothing to move');
  R.revive(d, j.area, PAIR);
  assert.equal(status(d), null);
  // "costs N lives": the death takes N, nothing else ends the run
  const b = teams(PAIR, { bomb: true, bombBlast: 'lives', bombLives: 4, lives: 10 }).d;
  b.set('draw:bomb', { area: 'a2', seq: 3 });
  die(b, PAIR, 'a2', 'p2');
  assert.equal(status(b), null);
  assert.equal(R.lives(b, PAIR).pools.all.used, 4);
  // the log says it once – settling again (another computer, a sync) doesn't repeat it
  const blasts = () => R.feedList(b).filter((f) => f.msg?.key === 'feed.bombBlast');
  assert.equal(blasts().length, 1);
  assert.match(blasts()[0].text, /The bomb went off on .+ – it cost 4 lives/);
  R.settleModes(b, PAIR);
  assert.equal(blasts().length, 1);
  assert.equal(M.bombDue(st(b, PAIR)), 'place', 'a new bomb after the explosion');
  die(b, PAIR, 'a1', 'p1');
  assert.equal(R.lives(b, PAIR).pools.all.used, 5, 'an ordinary death: one');
  // the lives rule switched off later: the explosion ends the run instead
  const deaths = M.withBombCosts(deathsIn({ x: { state: 'dead', bomb: 2, by: 'p1' } }, {}), { bomb: true, bombBlast: 'lives', bombLives: 3, lives: 5 }, { x: { bomb: 2 } });
  assert.equal(livesLeft({ lives: 5 }, ['p1'], deaths).pools.all.used, 3);
});

test('the roulette over the bomb: the same Pokémon picked and carrying → "roulette" ends the run', () => {
  const { d } = teams(PAIR, { roulette: true, bomb: true });
  d.set('draw:roulette', { area: 'a4', seq: 2 });
  d.set('draw:bomb', { area: 'a4', seq: 5 });
  die(d, PAIR, 'a4', 'p1');
  const p = d.get('pair:a4');
  assert.deepEqual([p.roulette, p.bomb], [2, 5]);
  assert.equal(status(d).reason, 'roulette');
});

// ---- Boss sudden death ----------------------------------------------------------------------------------------------

test('boss sudden death: a faint in a boss battle ends the run, lives or not; the boss tables', async () => {
  const { d } = teams(SOLO, { bossDeath: true, lives: 9 });
  die(d, SOLO, 'a1', 'p1');
  assert.equal(status(d), null);
  die(d, SOLO, 'a2', 'p1', { boss: true });
  assert.equal(d.get('pair:a2').boss, true);
  assert.equal(status(d).reason, 'boss');
  const off = teams(SOLO, {}).d;
  die(off, SOLO, 'a2', 'p1', { boss: true });
  assert.equal(off.get('pair:a2').boss, undefined, 'mode off: no mark');
  // Red/Blue by class (Brock 34), Giovanni only as the gym's (no. 3); Crystal's leaders, Elite Four, champion
  assert.equal(isBossTrainer('red_us', (34 << 8) | 1), true);
  assert.equal(isBossTrainer('blue_us', (29 << 8) | 1), false, 'Rocket Hideout Giovanni');
  assert.equal(isBossTrainer('red_us', (29 << 8) | 3), true, 'Viridian Gym Giovanni');
  assert.equal(isBossTrainer('red_us', (43 << 8) | 1), true, 'the champion (RIVAL3)');
  assert.equal(isBossTrainer('red_us', (25 << 8) | 1), false, 'the first rival battle');
  assert.equal(isBossTrainer('crystal_us', (16 << 8) | 1), true);
  assert.equal(isBossTrainer('crystal_us', (9 << 8) | 1), false, 'the rival');
  assert.equal(isBossTrainer('firered_us', 414, { ids: [414] }), true);
  assert.equal(isBossTrainer('firered_us', 415, null), false, 'no ROM data: can\'t tell');
  assert.equal(isBossTrainer('platinum_us', 1, { ids: [1] }), false, 'not a verified game');
  assert.deepEqual(GEN3_BOSS_CLASSES.BPEE, [31, 32, 38]);
  assert.ok(M.bossModeAvailable('emerald_us') && !M.bossModeAvailable('heartgold_us'));
  // a run's manifest and the wizard know a game by its catalog id: the English releases are offered, the German ones
  // (ids of their own) and hacks aren't
  for (const id of ['pokemon-red', 'pokemon-blue', 'pokemon-crystal', 'pokemon-firered', 'pokemon-leafgreen', 'pokemon-emerald']) assert.ok(M.bossModeAvailable(id), id);
  for (const id of ['pokemon-emerald-de', 'pokemon-red-de', 'pokemon-heartgold', null, undefined]) assert.ok(!M.bossModeAvailable(id), String(id));
  assert.ok(!M.bossModeAvailable('pokemon-emerald', { hack: true }));
  // the ROM's bosses (FireRed/LeafGreen/Emerald) reach the play view: the server's ROM data keeps them, from the disk
  // cache too (romloc fromRomCache keeps only ROMDATA_NONE's fields – without `bosses` no GBA boss battle was ever seen)
  const { ROMDATA_NONE, fromRomCache } = await import('../server/lib/romloc.mjs');
  assert.ok('bosses' in ROMDATA_NONE);
  assert.deepEqual(fromRomCache({ bosses: { ids: [265] } }).bosses, { ids: [265] });
  // every catalog id named is in the catalog, as an English release (not a variant)
  const cat = JSON.parse(readFileSync(new URL('../shared/data/catalog.json', import.meta.url), 'utf8'));
  for (const [id, live] of Object.entries(M.BOSS_CATALOG_GAMES)) {
    const g = cat.games.find((x) => x.id === id);
    assert.ok(g && !g.variantOf && /USA/.test(g.region), id);
    assert.ok(M.BOSS_GAMES.includes(live), live);
  }
});

// ---- Tight caps -----------------------------------------------------------------------------------------------------

test('tight caps: every shown cap is 5 lower (board, checks), the hard cap holds the lower one', () => {
  const d = mkDoc({ levelCaps: true });
  d.set('live:p1', { badges: 0, party: [] });
  const base = R.levelCap(d, PAIR, 'p1').cap;
  assert.ok(base > 5);
  d.set('rules', { levelCaps: true, tightCaps: true });
  const c = R.levelCap(d, PAIR, 'p1');
  assert.deepEqual([c.cap, c.tight, c.base], [base - 5, true, base]);
  const read = { epoch: 1, badges: 1, romCaps: { caps: [12, 20, 30] }, entry: 'firered_us' };
  const held = { cap: 20, epoch: 1, settled: true };
  assert.equal(hardCapWant({ on: true, held, read }).cap, 20);
  assert.equal(hardCapWant({ on: true, held, read, tight: true }).cap, 15);
  assert.equal(R.levelCap(d, TOGETHER, 'p1').tight, undefined, 'Play together: none');
});

// ---- Type lottery ---------------------------------------------------------------------------------------------------

test('type lottery: early types from grass and caves up to the first boss, fallback without a cap, one draw for all or each', () => {
  const enc = [
    { area: 'Grass/Cave on ROUTE 1', slots: [[16, 3, 3], [19, 2, 4]] },
    { area: 'Grass/Cave on VIRIDIAN FOREST', slots: [[10, 4, 6], [25, 3, 5]] },
    { area: 'Old Rod ROUTE 1', slots: [[129, 5, 5]] },
    { area: 'Grass/Cave on ROUTE 9', slots: [[23, 16, 18]] },
  ];
  const types = { 16: ['normal', 'flying'], 19: ['normal'], 10: ['bug'], 25: ['electric'], 129: ['water'], 23: ['poison'] };
  const r = M.earlyTypes(enc, (sp) => types[sp], 12);
  assert.deepEqual(r, { types: ['normal', 'electric', 'flying', 'bug'], fallback: false }, 'no rod, nothing above the cap');
  assert.deepEqual(M.earlyTypes(enc, (sp) => types[sp], null), { types: ['normal', 'water', 'electric', 'poison', 'flying', 'bug'], fallback: true });
  // the draw
  const d = mkDoc({ typeLottery: true });
  assert.equal(M.typesDue(st(d, PAIR)), false, 'waits for every player\'s pool');
  d.set('wild:p1', { types: ['normal', 'bug', 'water'] });
  d.set('wild:p2', { types: ['bug', 'water', 'fire'] });
  assert.equal(M.typesDue(st(d, PAIR)), true);
  const v = M.drawTypes(st(d, PAIR), 'ty', { at: 1 });
  assert.deepEqual(M.drawTypes(st(d, PAIR), 'ty', { at: 1 }), v);
  assert.deepEqual(v.pools.all, ['water', 'bug'], 'one for all: what both have');
  assert.ok(['water', 'bug'].includes(v.types.all));
  d.set('rules', { typeLottery: true, typeLotteryEach: true });
  const e = M.drawTypes(st(d, PAIR), 'ty2');
  assert.deepEqual(Object.keys(e.types), ['p1', 'p2']);
  assert.ok(['normal', 'bug', 'water'].includes(e.types.p1) && ['bug', 'water', 'fire'].includes(e.types.p2));
  // off-type team members: either type of a dual type counts; a warning, nothing more
  d.set('draw:types', { types: { all: 'flying' } });
  d.set('enc:r1:p1', { outcome: 'caught', species: 16, key: 'k1', at: 1 });
  d.set('enc:r2:p1', { outcome: 'caught', species: 19, key: 'k2', at: 2 });
  d.set('party:p1', ['r1', 'r2']);
  d.set('rules', { typeLottery: true });
  const tf = (sp) => types[sp];
  assert.deepEqual(M.offTypeTeam(st(d, PAIR), 'p1', tf), [{ area: 'r2', species: 19 }]);
  const rd = { types: (sp) => types[sp] || [] };
  d.set('live:p1', { at: Date.now(), party: [] });
  const w = R.checks(d, PAIR, rd).filter((c) => c.area === 'r2' && /type lottery/.test(c.text));
  assert.equal(w.length, 1);
  assert.equal(w[0].level, 'warn', 'amber, not red: the catch itself was allowed');
  assert.equal(status(d), null, 'no harsher penalty');
  // several off-type team members: one line for the player, with the count – not a line each
  for (const [i, sp] of [[3, 10], [4, 25], [5, 23]]) d.set(`enc:r${i}:p1`, { outcome: 'caught', species: sp, key: `k${i}`, at: i });
  d.set('party:p1', ['r1', 'r2', 'r3', 'r4', 'r5']);
  const many = R.checks(d, PAIR, rd).filter((c) => /type lottery/.test(c.text));
  assert.equal(many.length, 1, 'one line');
  assert.equal(many[0].level, 'warn');
  assert.match(many[0].text, /^4 of Lou’s team members aren’t /);
  assert.deepEqual(many[0].areas, ['r2', 'r3', 'r4', 'r5']);
});

// ---- Random link ----------------------------------------------------------------------------------------------------

test('random link: the host draws a victim from the partner\'s team, the survivors become a pair, undo puts them back', () => {
  const { d } = teams(PAIR, { randomLink: true, lives: 5 });
  const b0 = d.get('enc:a1:p2');
  die(d, PAIR, 'a1', 'p1');
  assert.equal(d.get('pair:a1').relink, 'pending');
  assert.ok(M.relinkPending(st(d, PAIR), 'a1'));
  // meanwhile the partner's Pokémon isn't "dead in the team"
  d.set('live:p2', { at: Date.now(), party: [] });
  d.set('live:p1', { at: Date.now(), party: [] });
  assert.ok(!R.checks(d, PAIR, null).some((c) => c.area === 'a1' && /p2|Robin/.test(c.text)), 'no warning for Robin while pending');
  const rec = M.drawLink(st(d, PAIR), 'a1', 'L1', { at: 1 });
  assert.deepEqual(M.drawLink(st(d, PAIR), 'a1', 'L1', { at: 1 }), rec, 'deterministic');
  const xi = rec.victims.p2.area;
  assert.ok(xi !== 'a1');
  const x0 = d.get(`enc:${xi}:p2`);
  d.set('draw:link:a1', rec);
  d.batch(M.linkWrites(st(d, PAIR), rec));
  assert.equal(d.get('enc:a1:p2').key, x0.key, 'X now lies in the dead group');
  assert.equal(d.get(`enc:${xi}:p2`).key, b0.key, 'B is linked with X\'s former partner');
  assert.equal(d.get('pair:a1').relink, 'done');
  assert.deepEqual(M.linkWrites(st(d, PAIR), rec), {}, 'idempotent');
  assert.equal(R.lives(d, PAIR).pools.all.used, 1, 'one life, like a normal death');
  // a sync that wrote over a moved encounter (the partner's app with the old picture): the host repairs it
  d.set(`enc:${xi}:p2`, { ...x0, level: 11 });
  const fix = M.linkWrites(st(d, PAIR), rec);
  assert.equal(fix[`enc:${xi}:p2`].key, b0.key);
  d.batch(fix);
  // undo
  assert.deepEqual(R.revive(d, 'a1', PAIR), {});
  assert.equal(d.get('enc:a1:p2').key, b0.key, 'B back');
  assert.equal(d.get(`enc:${xi}:p2`).key, x0.key, 'X back');
  assert.equal(d.get('pair:a1').state, 'alive');
  assert.equal(d.get('pair:a1').relink, undefined);
});

test('random link: the victim is the roulette\'s pick → run over; the bomb on X explodes; a later draw blocks the undo', () => {
  const { d } = teams(PAIR, { randomLink: true, roulette: true });
  die(d, PAIR, 'a1', 'p1');
  const rec = M.drawLink(st(d, PAIR), 'a1', 'L2');
  const xi = rec.victims.p2.area;
  d.set('draw:roulette', { area: xi, seq: 7 });
  d.set('draw:link:a1', rec);
  d.batch(M.linkWrites(st(d, PAIR), rec));
  assert.equal(d.get('pair:a1').roulette, 7);
  R.settleModes(d, PAIR);
  assert.equal(status(d).reason, 'roulette');
  R.revive(d, 'a1', PAIR);
  assert.equal(status(d), null, 'undone: the run goes on, the pick lives again');
  // a later draw moved the same Pokémon: undo that one first
  const t = teams(TRIO, { randomLink: true }).d;
  die(t, TRIO, 'a1', 'p1');
  const r1 = M.drawLink(st(t, TRIO), 'a1', 'A');
  assert.deepEqual(Object.keys(r1.victims).sort(), ['p2', 'p3'], '3 players: one victim per other player');
  t.set('draw:link:a1', r1);
  t.batch(M.linkWrites(st(t, TRIO), r1));
  const moved = r1.victims.p2.area; // B (p2's) lives here now
  die(t, TRIO, moved, 'p2');
  const r2 = M.drawLink(st(t, TRIO), moved, 'B');
  t.set(`draw:link:${moved}`, r2);
  t.batch(M.linkWrites(st(t, TRIO), r2));
  assert.deepEqual(R.revive(t, 'a1', TRIO), { refused: 'later' });
  assert.equal(t.get('pair:a1').state, 'dead', 'nothing changed');
  assert.deepEqual(R.revive(t, moved, TRIO), {});
  assert.deepEqual(R.revive(t, 'a1', TRIO), {});
  // nobody else in the partner's team: B dies as without the mode
  const one = teams(PAIR, { randomLink: true }, { n: 1 }).d;
  die(one, PAIR, 'a1', 'p1');
  assert.deepEqual(M.drawLink(st(one, PAIR), 'a1', 'z').victims, {});
});

test('random link after "play on": the pending draw of the death that ended the run doesn\'t end it again (bomb, roulette, lives)', () => {
  // the bomb's carrier dies (Robin's): the run is over at once – the host draws nothing while it is over, so the death
  // waits for its Random link draw; "play on", then the host draws and marks the death done: that rewrite is no new death
  for (const [rules, mark, reason] of [
    [{ randomLink: true, bomb: true }, (d) => d.set('draw:bomb', { area: 'a2', seq: 3 }), 'bomb'],
    [{ randomLink: true, roulette: true }, (d) => d.set('draw:roulette', { area: 'a2', seq: 4 }), 'roulette'],
    [{ randomLink: true, lives: 1 }, () => {}, 'lives'],
  ]) {
    const { d } = teams(PAIR, rules);
    at(() => mark(d));
    die(d, PAIR, 'a2', 'p2');
    at(() => R.settleModes(d, PAIR));
    assert.equal(status(d)?.reason, reason, `${reason}: over`);
    assert.equal(d.get('pair:a2').relink, 'pending', `${reason}: the draw waits`);
    at(() => R.resumeRun(d, 'p1'));
    assert.equal(status(d), null, `${reason}: play on`);
    const rec = M.drawLink(st(d, PAIR), 'a2', `P-${reason}`);
    at(() => d.set('draw:link:a2', rec));
    at(() => d.batch(M.linkWrites(st(d, PAIR), rec)));
    assert.equal(d.get('pair:a2').relink, 'done');
    at(() => { R.settleModes(d, PAIR); R.settleLives(d, PAIR); });
    assert.equal(status(d), null, `${reason}: still going after the draw`);
    // a real new death after "play on" still counts
    if (reason === 'bomb') {
      at(() => d.set('draw:bomb', { area: 'a3', seq: 5 }));
      die(d, PAIR, 'a3', 'p1');
      at(() => R.settleModes(d, PAIR));
      assert.equal(status(d)?.reason, 'bomb', 'the next carrier\'s death ends it');
    }
  }
});

// ---- blame, view, state ---------------------------------------------------------------------------------------------

test('blame: whose Pokémon caused which deaths, the verdict, who ended it', () => {
  const { d } = teams(TRIO, { roulette: true });
  die(d, TRIO, 'a1', 'p2');
  die(d, TRIO, 'a2', 'p2');
  die(d, TRIO, 'a3', 'p1');
  const b = M.blameOf(st(d, TRIO));
  assert.deepEqual(Object.fromEntries(Object.entries(b.players).map(([s, v]) => [s, v.deaths])), { p1: 1, p2: 2, p3: 0 });
  assert.deepEqual(b.top, ['p2']);
  d.set('draw:roulette', { area: 'a5', seq: 1 });
  die(d, TRIO, 'a5', 'p3');
  assert.equal(M.blameOf(st(d, TRIO)).ender, 'p3');
  const view = M.modesView(st(d, TRIO));
  assert.deepEqual(view.on, ['roulette']);
  assert.equal(view.ended, 'roulette');
  assert.deepEqual(view.blame.players, { p1: 1, p2: 2, p3: 1 });
  assert.equal(JSON.stringify(view).includes('seed'), false, 'no seeds in what a stream sees');
});

// ---- signed draws ---------------------------------------------------------------------------------------------------

test('draws are the host\'s: signed for their key and timestamp, every other app drops an unsigned or forged one', async () => {
  const { privateKey } = generateKeyPairSync('ed25519');
  const pub = createPublicKey(privateKey).export({ format: 'jwk' }).x;
  const value = { area: 'a2', seq: 1, rev: 5000 };
  value.sig = sign(null, Buffer.from(H.drawPayload('run1', 'draw:roulette', value)), privateKey).toString('base64url');
  assert.equal(await H.verifyHostDraw('run1', pub, 'draw:roulette', value, 5000), true);
  assert.equal(await H.verifyHostDraw('run1', pub, 'draw:bomb', value, 5000), false, 'another key');
  assert.equal(await H.verifyHostDraw('run1', pub, 'draw:roulette', { ...value, area: 'a3' }, 5000), false, 'changed');
  assert.equal(await H.verifyHostDraw('run1', pub, 'draw:roulette', value, 5001), false, 'replayed later');
  const d = mkDoc(null, 'b');
  d.hostKey = pub;
  const guard = WH.hostGuard(d, 'run1');
  assert.equal(guard('draw:roulette', { v: { area: 'a1', seq: 9 }, t: 6000 }), false, 'unsigned');
  assert.equal(await guard('draw:roulette', { v: value, t: 5000 }), 'signed');
  assert.equal(guard('draw:roulette', { v: null, t: 7000 }), true, 'taken back');
  assert.equal(guard('enc:a1:p1', { v: {}, t: 1 }), true, 'other keys as before');
  assert.ok(M.isDrawKey('draw:link:route-1') && !M.isDrawKey('draw:') && !M.isDrawKey('rules'));
  // the server signs with the run's key, only on the host's computer
  const { signDraw } = await import('../server/lib/hostkey.mjs');
  assert.throws(() => signDraw({ id: 'abcdef01', imported: true, mode: 'soullink', hostKey: pub }, 'draw:bomb', { area: 'a1' }), /host/i);
});

test('state from the doc: what the overlay sees is what the app sees', () => {
  const { d } = teams(PAIR, { bomb: true, roulette: true });
  d.set('draw:bomb', { area: 'a2', seq: 1, from: null });
  const raw = JSON.parse(JSON.stringify(d.entries));
  const a = M.modeState(raw, { slots: ['p1', 'p2'], mode: 'soullink' });
  assert.deepEqual(M.modesView(a).bomb.area, 'a2');
  assert.deepEqual(M.linkedTeam(a), M.linkedTeam(st(d, PAIR)));
});
