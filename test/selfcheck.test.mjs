// The live readers' self-check (shared/live/selfcheck.mjs): the Game Boy stat recalculation, the readers' verdicts,
// owner and battle plausibility, the session's SelfCheck – and what it costs per poll (the live reader runs every 700 ms).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gbStat, gbMonStatsOk, gbPartyCheck, gbBaseFromApi, gbBaseFromRom, partyVerdict, ownerOk, battleOk, noteCheck, takeChecks, SelfCheck, FAILS, RECOVER, SLOW_MS } from '../shared/live/selfcheck.mjs';
import { findEntry, readLiveParty, LiveTables } from '../shared/live/parse.mjs';
import { readLocation } from '../shared/live/location.mjs';

const L = (f) => JSON.parse(readFileSync(new URL(`../shared/data/${f}`, import.meta.url)));
const TABLE = L('addresses.json');
const API = L('pokeapi.json');
const tables = { charsetGen1: L('charset_gen1.json'), charsetGen2: L('charset_gen2.json'), gen1Index: L('gen1_index_to_dex.json') };
const base = gbBaseFromApi(API);
const T = new LiveTables({ ...tables, gbBase: base });
const T0 = new LiveTables(tables); // (no base stats: not checked, as before)

const w16be = (b, o, v) => {
  b[o] = (v >> 8) & 0xff;
  b[o + 1] = v & 0xff;
};
const dexToIndex1 = (() => {
  const m = L('gen1_index_to_dex.json');
  const src = m.map || m.table || m;
  const out = {};
  for (const [k, v] of Object.entries(src)) if (!k.startsWith('_')) out[v] = Number(k);
  return out;
})();

/**
 * A Game Boy party struct as the game stores it: species, level, DVs [atk, def, spe, spc], stat experience [hp, atk,
 * def, spe, spc] and the stats the game calculated (from `statExpAtCalc` – the stat experience when they were last
 * recalculated; `stats` overrides them).
 */
function gbMon(gen, { species, level, dvs = [10, 9, 8, 7], statExp = [0, 0, 0, 0, 0], statExpAtCalc = null, stats = null, hp = null, ot = 0x1234 }) {
  const d = new Uint8Array(gen === 1 ? 44 : 48);
  d[0] = gen === 1 ? dexToIndex1[species] : species;
  const dvAt = gen === 1 ? 0x1b : 0x15;
  const seAt = gen === 1 ? 0x11 : 0x0b;
  const stAt = gen === 1 ? 0x22 : 0x24;
  d[dvAt] = (dvs[0] << 4) | dvs[1];
  d[dvAt + 1] = (dvs[2] << 4) | dvs[3];
  statExp.forEach((v, i) => w16be(d, seAt + 2 * i, v));
  w16be(d, gen === 1 ? 0x0c : 0x06, ot);
  d[gen === 1 ? 0x21 : 0x1f] = level;
  const b = base(species, gen);
  const hpDv = ((dvs[0] & 1) << 3) | ((dvs[1] & 1) << 2) | ((dvs[2] & 1) << 1) | (dvs[3] & 1);
  const dv = [hpDv, ...dvs];
  const se = statExpAtCalc || statExp;
  const calc = stats || b.map((bs, i) => gbStat(bs, dv[Math.min(i, 4)], se[Math.min(i, 4)], level, i === 0));
  calc.forEach((v, i) => w16be(d, stAt + 2 * i, v));
  w16be(d, gen === 1 ? 0x01 : 0x22, hp ?? calc[0]);
  return d;
}

/** Sparse bus memory. */
function memory() {
  const blocks = [];
  return {
    write(addr, bytes) { blocks.push({ addr, bytes: Uint8Array.from(bytes) }); },
    read(addr, len) {
      const out = new Uint8Array(len);
      for (const b of blocks) {
        for (let i = 0; i < len; i++) {
          const o = addr + i - b.addr;
          if (o >= 0 && o < b.bytes.length) out[i] = b.bytes[o];
        }
      }
      return out;
    },
  };
}

/** Red's WRAM with a party (pokered wPartyCount 0xD163, wPartyMons 0xD16B, nicknames 0xD2B5). */
function redWram(mons, entry) {
  const m = memory();
  const count = parseInt(entry.partyCountAddr, 16);
  m.write(count, [mons.length, ...mons.map((d) => d[0]), 0xff]);
  mons.forEach((d, i) => m.write(parseInt(entry.partyAddr, 16) + i * entry.structSize, d));
  for (let i = 0; i < mons.length; i++) m.write(parseInt(entry.nicknamesAddr, 16) + i * entry.nameLength, [0x80, 0x50]);
  return m;
}

