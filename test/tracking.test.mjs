// Live tracking & SoulLink rule logic: snapshots → encounters / deaths / badges, battle readers on synthetic RAM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { readLiveParty, readLiveBattle, withBattleHp, findEntry, LiveTables } from '../shared/live/parse.mjs';
import { encryptPK4 } from '../shared/gen4save.mjs';
import { levelCapFor, hgssCaps } from '../shared/routes.mjs';
import { levelCapOf } from '../shared/streamapi.mjs';

// web/lib/run.mjs imports browser paths (/shared/…): map them onto the project folder.
const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');

const L = (f) => JSON.parse(readFileSync(new URL(`../shared/data/${f}`, import.meta.url)));
const TABLE = L('addresses.json');
const T = new LiveTables({ gen4: L('gen4.json') });
const HG = { id: 'run1', game: { code: 'IPKE', system: 'nds' } };

function mkDoc() {
  const d = new RunDoc('t');
  d.by = 'a';
  d._persistSoon = () => {};
  return d;
}
const mon = (o = {}) => ({ key: 'k1', species: 152, nickname: 'CHIKO', level: 5, hp: 20, maxHp: 20, metLocation: 126, ...o });
const feedTexts = (d) => R.feedList(d).map((f) => f.text);

// ---------------------------------------------------------------------------
// applySnapshot

test('a shiny starter in the inbox does not hand the starter slot to the next catch', () => {
  const d = mkDoc();
  const res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon({ shiny: true }), mon({ key: 'k2', species: 16, metLocation: 177 })] });
  assert.equal(d.get('enc:starter:p1', null), null);
  assert.equal(d.get('enc:route-29:p1').species, 16);
  assert.deepEqual(res.inbox.map((i) => [i.mon.key, i.guess, i.reason]), [['k1', 'starter', 'shiny']]);
});

test('with the shiny clause off a shiny is an ordinary encounter', () => {
  const d = mkDoc();
  d.set('rules', { shinyClause: false });
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177, shiny: true })] });
  assert.equal(d.get('enc:route-29:p1').species, 16);
});

test('an empty live party (title screen / reset) neither wipes the team nor re-announces badges', () => {
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()], badges: 3 });
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [], badges: 0 });
  assert.deepEqual(d.get('party:p1'), ['starter']);
  assert.equal(d.get('live:p1').badges, 3);
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()], badges: 3 });
  assert.equal(feedTexts(d).filter((x) => x.includes('badge')).length, 0);
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()], badges: 4 });
  assert.equal(feedTexts(d).filter((x) => x.includes('badge')).length, 1);
});

test('a mon in the party and in the (cached) PC data is one inbox entry, not two', () => {
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()], boxes: [] });
  const w = mon({ key: 'k2', species: 16, metLocation: 177, shiny: true });
  const res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), w], boxes: [{ ...w, level: null, hp: null, maxHp: null }] });
  assert.equal(res.inbox.filter((i) => i.mon.key === 'k2').length, 1);
});

test('a tracked mon missing from live data is only reported once it stays missing', () => {
  const d = mkDoc();
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177 })], boxes: [] });
    // k2 deposited: the party no longer has it, the cached PC data doesn't have it yet
    let res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()], boxes: [] });
    assert.equal(res.alerts.filter((a) => a.type === 'missing').length, 0);
    now += 3000;
    res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()], boxes: [{ ...mon({ key: 'k2', species: 16 }), level: null }] });
    assert.equal(res.alerts.length, 0);
    // really gone for a while → reported
    R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()], boxes: [] });
    now += 20000;
    res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()], boxes: [] });
    assert.deepEqual(res.alerts.map((a) => [a.type, a.area]), [['missing', 'route-29']]);
    // a save file is one consistent picture → right away
    const d2 = mkDoc();
    R.applySnapshot(d2, HG, 4, 'p1', { source: 'save', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177 })], boxes: [] });
    res = R.applySnapshot(d2, HG, 4, 'p1', { source: 'save', party: [mon()], boxes: [] });
    assert.equal(res.alerts.filter((a) => a.type === 'missing').length, 1);
  } finally {
    Date.now = realNow;
  }
});

test('dupes clause: an evolution-line dupe is not auto-entered as the area encounter', () => {
  const rd = { familyRoot: (id) => ({ 17: 16, 18: 16 })[id] || id, types: () => [] };
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177 })] }, { rd });
  const res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177 }), mon({ key: 'k3', species: 17, metLocation: 178 })] }, { rd });
  assert.equal(d.get('enc:route-30:p1', null), null);
  assert.deepEqual(res.inbox.map((i) => [i.mon.key, i.reason, i.dupeArea]), [['k3', 'dupe', 'route-29']]);
  // two of a line in one pass (first look at a running game): only the first is entered
  const d2 = mkDoc();
  R.applySnapshot(d2, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177 }), mon({ key: 'k3', species: 17, metLocation: 178 })] }, { rd });
  assert.equal(d2.get('enc:route-30:p1', null), null);
  // without run data (still loading) nothing breaks
  assert.doesNotThrow(() => R.applySnapshot(mkDoc(), HG, 4, 'p1', { source: 'live', party: [mon()] }));
});

test('a save slot with a bad checksum (Bad Egg) is not offered as a catch', () => {
  const save = { party: [{ ...mon(), heldItem: 0, checksumOk: true }], boxes: [{ ...mon({ key: 'junk', species: 4711 }), checksumOk: false }], badges: { count: 0 }, trainer: { name: 'A' } };
  const snap = R.snapshotFromSave(save);
  assert.deepEqual(snap.boxes, []);
  assert.equal(snap.party.length, 1);
});

test('checks() does not crash while the run data is still loading', () => {
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()] });
  assert.doesNotThrow(() => R.checks(d, HG, null));
});

test('HGSS level cap follows the Kanto badges: E4 implied after badge 9, Blue at 15, Red after 16', () => {
  assert.equal(levelCapFor(8).boss.key, 'will');
  assert.equal(levelCapFor(9).boss.key, 'kanto-leaders');
  assert.equal(levelCapFor(14).boss.key, 'kanto-leaders');
  assert.equal(levelCapFor(15).boss.key, 'blue');
  assert.equal(levelCapFor(16).boss.key, 'red');
  assert.equal(levelCapFor(16, {}, true).cap, 88);
  assert.equal(levelCapFor(8, { will: 1, koga: 1, bruno: 1, karen: 1, lance: 1 }).boss.key, 'kanto-leaders');
});

