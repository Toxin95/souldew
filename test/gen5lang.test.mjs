// Black/White and Black 2/White 2 in the other languages (#87, forum, 3.0.3): every language release is in the catalog
// (French, Spanish, Italian, Japanese and Korean beside English and German), a DS game the catalog doesn't name is told
// Gen 4 or Gen 5 by its game code, and the team of a game whose memory souldew doesn't know is the trainer's own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { registerHooks } from 'node:module';
import { matchCatalog, dsGeneration, systemGeneration } from '../shared/romid.mjs';
import { findEntry, readLiveParty, readLiveBattle, battleCode5, battleEndUnsure, playerBattle, LiveTables } from '../shared/live/parse.mjs';
import { gen5BattleCode, BATTLE_CODE5, gen5CodeFamily } from '../shared/live/battle5.mjs';
import { encryptPK4 } from '../shared/gen4save.mjs';
import { runGen } from '../shared/overlay.mjs';
import { gameInfo } from '../shared/playtogether.mjs';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { genFromSystem } = await import('../web/lib/data.mjs');
const { genOfRun } = await import('../web/lib/run.mjs');
const { MissedTracker } = await import('../web/lib/missed.mjs');

const L = (f) => JSON.parse(readFileSync(new URL(`../shared/data/${f}`, import.meta.url)));
const catalog = L('catalog.json');
const TABLE = L('addresses.json');

test('catalog: Black/White and Black 2/White 2 in every language – French, Spanish, Italian, Japanese and Korean too (#87)', () => {
  const langs = { O: 'USA, Europe', D: 'Germany', F: 'France', S: 'Spain', I: 'Italy', J: 'Japan', K: 'Korea' };
  const games = { IRB: 'pokemon-black', IRA: 'pokemon-white', IRE: 'pokemon-black-2', IRD: 'pokemon-white-2' };
  for (const [code3, root] of Object.entries(games)) {
    for (const [l, region] of Object.entries(langs)) {
      const serial = code3 + l;
      const g = catalog.games.find((x) => x.serial === serial);
      assert.ok(g, `${serial} is in the catalog`);
      assert.equal(g.system, 'nds');
      assert.equal(g.generation, 5, serial);
      assert.equal(g.region, region, serial);
      assert.equal(g.variantOf ?? g.id, root, `${serial} is a language release of ${root}`);
      assert.equal(g.crc32.length, 1, `${serial}: the no-intro dump's checksum`);
      assert.match(g.crc32[0], /^[0-9A-F]{8}$/);
      assert.equal(g.uprSupported, true, `${serial}: UPR ZX lists it (gen5_offsets.ini)`);
      if (g.coverLocal) assert.ok(existsSync(new URL(`../web/${g.coverLocal}`, import.meta.url)), `${g.id} cover`);
      // recognised by its checksum, and by its game code alone (a ROM hack of it, a trimmed dump)
      assert.deepEqual(matchCatalog({ system: 'nds', code: serial, title: 'POKEMON W', crc: g.crc32[0] }, catalog), { game: g, exact: true });
      assert.equal(matchCatalog({ system: 'nds', code: serial, title: 'POKEMON W', crc: '00000000' }, catalog).game.id, g.id);
      // live tracking: its own entry (English) or the English one's layout, searched for (scanOnly)
      const e = findEntry(TABLE, { platform: 'nds', code: serial });
      assert.equal(e?.gen, 5, `${serial} is read as Gen 5`);
      assert.equal(!!e.scanOnly, l !== 'O', serial);
    }
  }
  // the checksums of the no-intro dat (libretro-database) for a few of them
  const crc = (s) => catalog.games.find((x) => x.serial === s).crc32[0];
  assert.deepEqual(['IRAF', 'IRBS', 'IREI', 'IRDJ', 'IRBK'].map(crc), ['8B4CBA44', '2CA88FAA', '91E863E7', 'A9833314', '523E8A13']);
  assert.equal(new Set(catalog.games.map((g) => g.id)).size, catalog.games.length, 'ids stay unique');
});