test('Game Boy stats: the games\' formula (pokered/pokecrystal CalcStat)', () => {
  // Charmander L5, DVs 0, no stat experience: 18 HP (the matrix's Charmander L5 18/18)
  assert.equal(gbStat(39, 0, 0, 5, true), 18);
  // Pikachu (Gen 1: 35/55/30/90/50) L50, DVs 15, full stat experience: HP ⌊(100 + 63) × 50/100⌋ + 60 = 141, Attack 106
  assert.equal(gbStat(35, 15, 65535, 50, true), 141);
  assert.equal(gbStat(55, 15, 65535, 50), 106);
  // the stat experience bonus is ⌊ceil(√exp) / 4⌋: 1 → 0, 16 → 1, 17 → 1 (ceil(√17) = 5), 25 → 1, 26 → 1 (6/4), 36 → 1, 37 → 1 (7/4), 49 → 1, 50 → 2
  assert.equal(gbStat(100, 0, 49, 100) - gbStat(100, 0, 0, 100), 1);
  assert.equal(gbStat(100, 0, 50, 100) - gbStat(100, 0, 0, 100), 2);
  // the highest a stat gets: base 255, DV 15, full stat experience at level 100 – ⌊603 × 100/100⌋ + 5
  assert.equal(gbStat(255, 15, 65535, 100), 608);
  // (the top end of the check allows a bonus of 64: a root of 256 for the last stat experience)
  assert.equal(gbStat(255, 15, 65535, 100, false, 256), 609);
});

test('base stats: the app\'s per generation (Gen 1 Special, Gen 2 before Gen 6\'s changes)', () => {
  assert.deepEqual(base(1, 1), [45, 49, 49, 45, 65]);
  assert.deepEqual(base(1, 2), [45, 49, 49, 45, 65, 65]);
  // Butterfree: Special Attack 80 before Gen 6 (90 after); Gen 1 Special 80
  assert.deepEqual(base(12, 2), [60, 45, 50, 70, 80, 80]);
  assert.equal(base(12, 1)[4], 80);
  assert.equal(base(152, 1), null, 'not a Gen 1 Pokémon');
  assert.equal(base(252, 2), null);
  // a ROM's own (romtypes.mjs gbTypes `stats`) win
  const rom = gbBaseFromRom({ 1: [1, 2, 3, 4, 5] });
  assert.deepEqual(rom(1, 1), [1, 2, 3, 4, 5]);
  assert.equal(rom(2, 1), null);
  assert.equal(gbBaseFromRom(null), null);
});

test('gbMonStatsOk: stored stats between "no stat experience" and "all of it now" – a misread is not', () => {
  for (const gen of [1, 2]) {
    // recalculated just now
    const fresh = gbMon(gen, { species: 25, level: 23, statExp: [900, 1200, 800, 2500, 400] });
    assert.ok(gbMonStatsOk(fresh, gen, base(25, gen)).ok, `Gen ${gen} fresh`);
    // stat experience gained after the last level-up (the stats lag): still fine
    const lag = gbMon(gen, { species: 25, level: 23, statExp: [9000, 12000, 8000, 25000, 4000], statExpAtCalc: [900, 1200, 800, 2500, 400] });
    assert.ok(gbMonStatsOk(lag, gen, base(25, gen)).ok, `Gen ${gen} lagging stats`);
    // another species' numbers (the struct of another language read at the English address reads as garbage)
    const wrong = gbMon(gen, { species: 25, level: 23, stats: gen === 1 ? [70, 41, 30, 60, 38] : [70, 41, 30, 60, 38, 33] });
    const r = gbMonStatsOk(wrong, gen, base(25, gen));
    assert.equal(r.ok, false);
    assert.ok(r.stat >= 0 && Number.isInteger(r.lo) && Number.isInteger(r.hi));
    // a stat above what the stat experience allows
    const high = gbMon(gen, { species: 25, level: 23 });
    w16be(high, (gen === 1 ? 0x22 : 0x24) + 2, 200);
    assert.equal(gbMonStatsOk(high, gen, base(25, gen)).ok, false);
    // no base stats: not checked
    assert.ok(gbMonStatsOk(fresh, gen, null).skipped);
  }
});