test('HGSS level caps: Falkner\'s ace is Pidgeotto Lv. 13, and marking him defeated moves the cap on to Bugsy – solo and in a 3-player SoulLink (2.8.1)', () => {
  // vanilla HeartGold/SoulSilver (PokémonDB, Serebii): Falkner Pidgey 9 / Pidgeotto 13, Bugsy Scyther 17
  assert.deepEqual([levelCapFor(0, {}, true).boss.key, levelCapFor(0, {}, true).cap], ['falkner', 13]);
  assert.deepEqual([levelCapFor(1, {}, true).boss.key, levelCapFor(1, {}, true).cap], ['bugsy', 17], 'the badge moves it on');
  assert.deepEqual([levelCapFor(0, { falkner: { at: 1 } }, true).boss.key, levelCapFor(0, { falkner: { at: 1 } }, true).cap], ['bugsy', 17], 'so does marking him defeated');
  assert.equal(levelCapFor(0, { falkner: 1, bugsy: 1 }, true).boss.key, 'whitney');
  assert.equal(levelCapFor(2, { falkner: 1 }, true).boss.key, 'whitney', 'badges and marks together');
  assert.equal(levelCapFor(0, {}, false).cap, 15, 'Definitive HeartGold keeps its own caps');
  // the board's list shows the vanilla caps
  const d = mkDoc();
  assert.equal(R.progression(d, HG).find((x) => x.key === 'falkner').cap, 13);
  assert.equal(R.progression(d, HG).find((x) => x.key === 'rival-2').cap, 18);
  // a 3-player SoulLink: every player's cap from their own badges, the boss marks shared
  const HG3 = { ...HG, mode: 'soullink', players: { p1: { name: 'A' }, p2: { name: 'B' }, p3: { name: 'C' } } };
  for (const s of ['p1', 'p2', 'p3']) d.set(`live:${s}`, { badges: 0, at: Date.now() });
  assert.deepEqual(['p1', 'p2', 'p3'].map((s) => R.levelCap(d, HG3, s).cap), [13, 13, 13]);
  d.set('boss:falkner', { at: Date.now(), by: 'p3' });
  assert.deepEqual(['p1', 'p2', 'p3'].map((s) => R.levelCap(d, HG3, s).boss.key), ['bugsy', 'bugsy', 'bugsy']);
  assert.equal(R.levelCap(d, HG3, 'p3').cap, 17);
  d.set('live:p2', { badges: 2, at: Date.now() });
  assert.equal(R.levelCap(d, HG3, 'p2').boss.key, 'whitney');
});

test('HGSS hacks: Definitive HG keeps its caps, any other hack on HeartGold/SoulSilver shows none instead of Definitive HG\'s (3.0.3)', () => {
  const dhgPatch = { ...HG, patch: { name: 'Pokémon Definitive HeartGold', sha1: 'x', hackId: 'definitive-heartgold' }, game: { ...HG.game, hackId: 'definitive-heartgold' } };
  const dhgOld = { ...HG, patch: { name: 'Pokemon Definitive HeartGold Patch.xdelta', sha1: 'y' } }; // a run from before patches carried an id
  const dhgRom = { ...HG, game: { ...HG.game, hackId: 'definitive-heartgold' } }; // an already-patched ROM linked to it
  const sacred = { ...HG, patch: { name: 'Sacred Gold.xdelta', sha1: 'z', hackId: 'sacred-gold' }, game: { ...HG.game, hackId: 'sacred-gold' } };
  const storm = { ...HG, game: { ...HG.game, code: 'IPGE', hackId: 'storm-silver' } };
  const named = { ...HG, game: { ...HG.game, hackName: 'My HG hack' } };
  const unknownPatch = { ...HG, patch: { name: 'something.bps', sha1: 'w' } };
  assert.deepEqual([HG, dhgPatch, dhgOld, dhgRom, sacred, storm, named, unknownPatch].map(hgssCaps),
    ['vanilla', 'definitive', 'definitive', 'definitive', null, null, null, null]);
  const d = mkDoc();
  d.set('live:p1', { badges: 0, at: Date.now() });
  assert.equal(R.levelCap(d, HG, 'p1').cap, 13, 'vanilla: Falkner\'s Pidgeotto');
  for (const m of [dhgPatch, dhgOld, dhgRom]) assert.equal(R.levelCap(d, m, 'p1').cap, 15, 'Definitive HG: its own Falkner');
  for (const m of [sacred, storm, named, unknownPatch]) {
    assert.deepEqual(R.levelCap(d, m, 'p1'), { cap: null, boss: null }, 'no cap rather than Definitive HG\'s');
    assert.equal(R.progression(d, m).find((x) => x.key === 'falkner').cap, null, 'the board lists the bosses without caps');
    assert.ok(R.progression(d, m).some((x) => x.kind === 'area' && x.key === 'new-bark'), 'the route list stays (the map is the game\'s)');
    assert.equal(levelCapOf(m, { levelCaps: 'warn' }, {}, 0), null, 'nor through the stream API');
  }
  assert.equal(levelCapOf(dhgPatch, { levelCaps: 'warn' }, {}, 0).cap, 15);
  assert.equal(levelCapOf(HG, { levelCaps: 'warn' }, {}, 0).cap, 13);
});

// ---------------------------------------------------------------------------
// Gen 2 RAM

function gbRam() {
  const m = new Uint8Array(0x10000);
  return { m, read: (a, n) => m.slice(a, a + n) };
}
const put16be = (m, a, v) => { m[a] = v >> 8; m[a + 1] = v & 0xff; };
const SILVER = TABLE.games.find((g) => g.id === 'silver_us');

test('Gen 2: no badge count from the title screen (party count 0)', () => {
  const { m, read } = gbRam();
  m[0xda22] = 0;
  m[0xd57c] = 0xff;
  m[0xd57d] = 0x01;
  const r = readLiveParty(SILVER, read, T);
  assert.deepEqual(r.party, []);
  assert.equal(r.badges, undefined);
});

test('Gen 2: the previous battle\'s enemy is not shown (or flashed) during the next battle intro', () => {
  const { m, read } = gbRam();
  const state = {};
  // overworld after a battle against a shiny Suicune
  m[0xd116] = 0;
  m[0xd0ef] = 245; m[0xd0fc] = 40; put16be(m, 0xd0ff, 0); put16be(m, 0xd101, 150); put16be(m, 0xd0f5, 0xaaaa);
  assert.equal(readLiveBattle(SILVER, read, T, state), null);
  // new wild battle starts – wEnemyMon not loaded yet
  m[0xd116] = 1;
  assert.equal(readLiveBattle(SILVER, read, T, state).enemy, null);
  // now loaded
  m[0xd0ef] = 16; m[0xd0fc] = 3; put16be(m, 0xd0ff, 12); put16be(m, 0xd101, 12); put16be(m, 0xd0f5, 0x1234);
  assert.deepEqual(readLiveBattle(SILVER, read, T, state).enemy, { species: 16, level: 3, hp: 12, maxHp: 12, shiny: false, status: 0 }); // (wEnemyMonStatus: none)
});