test('a DS game the catalog doesn\'t name is Gen 4 or Gen 5 by its game code – not Gen 4 for all (#87: Route 1 named "Pokémon League")', () => {
  for (const c of ['IRAF', 'IRBO', 'IREJ', 'IRDK', 'irdx']) assert.equal(dsGeneration(c), 5, c);
  for (const c of ['ADAE', 'APAF', 'CPUJ', 'IPKD', 'IPGS']) assert.equal(dsGeneration(c), 4, c);
  assert.equal(dsGeneration('BPEE'), null);
  assert.equal(dsGeneration(''), null);
  assert.equal(systemGeneration('nds', 'IRAF'), 5);
  assert.equal(systemGeneration('nds', 'XXXX'), 4, 'another DS game: Gen 4, as before');
  assert.equal(systemGeneration('nds'), 4);
  assert.deepEqual(['gb', 'sgb', 'gbc', 'gba', '3ds', 'n64'].map((s) => systemGeneration(s)), [1, 1, 2, 3, 6, null]);
  // the run's game block (manifest.game: system, header code, title)
  const fr = { id: null, system: 'nds', code: 'IRAF', title: 'POKEMON W' };
  assert.equal(genFromSystem(fr), 5);
  assert.equal(genFromSystem({ system: 'nds', code: 'CPUF' }), 4);
  assert.equal(genFromSystem({ system: '3ds', generation: 7 }), 7);
  assert.equal(genFromSystem(null), null);
  assert.equal(genOfRun({ game: fr }, null), 5);
  assert.equal(genOfRun({ game: { system: 'nds', code: 'IPKF' } }, null), 4);
  assert.equal(runGen({ game: fr }), 5, 'stream overlays: Gen 5 item names and legendaries');
  assert.equal(runGen({ game: { system: 'nds', code: 'IRBO' } }), 5, '… for the English games too');
  assert.equal(runGen({ game: { system: 'gba', code: 'BPEE' } }), 3);
  assert.equal(gameInfo(fr).gen, 5, 'what the partners are told');
});

// ---- the team of a game whose memory souldew doesn't know (scanOnly): the trainer's own ---------------------------------
const T = new LiveTables({ charsetGen1: L('charset_gen1.json'), charsetGen2: L('charset_gen2.json'), charsetGen3: L('charset_gen3.json'), gen1Index: L('gen1_index_to_dex.json'), gen3Index: L('gen3_index_to_dex.json'), gen4: L('gen4.json') });
function memory() {
  const blocks = [];
  return {
    write(addr, bytes) { blocks.push({ addr, bytes: Uint8Array.from(bytes) }); },
    read(addr, len) {
      const out = new Uint8Array(len);
      for (const b of blocks) {
        const lo = Math.max(addr, b.addr);
        const hi = Math.min(addr + len, b.addr + b.bytes.length);
        if (lo < hi) out.set(b.bytes.subarray(lo - b.addr, hi - b.addr), lo - addr);
      }
      return out;
    },
  };
}
function pk5({ pid, species, level = 9, hp = 25, maxHp = 30, tid = 31337, sid = 4242 }) {
  const mon = new Uint8Array(220);
  const dv = new DataView(mon.buffer);
  dv.setUint32(0, pid, true);
  dv.setUint16(0x08, species, true);
  dv.setUint16(0x0c, tid, true);
  dv.setUint16(0x0e, sid, true);
  mon[0x8c] = level;
  dv.setUint16(0x8e, hp, true);
  dv.setUint16(0x90, maxHp, true);
  for (let i = 0x92; i < 0x9c; i += 2) dv.setUint16(i, 20 + i, true);
  return encryptPK4(mon);
}
const core = (mons) => [6, 0, 0, 0, mons.length, 0, 0, 0, ...mons.flatMap((x) => [...x])];