test('gbPartyCheck: a team fails when most of it fails – one oddly stored Pokémon among good ones doesn\'t', () => {
  const ok = (sp, lv) => ({ d: gbMon(2, { species: sp, level: lv }), species: sp });
  const bad = (sp, lv) => ({ d: gbMon(2, { species: sp, level: lv, stats: [9, 9, 9, 9, 9, 9] }), species: sp });
  assert.deepEqual(gbPartyCheck([ok(155, 8), ok(16, 4)], 2, base), { ok: true, checked: 2, failed: 0 });
  // a traded or edited one among five good ones
  assert.equal(gbPartyCheck([ok(155, 8), ok(16, 4), ok(19, 3), ok(161, 5), bad(41, 6)], 2, base).ok, true);
  // half or more: the place doesn't hold this team
  const half = gbPartyCheck([ok(155, 8), bad(16, 4)], 2, base);
  assert.equal(half.ok, true, 'one of two: not more than half');
  const most = gbPartyCheck([ok(155, 8), bad(16, 4), bad(19, 3)], 2, base);
  assert.equal(most.ok, false);
  assert.equal(most.first.species, 16);
  // one alone that fails: fails
  assert.equal(gbPartyCheck([bad(155, 5)], 2, base).ok, false);
  // eggs and Pokémon without base stats aren't counted; no base stats at all: nothing checked
  assert.deepEqual(gbPartyCheck([{ ...bad(155, 5), isEgg: true }], 2, base), { ok: true, checked: 0, failed: 0 });
  assert.deepEqual(gbPartyCheck([bad(155, 5)], 2, null), { ok: true, checked: 0, failed: 0 });
});

test('readGB: a team whose stats fit is read, one read at the wrong address is not – and says why in state.check', () => {
  const red = findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED' });
  const good = redWram([gbMon(1, { species: 4, level: 6, statExp: [120, 90, 60, 150, 30] })], red);
  const state = {};
  let r = readLiveParty(red, good.read, T, state);
  assert.equal(r.party.length, 1);
  assert.equal(r.party[0].species, 4);
  assert.deepEqual(takeChecks(state), { party: { ok: true } });
  assert.equal(state.check, null, 'handed over once');
  // the same bytes 5 bytes off (another language's layout read with the English addresses): the "stats" are other bytes
  const mon = gbMon(1, { species: 4, level: 6, statExp: [120, 90, 60, 150, 30] });
  const shifted = new Uint8Array(44);
  shifted.set(mon.subarray(0, 0x21));
  shifted[0x21] = 6;
  shifted.set([0, 22, 0, 12, 0, 11, 0, 13, 0, 12].map((v, i) => (i % 2 ? v * 3 : v)), 0x22);
  const s2 = {};
  r = readLiveParty(red, redWram([shifted], red).read, T, s2);
  assert.deepEqual(r, { invalid: true, why: 'stats' });
  assert.equal(s2.check.party.ok, false);
  assert.equal(s2.check.party.why, 'stats');
  assert.equal(s2.check.party.detail.species, 4);
  // without base stats (an older caller): read as before
  assert.equal(readLiveParty(red, redWram([shifted], red).read, T0, {}).party.length, 1);
  // Gen 2 (Crystal)
  const crystal = findEntry(TABLE, { platform: 'gbc', title: 'PM_CRYSTAL', code: 'BYTE' });
  const m = memory();
  const cy = gbMon(2, { species: 158, level: 5 });
  m.write(parseInt(crystal.partyCountAddr, 16), [1, 158, 0xff]);
  m.write(parseInt(crystal.partyAddr, 16), cy);
  m.write(parseInt(crystal.nicknamesAddr, 16), [0x80, 0x50]);
  assert.equal(readLiveParty(crystal, m.read, T, {}).party[0].species, 158);
  w16be(cy, 0x26, 300); // Attack 300 at level 5
  m.write(parseInt(crystal.partyAddr, 16), cy);
  assert.equal(readLiveParty(crystal, m.read, T, {}).why, 'stats');
});