test('Gen 2: a stale fainted wBattleMon is not folded onto the mon now at that index', () => {
  const { m, read } = gbRam();
  const state = {};
  const party = [{ key: 'a', species: 152, level: 7, hp: 20, maxHp: 20 }, { key: 'b', species: 16, level: 7, hp: 20, maxHp: 20 }];
  // overworld: wBattleMon still holds the mon that fainted at index 1 last battle
  m[0xd116] = 0;
  m[0xcfc6] = 1; m[0xcb0c] = 19; m[0xcb19] = 7; put16be(m, 0xcb1c, 0); put16be(m, 0xcb1e, 20);
  m[0xd0ef] = 19; m[0xd0fc] = 3; put16be(m, 0xd0ff, 10); put16be(m, 0xd101, 10);
  readLiveBattle(SILVER, read, T, state, party);
  m[0xd116] = 1;
  m[0xd0ef] = 16; put16be(m, 0xd0ff, 11); put16be(m, 0xd101, 11); // the new enemy is already loaded
  const fight = readLiveBattle(SILVER, read, T, state, party);
  assert.equal(fight.active, null);
  assert.deepEqual(withBattleHp(party, fight).map((x) => x.hp), [20, 20]);
  // the lead is sent out and takes a hit → folded
  m[0xcfc6] = 0; m[0xcb0c] = 152; put16be(m, 0xcb1c, 0);
  assert.deepEqual(withBattleHp(party, readLiveBattle(SILVER, read, T, state, party)).map((x) => x.hp), [0, 20]);
  // a battle mon with another level isn't that party mon: the slot stays, its HP isn't folded
  m[0xcb19] = 9;
  const other = readLiveBattle(SILVER, read, T, state, party).active;
  assert.deepEqual(other, { index: 0 });
  assert.deepEqual(withBattleHp(party, { active: other }).map((x) => x.hp), [20, 20]);
});

// ---------------------------------------------------------------------------
// HeartGold RAM (4 MB main RAM)

const HGE = findEntry(TABLE, { platform: 'nds', code: 'IPKE' });
const BASE = 0x0227c218;
const CORE = BASE + 0xa0;
function dsRam() {
  const m = new Uint8Array(0x400000);
  const w = (addr, bytes) => m.set(bytes, addr - 0x02000000);
  w(0x02111880, [BASE & 0xff, (BASE >> 8) & 0xff, (BASE >> 16) & 0xff, BASE >>> 24]);
  const read = (addr, len) => (addr >= 0x02000000 && addr + len <= 0x02400000 ? m.slice(addr - 0x02000000, addr - 0x02000000 + len) : null);
  const flag = (v) => w(0x02246f48, [v & 0xff, v >> 8]);
  return { m, w, read, flag };
}
function pk4({ pid, species, tid = 4242, level = 10, hp = 20, maxHp = 20, met = 177, size = 236 }) {
  const d = new Uint8Array(size);
  const dv = new DataView(d.buffer);
  dv.setUint32(0, pid, true);
  dv.setUint16(0x08, species, true);
  dv.setUint16(0x0c, tid, true);
  dv.setUint16(0x46, met, true);
  if (size > 136) {
    d[0x8c] = level;
    dv.setUint16(0x8e, hp, true);
    dv.setUint16(0x90, maxHp, true);
  }
  return encryptPK4(d);
}
const core = (mons) => [6, 0, 0, 0, mons.length, 0, 0, 0, ...mons.flatMap((x) => [...pk4(x)])];

test('HGSS: encrypted empty PC slots count as empty, so live PC data is not discarded', () => {
  const { w, read } = dsRam();
  w(CORE, core([{ pid: 0x11111111, species: 152 }]));
  const storage = BASE + 0x10 + 0xf700;
  const empty = encryptPK4(new Uint8Array(136));
  for (let b = 0; b < 18; b++) for (let s = 0; s < 30; s++) w(storage + b * 0x1000 + s * 136, empty);
  w(storage, pk4({ pid: 0x22222222, species: 16, size: 136 }));
  const r = readLiveParty(HGE, read, T, {});
  assert.deepEqual(r.boxes.map((x) => x.species), [16]);
});

test('HGSS: once the pointer worked, an empty party (soft reset) is not replaced by a scanned leftover', () => {
  const { w, read } = dsRam();
  const state = {};
  w(CORE, core([{ pid: 0x11111111, species: 152 }]));
  assert.equal(readLiveParty(HGE, read, T, state).party[0].species, 152);
  w(CORE + 4, [0, 0, 0, 0]); // title screen: no party
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 245, tid: 1 }])); // the last opponent's copy, still in RAM
  assert.equal(readLiveParty(HGE, read, T, state), null);
});

function poll(read, state, n = 1) {
  let fight = null;
  let party = null;
  for (let i = 0; i < n; i++) {
    party = readLiveParty(HGE, read, T, state)?.party;
    fight = readLiveBattle(HGE, read, T, state, party);
  }
  return { fight, party };
}

test('HGSS: a leftover opponent copy from an earlier battle is not the new opponent', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  w(CORE, core([{ pid: 0x11111111, species: 152 }]));
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 245, tid: 1, level: 40, hp: 30, maxHp: 150 }]));
  flag(0x2100);
  assert.equal(poll(read, state, 3).fight.enemy.species, 245);
  flag(0x2800);
  assert.equal(poll(read, state).fight, null);
  // next battle: only the old copy is there so far → nothing (no Suicune flash)
  flag(0x2100);
  assert.equal(poll(read, state, 3).fight, null);
  // the new opponent's copy appears (above the old one)
  w(0x02310000, core([{ pid: 0xbbbb0001, species: 16, tid: 2, level: 3, hp: 12, maxHp: 12 }]));
  assert.equal(poll(read, state, 5).fight.enemy.species, 16);
});