test('French White (scanOnly): the team is the party in the trainer\'s save data – not an opponent\'s party lower in memory', () => {
  const e = findEntry(TABLE, { platform: 'nds', code: 'IRAF' });
  assert.equal(e.scanOnly, true);
  const m = memory();
  // an opponent's party left in the heap, lower than the player's (another trainer: none of the player's Pokémon – a
  // Pidove: not a catching demo's, which never pass for the team – #18)
  m.write(0x02100000, core([pk5({ pid: 0x0bad0001, species: 519, tid: 999, sid: 1 })]));
  // the player's party in the save data, the trainer data block 0x600 after it (TID/SID at +0x14)
  const SAVE = 0x02234a00;
  m.write(SAVE, core([pk5({ pid: 0x5eed0001, species: 498 })]));
  m.write(SAVE + 0x600 + 0x14, [31337 & 0xff, 31337 >> 8, 4242 & 0xff, 4242 >> 8]);
  const r = readLiveParty(e, m.read, T, {});
  assert.deepEqual(r.party.map((x) => x.species), [498]);
  // no trainer data anywhere yet (a new game): the lowest party, as before
  const m2 = memory();
  m2.write(0x02100000, core([pk5({ pid: 0x0bad0001, species: 519, tid: 999, sid: 1 })]));
  m2.write(SAVE, core([pk5({ pid: 0x5eed0001, species: 498 })]));
  const st = {};
  assert.deepEqual(readLiveParty(e, m2.read, T, st).party.map((x) => x.species), [519]);
  // … and once the trainer data is there, the next scan moves over to the trainer's own party
  m2.write(SAVE + 0x600 + 0x14, [31337 & 0xff, 31337 >> 8, 4242 & 0xff, 4242 >> 8]);
  const realNow = Date.now;
  try {
    const t0 = realNow();
    Date.now = () => t0 + 4000;
    assert.deepEqual(readLiveParty(e, m2.read, T, st).party.map((x) => x.species), [498]);
  } finally {
    Date.now = realNow;
  }
  // the English game is read at its own address, unchanged
  assert.equal(findEntry(TABLE, { platform: 'nds', code: 'IRAO' }).scanOnly, undefined);
});

// ---- the battle in a game whose memory souldew doesn't know (scanOnly): the battle code itself -------------------------
// (the bytes of the battle overlay at the English flag – Black/White overlay 93; checked in the four US/EU ROMs)
const BW_BATTLE = [0x00, 0x21, 0x21, 0x54, 0x92, 0x30, 0x21, 0x54, 0x01, 0x20, 0x28, 0x60, 0x75, 0x4e, 0x70, 0x1e];
const FIELD = [0x41, 0xf8, 0x00, 0x20, 0x68, 0x72, 0x68, 0x68, 0x9c, 0xf7, 0x14, 0xfe, 0x28, 0x72, 0x28, 0x68]; // the field's code there (White)

function germanWhite() {
  const m = memory();
  const SAVE = 0x02234a00 + 0x340; // (another language: the save data elsewhere than the English 0x022349CC)
  const me = pk5({ pid: 0x8efb4911, species: 498, level: 12, hp: 30, maxHp: 30 });
  m.write(SAVE, core([me]));
  m.write(SAVE + 0x600 + 0x14, [31337 & 0xff, 31337 >> 8, 4242 & 0xff, 4242 >> 8]);
  m.write(0x021d07b8, [0x34, 0x12]); // the English flag's address: something else in this language
  return m;
}
const CODE_AT = 0x021d0c40; // where this language's battle overlay puts those bytes
const poll = (e, m, state, n = 1) => {
  let fight;
  for (let i = 0; i < n; i++) fight = readLiveBattle(e, m.read, T, state, readLiveParty(e, m.read, T, state).party);
  return fight;
};