test('LiveTables.withRom: the ROM\'s base stats for a Game Boy game; a modified ROM without them isn\'t checked', () => {
  const own = { header: { system: 'gb', code: '', title: 'POKEMON RED' }, vanilla: false, types: { species: {}, stats: { 4: [1, 1, 1, 1, 1] } } };
  assert.deepEqual(T.withRom(own).gbBase(4, 1), [1, 1, 1, 1, 1]);
  assert.equal(T.withRom({ header: own.header, vanilla: false, types: null }).gbBase, null, 'a hack whose base stats weren\'t found: not checked');
  assert.equal(T.withRom({ header: own.header, vanilla: true, types: null }).gbBase, T.gbBase, 'a retail ROM: the app\'s');
  assert.equal(T.withRom({ header: { system: 'gba', code: 'BPEE', title: 'POKEMON EMER' }, types: null }).gbBase, T.gbBase, 'not a Game Boy game: untouched');
});

test('partyVerdict, ownerOk, battleOk', () => {
  assert.deepEqual(partyVerdict({ party: [] }), { ok: true });
  assert.deepEqual(partyVerdict({ torn: true }), { ok: false, why: 'checksum', strong: false });
  assert.deepEqual(partyVerdict({ invalid: true }), { ok: false, why: 'layout', strong: false });
  assert.deepEqual(partyVerdict({ invalid: true, why: 'stats' }, { party: { ok: false, why: 'stats' } }), { ok: false, why: 'stats', strong: true });
  assert.equal(partyVerdict(null), null);
  assert.equal(partyVerdict({}), null);
  // the trainer owns one of the team (Gen 3 keys: pid-…-otid)
  const team = [{ key: 'abc-1-8f3a2c01' }, { key: 'def-1-12345678' }];
  assert.equal(ownerOk(team, '12345678'), true);
  assert.equal(ownerOk(team, 0x8f3a2c01), true);
  assert.equal(ownerOk(team, 'deadbeef'), false);
  assert.equal(ownerOk([], '12345678'), false);
  assert.equal(ownerOk(team, null), false);
  assert.equal(ownerOk([{ key: 'g1-1234-abcd', otId: 0x1234 }], 0x1234), true);
  // battles
  assert.deepEqual(battleOk(null), { ok: true, none: true });
  assert.equal(battleOk({ enemy: { species: 19, level: 3, hp: 12, maxHp: 13 } }, 1).ok, true);
  assert.deepEqual(battleOk({ enemy: { species: 19, level: 0, hp: 12, maxHp: 13 } }, 1), { ok: false, why: 'level' });
  assert.deepEqual(battleOk({ enemy: { species: 19, level: 3, hp: 14, maxHp: 13 } }, 1), { ok: false, why: 'hp' });
  assert.deepEqual(battleOk({ enemy: { species: 19, level: 3, hp: 0, maxHp: 1200 } }, 1), { ok: false, why: 'maxHp' });
  assert.deepEqual(battleOk({ enemy: { species: 200, level: 3, hp: 1, maxHp: 10 } }, 1), { ok: false, why: 'species' });
  assert.equal(battleOk({ enemy: { species: 20005, level: 3, hp: 1, maxHp: 10 } }, 3).ok, true, 'a hack\'s own Pokémon');
});

test('SelfCheck: a misread the checks can tell is unsure after FAILS reads; "not a team right now" only after SLOW_MS of it', () => {
  const s = new SelfCheck();
  const bad = { ok: false, why: 'checksum' };
  let t = 1000;
  const see = (f, v) => s.see(f, v, (t += 700));
  // before the first good read a failed read is the game without a team yet
  for (let i = 0; i < FAILS * 2; i++) see('party', bad);
  assert.equal(s.usable('party'), true);
  // (not "ok" either: a team that was never read must not look like one that was in the diagnostics – #97)
  assert.deepEqual(s.status(), { status: { party: 'wait' }, why: { party: 'checksum' } });
  see('party', { ok: true });
  assert.deepEqual(s.status(), { status: { party: 'ok' }, why: {} });
  // Red's naming screen: the new Pokémon counted, its data not written yet – a minute of it is nothing
  for (let i = 0; i < 90; i++) see('party', { ok: false, why: 'layout' });
  assert.equal(s.usable('party'), true, 'a team half-written while the player types a name');
  see('party', { ok: true }); // (a good read in between starts the count again)
  // for SLOW_MS on end it is: the place holds no team
  const reads = Math.ceil(SLOW_MS / 700) + 1;
  for (let i = 0; i < reads; i++) see('party', bad);
  assert.equal(s.usable('party'), false);
  assert.deepEqual(s.status(), { status: { party: 'unsure' }, why: { party: 'checksum' } });
  for (let i = 0; i < RECOVER - 1; i++) see('party', { ok: true });
  assert.equal(s.usable('party'), false);
  see('party', { ok: true });
  assert.equal(s.usable('party'), true);
  // strong failures count from the start and at once (a team whose stats no Pokémon can have)
  const u0 = new SelfCheck();
  for (let i = 0; i < FAILS - 1; i++) u0.see('party', { ok: false, why: 'stats', strong: true }, 1);
  assert.equal(u0.usable('party'), true);
  u0.see('party', { ok: false, why: 'stats', strong: true }, 1);
  assert.deepEqual(u0.status().why, { party: 'stats' });
  // changed() for the diagnostics; null verdicts change nothing; reset
  const u = new SelfCheck({ fails: 2, slowMs: 0 });
  assert.equal(u.changed().changed, true);
  assert.equal(u.changed().changed, false);
  u.see('battle', null);
  u.see('battle', { ok: true });
  u.see('battle', { ok: false, why: 'hp' });
  u.see('battle', { ok: false, why: 'hp' });
  assert.deepEqual(u.changed(), { status: { battle: 'unsure' }, why: { battle: 'hp' }, changed: true });
  u.reset();
  assert.deepEqual(u.status(), { status: {}, why: {} });
  // noteCheck / takeChecks
  const st = {};
  noteCheck(st, 'location', false, 'mapHeader');
  noteCheck(null, 'x', true);
  assert.deepEqual(takeChecks(st), { location: { ok: false, why: 'mapHeader' } });
  assert.equal(takeChecks(st), null);
});