test('HGSS: a leftover player copy does not hide a faint in the current battle', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }, { pid: 0x11111112, species: 16, hp: 30, maxHp: 30 }];
  w(CORE, core(P));
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 19, tid: 1 }]));
  w(0x02320000, core([{ ...P[0], hp: 5 }, P[1]])); // battle 1: the lead got hurt
  flag(0x2100);
  poll(read, state, 3);
  flag(0x2800);
  poll(read, state); // battle over, party healed at the centre (CORE unchanged at full HP)
  // battle 2: the live copy (lower address) shows the lead fainted; the old copy still says 5 HP
  w(0x02310000, core([{ pid: 0xbbbb0001, species: 41, tid: 2 }]));
  w(0x02305000, core([{ ...P[0], hp: 0 }, P[1]]));
  flag(0x2100);
  const { fight, party } = poll(read, state, 3);
  assert.equal(fight.enemy.species, 41);
  assert.deepEqual(withBattleHp(party, fight).map((x) => x.hp), [0, 30]);
});

test('HGSS: after a switch the panel follows the mon that takes the hits, not the lead', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }, { pid: 0x11111112, species: 16, hp: 30, maxHp: 30 }];
  w(CORE, core(P));
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 19, tid: 1 }]));
  w(0x02320000, core(P));
  flag(0x2100);
  assert.equal(poll(read, state, 3).fight.active.index, 0); // nothing happened yet → the lead
  w(0x02320000, core([P[0], { ...P[1], hp: 22 }])); // switched to Pidgey, which got hit
  assert.deepEqual(poll(read, state).fight.active, { index: 1, hp: 22, maxHp: 30, status: 0 });
  w(0x02320000, core([P[0], { ...P[1], hp: 0 }])); // Pidgey faints → back to the one still standing
  assert.equal(poll(read, state).fight.active.index, 0);
  flag(0x2800);
  poll(read, state);
  assert.equal(state.activePid, null); // forgotten after the battle
});

test('"a missed encounter costs the whole pair" off: the partner’s catch is no rule violation', () => {
  const d = mkDoc();
  d.set('enc:route-29:p1', { outcome: 'missed' });
  d.set('enc:route-29:p2', { outcome: 'caught', species: 16 });
  d.set('party:p2', ['route-29']);
  d.set('live:p2', { source: 'live', party: [], at: Date.now() }); // (p2 is playing: a team read right now)
  const rd = { types: () => ['normal'], familyRoot: (id) => id };
  const failed = (doc) => R.checks(doc, HG, rd).some((c) => c.area === 'route-29' && c.level === 'error');
  assert.equal(failed(d), true);
  d.set('rules', { ...R.rules(d), failKillsPair: false });
  assert.equal(failed(d), false);
  // the row still says what happened – someone missed – and the stream API agrees (#38)
  assert.equal(R.pairState(d, 'route-29', ['p1', 'p2']).state, 'failed');
});

test('"a missed encounter costs the whole pair" off: the usable catch counts for the type clause (#38)', () => {
  const d = mkDoc();
  d.set('enc:route-29:p1', { outcome: 'missed', species: 19 }); // the one that got away
  d.set('enc:route-29:p2', { outcome: 'caught', species: 16, key: 'b' });
  d.set('enc:route-30:p1', { outcome: 'caught', species: 19, key: 'c' });
  d.set('enc:route-30:p2', { outcome: 'caught', species: 21, key: 'd' });
  d.set('party:p1', ['route-30']);
  d.set('party:p2', ['route-29', 'route-30']);
  const rd = { types: () => ['normal'], familyRoot: (id) => id };
  const typeWarn = (doc) => R.checks(doc, HG, rd).filter((c) => c.level === 'warn' && /type/i.test(c.text));
  d.set('rules', { typeClause: 'player' });
  assert.equal(typeWarn(d).length, 0, 'rule on: the catch may not be used at all (an error, not a type warning)');
  d.set('rules', { typeClause: 'player', failKillsPair: false });
  assert.equal(typeWarn(d).length, 1, 'rule off: Pidgey is in the team and shares Spearow\'s type');
  assert.equal(R.checks(d, HG, rd).some((c) => c.level === 'warn' && /partner|group/i.test(c.text) && c.area === 'route-29'), false, 'nobody is asked to add the missed one');
});

test('auto-death: a new catch already at 0 HP dies in the same pass (#39)', () => {
  const d = mkDoc();
  const SOLO = { ...HG, mode: 'nuzlocke', players: { p1: { name: 'Lou' } } };
  d.set('rules', { blackout: 'off' });
  R.applySnapshot(d, SOLO, 4, 'p1', { source: 'live', party: [mon()] });
  const res = R.applySnapshot(d, SOLO, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177, level: 3, metLevel: 3, hp: 0 })] },
    { battle: { kind: 'wild', enemy: { species: 19, level: 4 } } });
  assert.deepEqual(res.newCatches, ['route-29']);
  assert.deepEqual(res.deaths, ['route-29']);
  assert.equal(res.alerts.length, 0);
  assert.equal(d.get('enc:route-29:p1').species, 16);
  assert.deepEqual([d.get('pair:route-29').state, d.get('pair:route-29').killer?.species], ['dead', 19]);
  // auto-death off: the player is asked, as for a Pokémon tracked before
  const m = mkDoc();
  m.set('rules', { autoDeath: false });
  R.applySnapshot(m, SOLO, 4, 'p1', { source: 'live', party: [mon()] });
  const r2 = R.applySnapshot(m, SOLO, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177, hp: 0 })] });
  assert.deepEqual([r2.deaths, r2.alerts.map((a) => [a.type, a.area])], [[], [['fainted', 'route-29']]]);
  assert.notEqual(m.get('pair:route-29', null)?.state, 'dead');
});

test('SoulLink with auto-death off: 0 HP is no death – the wipe counts once the player confirms one (#40)', () => {
  const d = mkDoc();
  d.set('rules', { autoDeath: false });
  const M = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' } } };
  R.applySnapshot(d, M, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177 })] });
  const res = R.applySnapshot(d, M, 4, 'p1', { source: 'live', party: [mon({ hp: 0 }), mon({ key: 'k2', species: 16, metLocation: 177, hp: 0 })] });
  assert.deepEqual(res.alerts.map((a) => a.type), ['fainted', 'fainted'], 'the player is asked about each one');
  assert.equal(R.wipedSlot(d, ['p1'], M), null);
  R.markDead(d, M, 'starter', { slot: 'p1' });
  assert.equal(R.wipedSlot(d, ['p1'], M), 'p1');
});