test('German White (scanOnly): a long battle stays a battle – no "not caught" question after 90 s – and ends with it (#87)', () => {
  const e = findEntry(TABLE, { platform: 'nds', code: 'IRAD' });
  assert.equal(e.scanOnly, true);
  assert.equal(battleCode5(e).bytes.length, 16);
  assert.equal(battleCode5(findEntry(TABLE, { platform: 'nds', code: 'IRAO' })), null, 'English White: its own checked flag');
  assert.equal(battleCode5(findEntry(TABLE, { platform: 'nds', code: 'IPKD' })), null, 'not Gen 5');
  assert.equal(battleCode5(findEntry(TABLE, { platform: 'nds', code: 'IRDF' })).bytes.length, 20, 'French White 2: Black 2/White 2\'s');
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    const m = germanWhite();
    m.write(CODE_AT, FIELD);
    const state = {};
    assert.equal(poll(e, m, state, 5), null, 'overworld');
    // a wild battle: the opponent's party and the player's in the heap, the battle overlay loaded
    m.write(0x02280000, core([pk5({ pid: 0x0bad0001, species: 506, level: 4, hp: 15, maxHp: 15 })]));
    m.write(0x02290000, core([pk5({ pid: 0x8efb4911, species: 498, level: 12, hp: 30, maxHp: 30 })]));
    m.write(CODE_AT, BW_BATTLE);
    assert.equal(poll(e, m, state, 5)?.enemy?.species, 506, 'the battle');
    assert.equal(state.g5codeAt, CODE_AT, 'the battle code found once in RAM');
    // the player thinks for two minutes, nothing changes in the heap copies (Gen 5 keeps their HP as the battle began)
    now += 120000;
    assert.equal(poll(e, m, state, 3)?.enemy?.species, 506, 'still the battle after two minutes');
    // the battle ends: the field's code is back (the heap copies stay as the game left them)
    m.write(CODE_AT, FIELD);
    assert.equal(poll(e, m, state, 1)?.enemy?.species, 506, 'one odd read is no end yet');
    assert.equal(poll(e, m, state, 3), null, 'the battle is over');
    now += 5000;
    assert.equal(poll(e, m, state, 5), null, 'and its leftover copies stay off the panel');
    // the next battle (a new opponent): on again at once
    m.write(0x022a0000, core([pk5({ pid: 0x0bad0002, species: 519, level: 3, hp: 13, maxHp: 13 })]));
    m.write(CODE_AT, BW_BATTLE);
    assert.equal(poll(e, m, state, 5)?.enemy?.species, 519);

    // a language whose battle code differs (not found): the heap copies decide, as before
    const m2 = germanWhite();
    const s2 = {};
    m2.write(0x02280000, core([pk5({ pid: 0x0bad0001, species: 506, level: 4, hp: 15, maxHp: 15 })]));
    m2.write(0x02290000, core([pk5({ pid: 0x8efb4911, species: 498, level: 12, hp: 30, maxHp: 30 })]));
    assert.equal(poll(e, m2, s2, 5)?.enemy?.species, 506);
    assert.equal(s2.g5codeAt, undefined);
    // … and the bytes at two places in RAM are no answer either
    const m3 = germanWhite();
    const s3 = {};
    m3.write(0x02280000, core([pk5({ pid: 0x0bad0001, species: 506, level: 4, hp: 15, maxHp: 15 })]));
    m3.write(0x02290000, core([pk5({ pid: 0x8efb4911, species: 498, level: 12, hp: 30, maxHp: 30 })]));
    m3.write(CODE_AT, BW_BATTLE);
    m3.write(0x02370000, BW_BATTLE);
    poll(e, m3, s3, 9);
    assert.equal(s3.g5codeAt, undefined);
  } finally {
    Date.now = realNow;
  }
});

// ---- #21: German Black 2, "not caught – mark the area?" while the player was still throwing balls --------------------
const B2W2_BATTLE = [...BATTLE_CODE5.b2w2.bytes];
const B2_FIELD = [0x08, 0x48, 0x10, 0xb5, 0x00, 0x28, 0x02, 0xd0, 0x41, 0x68, 0x00, 0x29, 0x0c, 0xd0, 0x10, 0xbd, 0x00, 0x20, 0x10, 0xbd];
const R19 = { gen: 5, id: 393, name: 'Route 19' };
function germanBlack2() {
  const m = memory();
  const SAVE = 0x0221e500; // (another build: the save data elsewhere than the English 0x0221E42C)
  m.write(SAVE, core([pk5({ pid: 0x8efb4911, species: 498, level: 8, hp: 26, maxHp: 26 })]));
  m.write(SAVE + 0x600 + 0x14, [31337 & 0xff, 31337 >> 8, 4242 & 0xff, 4242 >> 8]);
  return { m, SAVE };
}
const ENG_FLAG = 0x021b5138; // the English Black 2's flag – in this build any code or data
const fight5 = (e, m, T5, state, n = 1) => {
  let f;
  for (let i = 0; i < n; i++) f = readLiveBattle(e, m.read, T5, state, readLiveParty(e, m.read, T5, state).party);
  return playerBattle(f);
};