test('the place: a gMapHeader that is none of the ROM\'s map headers is no place – and tells the self-check', () => {
  const maps = L('maps.json');
  const e = findEntry(TABLE, { platform: 'gba', code: 'BPEE' });
  const at = parseInt(maps.games.emerald_us.mapHeaderAddr, 16);
  const header = new Uint8Array(0x18);
  const put32 = (o, v) => { for (let i = 0; i < 4; i++) header[o + i] = (v >>> (8 * i)) & 0xff; };
  put32(0, 0x08480000);
  put32(4, 0x08530000);
  header[0x14] = 0x10;
  const read = (a, n) => (a === at ? header.subarray(0, n) : new Uint8Array(n));
  // the ROM's headers (romloc.mjs gen3MapHeaders: events pointer LE + section, as hex)
  const rom = (events, sec) => ({ gen: 3, headers3: [events & 0xff, (events >> 8) & 0xff, (events >> 16) & 0xff, events >>> 24, sec].map((b) => b.toString(16).padStart(2, '0')).join('') });
  const st = {};
  assert.equal(readLocation(maps, e, read, { rom: rom(0x08530000, 0x10), state: st })?.id, 0x10);
  assert.deepEqual(takeChecks(st), { location: { ok: true } });
  assert.equal(readLocation(maps, e, read, { rom: rom(0x08530000, 0x11), state: st }), null);
  assert.deepEqual(takeChecks(st), { location: { ok: false, why: 'mapHeader' } });
});

test('what it costs: the stat check adds a few microseconds per poll (the live reader polls every 700 ms)', () => {
  const red = findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED' });
  const team = [4, 16, 19, 25, 43, 74].map((sp, i) => gbMon(1, { species: sp, level: 10 + i, statExp: [500, 400, 300, 200, 100] }));
  const m = redWram(team, red);
  const ram = new Uint8Array(0x2000);
  for (let a = 0xc000; a < 0xe000; a++) ram[a - 0xc000] = m.read(a, 1)[0];
  const read = (a, n) => ram.subarray(a - 0xc000, a - 0xc000 + n);
  const time = (tables, n) => {
    const state = {};
    readLiveParty(red, read, tables, state);
    const t0 = process.hrtime.bigint();
    for (let i = 0; i < n; i++) readLiveParty(red, read, tables, state);
    return Number(process.hrtime.bigint() - t0) / n / 1000; // µs per poll
  };
  time(T, 2000);
  time(T0, 2000); // (warm-up)
  const withCheck = time(T, 20000);
  const without = time(T0, 20000);
  const extra = withCheck - without;
  console.log(`selfcheck cost: ${without.toFixed(1)} µs → ${withCheck.toFixed(1)} µs per Gen 1 team read (+${extra.toFixed(1)} µs, six Pokémon)`);
  assert.ok(readLiveParty(red, read, T, {}).party.length === 6);
  // (generous for a slow CI machine: under 0.2 ms per 700 ms poll)
  assert.ok(extra < 200, `${extra} µs`);
});