test('a catch read before the game wrote its met data is not filed under "Mystery Zone"', () => {
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()] }); // starter
  // the wild Pokémon is in the party already, place and level still 0
  const res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 148, level: 2, metLocation: 0, metLevel: 0 })] });
  assert.equal(Object.keys(d.scan('area:')).length, 0, 'no Mystery Zone area');
  assert.equal(res.inbox.length, 0);
  // a moment later the met data is there → filed under the real route
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 148, level: 2, metLocation: 177, metLevel: 2 })] });
  assert.equal(d.get('enc:route-29:p1').species, 148);
});

test('hatched eggs and in-game trades are no route encounter – they go to the inbox', () => {
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()] });
  const res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(),
    mon({ key: 'egg', species: 175, metLocation: 177, metLevel: 0 }), // hatched on Route 29
    mon({ key: 'trade', species: 21, metLocation: 2001, metLevel: 10 })] }); // in-game trade
  assert.equal(d.get('enc:route-29:p1', null), null, 'the hatch place stays free for a real catch');
  assert.deepEqual(res.inbox.map((i) => [i.mon.key, i.reason]), [['egg', 'egg'], ['trade', 'special']]);
});

test('the whole team down → the run fails once; "play on" waves it off until the next death', () => {
  const d = mkDoc();
  const M = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' } } };
  R.applySnapshot(d, M, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 16, metLocation: 177 })] });
  assert.equal(R.wipedSlot(d), null);
  // the starter falls, Pidgey still stands
  R.applySnapshot(d, M, 4, 'p1', { source: 'live', party: [mon({ hp: 0 }), mon({ key: 'k2', species: 16, metLocation: 177 })] });
  assert.equal(d.get('pair:starter').state, 'dead');
  assert.equal(R.wipedSlot(d), null);
  // Pidgey falls too (an egg in the party doesn't count)
  R.applySnapshot(d, M, 4, 'p1', { source: 'live', party: [mon({ hp: 0 }), mon({ key: 'k2', species: 16, metLocation: 177, hp: 0 }), mon({ key: 'e', species: 175, isEgg: true })] });
  assert.equal(R.wipedSlot(d), 'p1');
  assert.equal(R.failRun(d, M, 'p1'), true);
  assert.equal(d.get('run:status').state, 'failed');
  assert.equal(d.get('run:status').auto, true);
  assert.equal(R.failRun(d, M, 'p1'), false, 'only once');
  assert.ok(feedTexts(d).some((x) => x.includes('Lou')));
  // "mistake – play on": the same wipe doesn't end it again …
  R.resumeRun(d, 'p1');
  assert.equal(d.get('run:status', null), null);
  assert.equal(R.wipedSlot(d), null);
});

test('removing or swapping a catch by hand is logged with who did it', () => {
  const d = mkDoc();
  const M = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' } } };
  R.applySnapshot(d, M, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'k2', species: 246, metLocation: 220 })] });
  const area = Object.keys(d.scan('enc:')).find((k) => k.endsWith(':p1') && !k.startsWith('starter')).slice(0, -3);
  R.setEncounter(d, M, area, 'p1', { outcome: 'caught', species: 244 }, { by: 'p2' });
  R.setEncounter(d, M, area, 'p1', null, { by: 'p1' });
  const edits = R.feedList(d).filter((f) => f.type === 'edit');
  assert.equal(edits.length, 2);
  assert.deepEqual(edits.map((f) => f.editor).sort(), ['p1', 'p2']);
  assert.ok(edits.some((f) => f.text.includes('Robin')) && edits.some((f) => f.text.includes('Lou')));
});

test('a second catch in an area never replaces the first by itself (Larvitar → Entei needed a manual delete)', () => {
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon()] }); // starter
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'larvitar', species: 246, metLocation: 220, level: 3 })] });
  const area = Object.keys(d.scan('enc:')).find((k) => k.endsWith(':p1') && !k.startsWith('starter')).slice(0, -3);
  assert.equal(d.get(`enc:${area}:p1`).species, 246);
  // Larvitar released, Entei caught in the same area: Entei goes to the inbox, the area keeps Larvitar
  for (let i = 0; i < 3; i++) {
    const res = R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'entei', species: 244, metLocation: 220, level: 4 })] });
    assert.equal(d.get(`enc:${area}:p1`).species, 246, 'still Larvitar');
    assert.deepEqual(res.inbox.map((x) => [x.mon.species, x.reason]), [[244, 'occupied']]);
  }
  // only removing the entry by hand frees the area – and that is logged now
  R.setEncounter(d, HG, area, 'p1', null, { by: 'p1' });
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon(), mon({ key: 'entei', species: 244, metLocation: 220, level: 4 })] });
  assert.equal(d.get(`enc:${area}:p1`).species, 244);
  assert.ok(R.feedList(d).some((f) => f.type === 'edit'));
});

test('a level outside 1–100 is never stored, and a big jump counts only once the next snapshot agrees', () => {
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon({ level: 8 })] });
  assert.equal(d.get('enc:starter:p1').level, 8);
  // garbage from a torn read (or a partner on an older version): neither the encounter nor the synced team take it
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon({ level: 172 })] });
  assert.equal(d.get('enc:starter:p1').level, 8);
  assert.equal(d.get('live:p1').party[0].level, 8);
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon({ level: 0 })] });
  assert.equal(d.get('live:p1').party[0].level, 8);
  // +1 (a level-up) is taken at once
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon({ level: 9 })] });
  assert.equal(d.get('enc:starter:p1').level, 9);
  // Lv. 9 → 60 in one step: implausible – only when the next snapshot still says 60 (a savestate, a hack)
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon({ level: 60 })] });
  assert.equal(d.get('enc:starter:p1').level, 9);
  assert.equal(d.get('live:p1').party[0].level, 9);
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon({ level: 60 })] });
  assert.equal(d.get('enc:starter:p1').level, 60);
  assert.equal(d.get('live:p1').party[0].level, 60);
});