test('German Black 2 (#21): the English flag address passing through 0x2100 and 0x2800 never ends a battle – a ball that fails keeps it, no "not caught" question', () => {
  const e = findEntry(TABLE, { platform: 'nds', code: 'IRED' });
  assert.equal(e.scanOnly, true);
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    const { m } = germanBlack2();
    const state = {};
    const tr = new MissedTracker();
    const see = (f) => tr.see(f, now, R19, { unsure: battleEndUnsure(state) });
    m.write(ENG_FLAG, [0x00, 0x28]); // the overworld: 0x2800 there by chance
    see(fight5(e, m, T, state, 5));
    // Hoppspross (Hoppip) Lv 4 – the copies of a wild battle in the heap; the English address reads 0x2100 by chance
    m.write(0x02280000, core([pk5({ pid: 0x0bad0001, species: 187, level: 4, hp: 15, maxHp: 15 })]));
    m.write(0x02290000, core([pk5({ pid: 0x8efb4911, species: 498, level: 8, hp: 26, maxHp: 26 })]));
    m.write(ENG_FLAG, [0x00, 0x21]);
    for (let i = 0; i < 6; i++) {
      now += 700;
      assert.equal(see(fight5(e, m, T, state))?.foe?.species ?? null, null);
    }
    assert.equal(fight5(e, m, T, state)?.enemy?.species, 187, 'the battle');
    // a Poké Ball – it breaks out; whatever the game loads meanwhile puts another word at the English address
    m.write(ENG_FLAG, [0x4b, 0x1c]);
    for (let i = 0; i < 20; i++) {
      now += 700;
      assert.equal(fight5(e, m, T, state)?.enemy?.species, 187, 'still the battle');
      assert.equal(see(fight5(e, m, T, state)), null);
    }
    assert.deepEqual(tr.due(now + 60000), [], 'nothing to ask');
    // two minutes in the bag without a change in the heap copies: off the panel – but nobody knows it is over
    now += 120000;
    assert.equal(fight5(e, m, T, state), null);
    assert.equal(battleEndUnsure(state), true);
    assert.equal(see(null), null, 'no "not caught" record for a battle that may still run');
    now += 30000;
    assert.deepEqual(tr.due(now), [], 'no question');
  } finally {
    Date.now = realNow;
  }
});

test('German Black 2 (#21): the battle flag from its own ROM (overlay table – battle5) – on from the first read, a failed ball keeps it, the end at once', () => {
  const e = findEntry(TABLE, { platform: 'nds', code: 'IRED' });
  const AT = 0x021b5a2c; // where this build's battle overlay puts the bytes (the English 0x021B512C)
  const T5 = T.withRom({ battle5: { at: AT, addr: AT + 12, bytes: B2W2_BATTLE, overlay: 167, family: 'b2w2' } });
  assert.notEqual(T5, T);
  assert.equal(T.withRom({ battle5: { at: 5, bytes: [1] } }), T, 'nothing usable: the tables as they were');
  const realNow = Date.now;
  let now = realNow();
  Date.now = () => now;
  try {
    const { m, SAVE } = germanBlack2();
    const state = {};
    const tr = new MissedTracker();
    const see = (f) => tr.see(f, now, R19, { unsure: battleEndUnsure(state) });
    m.write(AT, B2_FIELD);
    m.write(ENG_FLAG, [0x00, 0x21]); // (the English address: nothing to go by)
    assert.equal(see(fight5(e, m, T5, state, 6)), null);
    assert.equal(fight5(e, m, T5, state), null, 'the overworld – the English 0x2100 says nothing');
    m.write(0x02280000, core([pk5({ pid: 0x0bad0001, species: 187, level: 4, hp: 15, maxHp: 15 })]));
    m.write(0x02290000, core([pk5({ pid: 0x8efb4911, species: 498, level: 8, hp: 26, maxHp: 26 })]));
    m.write(AT, B2W2_BATTLE);
    now += 700;
    assert.equal(fight5(e, m, T5, state, 5)?.enemy?.species, 187, 'the battle at once');
    see(fight5(e, m, T5, state));
    assert.equal(state.g5codeAt, undefined, 'no search for the code in RAM: the ROM said where it is');
    // balls that fail, minutes of thinking: the code stays – the battle stays
    m.write(ENG_FLAG, [0x00, 0x28]);
    now += 300000;
    assert.equal(see(fight5(e, m, T5, state, 3)), null);
    assert.equal(fight5(e, m, T5, state)?.enemy?.species, 187, 'still the battle after five minutes');
    // a screen of the battle that loads something else over the code (the bag, a summary): a few odd reads are no end
    m.write(AT, B2_FIELD.map((x) => x ^ 0x5a));
    assert.equal(fight5(e, m, T5, state)?.enemy?.species, 187, 'one odd read is no end yet');
    now += 700;
    assert.equal(fight5(e, m, T5, state)?.enemy?.species, 187, 'nor two');
    m.write(AT, B2W2_BATTLE);
    assert.equal(fight5(e, m, T5, state)?.enemy?.species, 187, 'back');
    // it gets away: the field's code is back – the overworld's bytes, read there before: over at once, and asked about
    m.write(AT, B2_FIELD);
    m.write(SAVE, core([pk5({ pid: 0x8efb4911, species: 498, level: 8, hp: 26, maxHp: 26 })]));
    now += 700;
    const ended = see(fight5(e, m, T5, state));
    assert.equal(ended?.foe?.species, 187, 'the battle is over');
    assert.equal(battleEndUnsure(state), false);
    assert.equal(tr.due(now + 10000).length, 1, 'and asked about');
  } finally {
    Date.now = realNow;
  }
});

// a ROM with an ARM9 overlay table: [{ id, ram, bytes }] (uncompressed) – the header fields gen5BattleCode reads
function overlayRom(code, overlays) {
  const OVT = 0x200;
  const FAT = OVT + overlays.length * 32;
  let at = (FAT + overlays.length * 8 + 0x1ff) & ~0x1ff;
  const pos = overlays.map((o) => {
    const p = at;
    at = (at + o.bytes.length + 3) & ~3;
    return p;
  });
  const rom = new Uint8Array(at);
  const dv = new DataView(rom.buffer);
  rom.set([...code].map((c) => c.charCodeAt(0)), 0x0c);
  dv.setUint32(0x48, FAT, true);
  dv.setUint32(0x4c, overlays.length * 8, true);
  dv.setUint32(0x50, OVT, true);
  dv.setUint32(0x54, overlays.length * 32, true);
  overlays.forEach((o, i) => {
    dv.setUint32(OVT + i * 32, o.id, true);
    dv.setUint32(OVT + i * 32 + 4, o.ram, true);
    dv.setUint32(OVT + i * 32 + 8, o.bytes.length, true);
    dv.setUint32(OVT + i * 32 + 0x18, i, true);
    dv.setUint32(FAT + i * 8, pos[i], true);
    dv.setUint32(FAT + i * 8 + 4, pos[i] + o.bytes.length, true);
    rom.set(o.bytes, pos[i]);
  });
  return rom;
}
const ovl = (len, sigAt = -1, sig = B2W2_BATTLE, fill = 0x5a) => {
  const b = new Uint8Array(len).fill(fill);
  if (sigAt >= 0) b.set(sig, sigAt);
  return b;
};