test('HGSS: the active battler comes from the battle mon struct – a switch shows at once, before any hit', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }, { pid: 0x11111112, species: 16, hp: 30, maxHp: 30 }, { pid: 0x11111113, species: 19, hp: 15, maxHp: 15 }];
  w(CORE, core(P));
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 19, tid: 1 }]));
  w(0x02320000, core(P));
  // BattleMon of player battler 0 (pokeheartgold include/battle/battle.h): species +0x00, personality +0x68
  const mon0 = BASE + 0x49e7c - 0x68;
  const sendOut = (p) => {
    w(mon0, [p.species & 0xff, p.species >> 8]);
    w(mon0 + 0x68, [p.pid & 0xff, (p.pid >>> 8) & 0xff, (p.pid >>> 16) & 0xff, p.pid >>> 24]);
  };
  sendOut(P[0]);
  flag(0x2100);
  assert.equal(poll(read, state, 3).fight.active.index, 0);
  sendOut(P[2]); // switched to Rattata – nothing hit yet
  assert.deepEqual(poll(read, state).fight.active, { index: 2, hp: 15, maxHp: 15, status: 0 });
  // the lead takes a hit later (a heuristic would jump back to it): still Rattata
  w(0x02320000, core([{ ...P[0], hp: 12 }, P[1], P[2]]));
  assert.equal(poll(read, state).fight.active.index, 2);
  // a PID that isn't ours (the struct being reloaded / something else) is ignored: the last one stays …
  w(mon0 + 0x68, [1, 2, 3, 4]);
  assert.equal(poll(read, state).fight.active.index, 2);
  // … until the HP-change heuristic sees another mon take a hit
  w(0x02320000, core([{ ...P[0], hp: 8 }, P[1], P[2]]));
  assert.equal(poll(read, state).fight.active.index, 0);
});

// The battle's BattleMon array (addresses.json battleMons): battler 0 the player's, 1 the opponent's, 2/3 the
// second ones in a double battle – 0xC0 bytes each.
const BMONS = BASE + 0x49e14;
function bmon({ species, level = 10, hp = 20, maxHp = 20, pid, otId = 4242, status = 0, moves = [33] }) {
  const d = new Uint8Array(0xc0);
  const dv = new DataView(d.buffer);
  dv.setUint16(0, species, true);
  moves.forEach((m, i) => dv.setUint16(0x0c + i * 2, m, true));
  d[0x34] = level;
  dv.setUint32(0x4c, hp, true);
  dv.setUint32(0x50, maxHp, true);
  dv.setUint32(0x68, pid, true);
  dv.setUint32(0x6c, status, true);
  dv.setUint32(0x74, otId, true);
  return d;
}
const sendOutAll = (w, battlers) => battlers.forEach((b, i) => w(BMONS + i * 0xc0, b ? bmon(b) : new Uint8Array(0xc0)));

test('HGSS: the opponent comes from the battle structs, not from a party copy in the heap', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }];
  w(CORE, core(P));
  // the heap holds a trainer's whole party (or an earlier battle's freed copy) – a guess that can be wrong
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 245, tid: 1, level: 40, hp: 150, maxHp: 150 }]));
  flag(0x2100);
  sendOutAll(w, [{ ...P[0], level: 10 }, { species: 300, level: 2, hp: 14, maxHp: 14, pid: 0xbbbb0001 }]);
  const { fight, party } = poll(read, state, 3);
  assert.deepEqual(fight.enemy, { species: 300, level: 2, hp: 14, maxHp: 14, shiny: false, moves: [33], status: 0 }); // (BattleMon.status: none)
  assert.equal(fight.kind, 'wild', 'a wild Pokémon carries the player’s ID');
  assert.deepEqual(fight.active, { index: 0, hp: 20, maxHp: 20, status: 0 });
  // a hit shows at once, on both sides
  sendOutAll(w, [{ ...P[0], hp: 11, status: 8 }, { species: 300, level: 2, hp: 3, maxHp: 14, pid: 0xbbbb0001 }]);
  const next = poll(read, state);
  assert.equal(next.fight.enemy.hp, 3);
  assert.deepEqual(withBattleHp(party, next.fight).map((x) => [x.hp, x.status]), [[11, 8]]);
});

test('HGSS: a trainer battle follows the opponent’s switches and its next Pokémon; doubles show the one standing', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }];
  w(CORE, core(P));
  flag(0x2100);
  sendOutAll(w, [P[0], { species: 16, level: 4, hp: 15, maxHp: 15, pid: 0xc1, otId: 777 }]);
  let f = poll(read, state, 2).fight;
  assert.equal(f.kind, 'trainer');
  assert.equal(f.enemy.species, 16);
  sendOutAll(w, [P[0], { species: 19, level: 5, hp: 18, maxHp: 18, pid: 0xc2, otId: 777 }]); // the next one is sent out
  assert.equal(poll(read, state).fight.enemy.species, 19);
  // double battle: battler 1 fainted, battler 3 still standing
  sendOutAll(w, [P[0], { species: 19, level: 5, hp: 0, maxHp: 18, pid: 0xc2, otId: 777 }, null, { species: 41, level: 6, hp: 20, maxHp: 20, pid: 0xc3, otId: 777 }]);
  f = poll(read, state).fight;
  assert.equal(f.enemy.species, 41);
  assert.equal(f.double, true);
});

test('HGSS: a double battle lists both opponents and both of the player’s Pokémon that are out (battle helper)', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }, { pid: 0x11111112, species: 16, hp: 30, maxHp: 30 }, { pid: 0x11111113, species: 19, hp: 15, maxHp: 15 }];
  w(CORE, core(P));
  flag(0x2100);
  // battlers: 0 = Chikorita, 1 = Zubat, 2 = Rattata (the player's second), 3 = Geodude
  sendOutAll(w, [P[0], { species: 41, level: 6, hp: 20, maxHp: 20, pid: 0xc1, otId: 777 }, { ...P[2], hp: 11 }, { species: 74, level: 7, hp: 22, maxHp: 22, pid: 0xc2, otId: 777 }]);
  let f = poll(read, state, 2).fight;
  assert.equal(f.double, true);
  assert.deepEqual(f.foes.map((x) => x.species), [41, 74]);
  assert.equal(f.enemy.species, 41, 'the first one still leads (overlays, missed-encounter logic)');
  assert.deepEqual(f.actives.map((a) => a.index), [0, 2]);
  assert.equal(f.active.index, 0);
  assert.equal(f.party.find((m) => m.pid === P[2].pid).hp, 11, 'the second battler’s HP comes from its struct');
  // one opponent down: only the one standing is listed
  sendOutAll(w, [P[0], { species: 41, level: 6, hp: 0, maxHp: 20, pid: 0xc1, otId: 777 }, P[2], { species: 74, level: 7, hp: 22, maxHp: 22, pid: 0xc2, otId: 777 }]);
  f = poll(read, state).fight;
  assert.equal(f.enemy.species, 74);
  assert.equal(f.foes, undefined);
  // a multi battle: the second battler on the player's side is the partner's – not ours, not listed
  sendOutAll(w, [P[0], { species: 41, level: 6, hp: 20, maxHp: 20, pid: 0xc1, otId: 777 }, { species: 25, level: 9, hp: 25, maxHp: 25, pid: 0xbeef }, { species: 74, level: 7, hp: 22, maxHp: 22, pid: 0xc2, otId: 777 }]);
  f = poll(read, state).fight;
  assert.equal(f.actives, undefined);
  assert.equal(f.active.index, 0);
});

test('HGSS: the previous battle’s opponent never shows at the start of the next one; a switch doesn’t blank the panel', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }];
  w(CORE, core(P));
  flag(0x2100);
  sendOutAll(w, [P[0], { species: 245, level: 40, hp: 150, maxHp: 150, pid: 0xdead0001 }]);
  assert.equal(poll(read, state, 2).fight.enemy.species, 245);
  flag(0x2800);
  assert.equal(poll(read, state).fight, null);
  // next battle: the structs still hold Suicune until the game resets them → a battle, no opponent yet
  flag(0x2100);
  let f = poll(read, state).fight;
  assert.equal(f.enemy, null);
  sendOutAll(w, [null, null]); // zeroed while the battle is set up
  assert.equal(poll(read, state).fight.enemy, null);
  sendOutAll(w, [P[0], { species: 245, level: 40, hp: 150, maxHp: 150, pid: 0xdead0001 }]); // same PID again (a rematch): fine now
  assert.equal(poll(read, state).fight.enemy.species, 245);
  // the struct is rewritten for a moment (a switch, a move animation): the panel keeps the opponent
  w(BMONS + 0xc0, new Uint8Array(0xc0));
  f = poll(read, state).fight;
  assert.equal(f.enemy.species, 245);
  // longer than that: no opponent – but never a guess from the heap once the structs have worked
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 16, tid: 1 }]));
  const realNow = Date.now;
  try {
    const t0 = realNow();
    Date.now = () => t0 + 4000;
    f = poll(read, state, 5).fight;
    assert.equal(f.enemy, null);
  } finally {
    Date.now = realNow;
  }
});

test('HGSS: the active index refers to the save party order even if the battle copy is ordered differently', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }, { pid: 0x11111112, species: 16, hp: 30, maxHp: 30 }];
  w(CORE, core(P));
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 19, tid: 1 }]));
  w(0x02320000, core([P[1], P[0]]));
  flag(0x2100);
  poll(read, state, 3);
  w(0x02320000, core([{ ...P[1], hp: 9 }, P[0]])); // Pidgey (save slot 1) is hit
  assert.deepEqual(poll(read, state).fight.active, { index: 1, hp: 9, maxHp: 30, status: 0 });
});

test('while RAM is read live, a save file (older party: last in-game save, or a loaded savestate’s) changes nothing', () => {
  const d = mkDoc();
  R.applySnapshot(d, HG, 4, 'p1', { source: 'live', party: [mon({ level: 14, hp: 31, maxHp: 40, status: 8 })] });
  R.applySnapshot(d, HG, 4, 'p1', { source: 'save', party: [mon({ level: 12, hp: 35, maxHp: 35, status: 0 })], boxes: [] });
  const m = d.get('live:p1').party[0];
  assert.deepEqual([m.level, m.hp, m.maxHp, m.status], [14, 31, 40, 8]);
  assert.equal(d.get('enc:starter:p1').level, 14);
  // no live reads for a while (external emulator, or the game closed): the save file counts again
  const realNow = Date.now;
  try {
    const t0 = realNow();
    Date.now = () => t0 + 120000;
    R.applySnapshot(d, HG, 4, 'p1', { source: 'save', party: [mon({ level: 15, hp: 44, maxHp: 44 })], boxes: [] });
    assert.equal(d.get('live:p1').party[0].level, 15);
  } finally {
    Date.now = realNow;
  }
});

test('HGSS: the live battle copy read mid-write keeps its last HP – a fainted mon never flashes its old HP again', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 2, maxHp: 21 }];
  w(CORE, core(P)); // the save party: HP from before the battle
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 161, tid: 1, level: 3, hp: 10, maxHp: 15 }]));
  w(0x02305000, core([{ ...P[0], hp: 0 }])); // the battle's live copy: fainted
  flag(0x2100);
  const hpNow = () => { const p = poll(read, state); return withBattleHp(p.party, p.fight)[0].hp; };
  for (let i = 0; i < 6; i++) hpNow();
  assert.equal(hpNow(), 0);
  // the game rewrites the copy (decrypts its battle stats in place): unreadable for a poll or two
  const saved = read(0x02305000 + 8 + 136, 100);
  w(0x02305000 + 8 + 136, saved.map((b, i) => b ^ (i * 37 + 11)));
  assert.equal(hpNow(), 0, 'held, not the save party’s 2 HP');
  assert.equal(hpNow(), 0);
  // … and through a full rescan of the heap (the scan passed the copy while it was unreadable)
  for (let i = 0; i < 4; i++) poll(read, state);
  w(0x02305000 + 8 + 136, saved);
  for (let i = 0; i < 4; i++) assert.equal(hpNow(), 0);
});

test('HGSS: a status condition from the battle shows during the battle, not only after it', () => {
  const { w, read, flag } = dsRam();
  const state = {};
  const P = [{ pid: 0x11111111, species: 152, hp: 20, maxHp: 20 }];
  w(CORE, core(P));
  w(0x02300000, core([{ pid: 0xaaaa0001, species: 13, tid: 1, level: 3, hp: 10, maxHp: 15 }]));
  // poisoned in the battle copy (status word 0x88 lives in the encrypted battle stats; set it on the plain struct)
  const plain = new Uint8Array(236);
  const dv = new DataView(plain.buffer);
  dv.setUint32(0, P[0].pid, true); dv.setUint16(8, 152, true); dv.setUint16(0x0c, 4242, true); dv.setUint16(0x46, 177, true);
  dv.setUint32(0x88, 8, true); plain[0x8c] = 10; dv.setUint16(0x8e, 17, true); dv.setUint16(0x90, 20, true);
  w(0x02305000, [6, 0, 0, 0, 1, 0, 0, 0, ...encryptPK4(plain)]);
  flag(0x2100);
  const p = poll(read, state, 6);
  assert.deepEqual(withBattleHp(p.party, p.fight).map((x) => [x.hp, x.status]), [[17, 8]]);
});

// ---------------------------------------------------------------------------
// Black 2 battles (#11, #12): the party copies in the heap keep the HP the battle started with; the battle's own
// structs ({ species, max HP, HP, … level at +12 }, one per team member, 0x0C after a pointer to that Pokémon in the
// battle's party copy) and its team-order pointer arrays say who is out and how much HP is left.