test('the battle flag from the ROM: the battle code in exactly one overlay → its RAM address there (any language, a hack on the base game)', () => {
  assert.equal(gen5CodeFamily('IRED'), 'b2w2');
  assert.equal(gen5CodeFamily('IMWE'), 'b2w2', 'Boundless Black 2: Black 2\'s');
  assert.equal(gen5CodeFamily('IRBF'), 'bw');
  assert.equal(gen5CodeFamily('IPKD'), null);
  // German Black 2: the battle overlay (167) loads at 0x02199A40, the field's overlay over the same place
  const de = overlayRom('IRED', [{ id: 12, ram: 0x02199a40, bytes: ovl(0x800, -1, B2W2_BATTLE, 0x11) }, { id: 167, ram: 0x02199a40, bytes: ovl(0x800, 0x40c) }]);
  assert.deepEqual(gen5BattleCode(de), { addr: 0x02199a40 + 0x40c + 12, at: 0x02199a40 + 0x40c, bytes: B2W2_BATTLE, overlay: 167, family: 'b2w2' });
  // French Black: Black/White's bytes, the flag word at their start
  const fr = overlayRom('IRBF', [{ id: 93, ram: 0x021b6200, bytes: ovl(0x400, 0x98, [...BATTLE_CODE5.bw.bytes]) }]);
  assert.equal(gen5BattleCode(fr).addr, 0x021b6200 + 0x98);
  // no answer: the bytes in two overlays, in none, another overlay with the same bytes at that very place, not Gen 5
  assert.equal(gen5BattleCode(overlayRom('IRED', [{ id: 167, ram: 0x02199a40, bytes: ovl(0x800, 0x40c) }, { id: 168, ram: 0x02240000, bytes: ovl(0x400, 0x10) }])), null);
  assert.equal(gen5BattleCode(overlayRom('IRED', [{ id: 167, ram: 0x02199a40, bytes: ovl(0x800) }])), null);
  assert.equal(gen5BattleCode(overlayRom('IRED', [{ id: 167, ram: 0x02199a40, bytes: ovl(0x800, 0x40c) }, { id: 12, ram: 0x02199a00, bytes: ovl(0x800, 0x44c, B2W2_BATTLE.map((x) => x ^ 0xff)) }])).overlay, 167);
  const twin = ovl(0x800, -1);
  twin.set(B2W2_BATTLE, 0x44c); // (+0x40 from 0x02199A00: the same RAM address as overlay 167's bytes, but in a search of its own it's a second hit)
  assert.equal(gen5BattleCode(overlayRom('IRED', [{ id: 167, ram: 0x02199a40, bytes: ovl(0x800, 0x40c) }, { id: 12, ram: 0x02199a00, bytes: twin }])), null);
  assert.equal(gen5BattleCode(overlayRom('IPKD', [{ id: 12, ram: 0x02199a40, bytes: ovl(0x800, 0x40c) }])), null, 'HeartGold: no Gen 5 battle code');
  assert.equal(gen5BattleCode(new Uint8Array(0x100)), null);
});

// Real ROMs (SOULDEW_TEST_ROMS=/folder/with/roms): every Black/White, Black 2/White 2 (any language) and Boundless Black 2
// there – the battle code from the ROM is where the English games' checked flag is (the US/EU ROMs), Black 2's in
// Boundless Black 2, and found for every other language (an address of its own: derived, not checked in a running game)
const ROMS = process.env.SOULDEW_TEST_ROMS;
const head = (f) => {
  const fd = openSync(f, 'r');
  try {
    const b = Buffer.alloc(16);
    readSync(fd, b, 0, 16, 0);
    return b.toString('latin1', 12, 16);
  } finally {
    closeSync(fd);
  }
};
const gen5Roms = ROMS && existsSync(ROMS) ? readdirSync(ROMS).filter((f) => /\.nds$/i.test(f)).map((f) => join(ROMS, f)).filter((f) => gen5CodeFamily(head(f))) : [];
test('real ROMs: the battle flag each Black/White, Black 2/White 2 ROM puts its battle code at – the English games\' checked flags', { skip: gen5Roms.length ? false : 'needs Black/White, Black 2/White 2 ROMs in SOULDEW_TEST_ROMS' }, () => {
  const english = { IRBO: 'black_us', IRAO: 'white_us', IREO: 'black2_us', IRDO: 'white2_us' };
  for (const f of gen5Roms) {
    const code = head(f);
    const c = gen5BattleCode(new Uint8Array(readFileSync(f)));
    assert.ok(c, `${code}: the battle code in one overlay`);
    assert.equal(c.overlay, gen5CodeFamily(code) === 'bw' ? 93 : 167, `${code}: in the battle overlay`);
    const g = english[code] ? TABLE.games.find((x) => x.id === english[code]) : null;
    if (g) assert.equal(c.addr, parseInt(g.inBattle.addr, 16), `${code}: the English flag`);
    if (code === 'IMWE') assert.equal(c.addr, 0x021b5138, 'Boundless Black 2: Black 2\'s');
    console.log(`  ${code} ${f.split('/').pop()}: battle flag 0x${c.addr.toString(16).toUpperCase()} (overlay ${c.overlay})${g || code === 'IMWE' ? ' – checked' : ' – derived'}`);
  }
});