const B2E = findEntry(TABLE, { platform: 'nds', code: 'IREO' });
function b2Battle() {
  const { m, w, read } = dsRam();
  const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, v >>> 24];
  const flag = (v) => w(0x021b5138, [v & 0xff, v >> 8]);
  // `pp`: the Pokémon in the battle's party copy (copy + 8 + slot × 220) – left as it is when not given
  const struct = (addr, { species, maxHp, hp, level }, pp) => {
    if (pp) w(addr - 0x0c, u32(pp));
    w(addr, [species & 0xff, species >> 8, maxHp & 0xff, maxHp >> 8, hp & 0xff, hp >> 8, 0, 0, 0, 0, 0, 0, level, 0]);
  };
  return { m, w, read, flag, struct, u32 };
}
const g5 = ({ pid, species, level, hp, maxHp, tid = 4242 }) => ({ pid, species, level, hp, maxHp, tid, size: 220 });
const g5party = (mons) => mons.map((x) => ({ key: `${x.pid.toString(16).padStart(8, '0')}-${x.tid ?? 4242}-0`, pid: x.pid, species: x.species, level: x.level, hp: x.hp, maxHp: x.maxHp, status: 0, moves: [] }));

test('Black 2: the Pokémon you switch in shows on the battle helper, with its live HP (#11)', () => {
  const { w, read, flag, struct, u32 } = b2Battle();
  const TEPIG = { pid: 0x2c11a051, species: 498, level: 6, hp: 21, maxHp: 24 };
  const PURR = { pid: 0x7afdb84b, species: 509, level: 4, hp: 9, maxHp: 18 };
  const PATRAT = { pid: 0x1234, species: 504, level: 4, hp: 18, maxHp: 18 };
  const party = g5party([TEPIG, PURR]);
  w(0x02320000, core([TEPIG, PURR].map(g5)));
  w(0x02300000, core([g5(PATRAT)]));
  // the battle structs (two copies each, as in the game) and the team order arrays: battle order, own order
  const S = { tepig: 0x0225b1f0, purr: 0x0225b414, patrat: 0x0225b638 };
  struct(S.tepig, TEPIG, 0x02320008); struct(S.tepig + 0x66c, TEPIG, 0x02320008);
  struct(S.purr, PURR, 0x02320008 + 220); struct(S.purr + 0x66c, PURR, 0x02320008 + 220);
  struct(S.patrat, PATRAT, 0x02300008);
  const order = (a, b) => w(0x0225736c, [...u32(a - 0x0c), ...u32(b - 0x0c)]);
  order(S.tepig, S.purr);
  w(0x022573ec, [...u32(S.tepig - 0x0c), ...u32(S.purr - 0x0c)]);
  flag(0x2100);
  const state = {};
  let f = null;
  for (let i = 0; i < 6; i++) f = readLiveBattle(B2E, read, T, state, party);
  assert.equal(f.enemy.species, 504);
  assert.equal(f.active.index, 0, 'Tepig leads');
  // switched to Purrloin, which takes a hit: the battle order array turns, the copies still say 9 HP
  order(S.purr, S.tepig);
  struct(S.purr, { ...PURR, hp: 2 });
  f = readLiveBattle(B2E, read, T, state, party);
  assert.deepEqual(f.active, { index: 1, hp: 2, maxHp: 18, status: 0 });
  assert.deepEqual(withBattleHp(party, f).map((x) => x.hp), [21, 2]);
  // the battle ends: next battle starts with the lead again
  flag(0x2800);
  assert.equal(readLiveBattle(B2E, read, T, state, party), null);
});

test('Black 2: a trainer’s next Pokémon shows once the first one fainted – the copies keep its starting HP (#11)', () => {
  const { w, read, flag, struct, u32 } = b2Battle();
  const TEPIG = { pid: 0x2c11a051, species: 498, level: 8, hp: 26, maxHp: 26 };
  const A = { pid: 0x51, species: 506, level: 7, hp: 22, maxHp: 22, tid: 777 };
  const B = { pid: 0x52, species: 504, level: 8, hp: 24, maxHp: 24, tid: 777 };
  const party = g5party([TEPIG]);
  w(0x02320000, core([g5(TEPIG)]));
  w(0x02300000, core([g5(A), g5(B)]));
  struct(0x0225b1f0, TEPIG, 0x02320008);
  struct(0x0225b414, A, 0x02300008);
  struct(0x0225b638, B, 0x02300008 + 220);
  w(0x0225736c, u32(0x0225b1f0 - 0x0c));
  flag(0x2100);
  const state = {};
  let f = null;
  for (let i = 0; i < 6; i++) f = readLiveBattle(B2E, read, T, state, party);
  assert.equal(f.kind, 'trainer');
  assert.deepEqual([f.enemy.species, f.enemy.hp], [506, 22]);
  struct(0x0225b414, { ...A, hp: 0 }); // Lillipup faints, Patrat comes in
  f = readLiveBattle(B2E, read, T, state, party);
  assert.deepEqual([f.enemy.species, f.enemy.hp], [504, 24]);
});

test('Black 2: the panel stays for a whole long battle and through a poll without an opponent copy (#12)', () => {
  const { w, read, flag, struct } = b2Battle();
  const TEPIG = { pid: 0x2c11a051, species: 498, level: 6, hp: 21, maxHp: 24 };
  const PATRAT = { pid: 0x1234, species: 504, level: 4, hp: 18, maxHp: 18 };
  const party = g5party([TEPIG]);
  w(0x02320000, core([g5(TEPIG)]));
  w(0x02300000, core([g5(PATRAT)]));
  struct(0x0225b1f0, TEPIG, 0x02320008);
  struct(0x0225b414, PATRAT, 0x02300008);
  flag(0x2100);
  const state = {};
  for (let i = 0; i < 6; i++) readLiveBattle(B2E, read, T, state, party);
  const realNow = Date.now;
  try {
    const t0 = realNow();
    // ten minutes in the battle menu: nothing changes in the copies – the battle flag keeps it on the panel
    Date.now = () => t0 + 600000;
    assert.equal(readLiveBattle(B2E, read, T, state, party).enemy.species, 504);
    // the opponent's copy is rewritten for a poll: the last one stays instead of a blank panel
    w(0x02300000, new Uint8Array(8 + 220));
    assert.equal(readLiveBattle(B2E, read, T, state, party).enemy.species, 504);
    flag(0x2800);
    assert.equal(readLiveBattle(B2E, read, T, state, party), null);
  } finally {
    Date.now = realNow;
  }
});
