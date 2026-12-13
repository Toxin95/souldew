// Ticket #97 (Emerald Seaglass, a pokeemerald-expansion build, 3.2.0–3.3.1): the team of an expanded GBA engine is
// searched for in EWRAM (shared/live/parse.mjs findGen3Party). The PC boxes sit in front of gPlayerParty there and keep
// 80-byte Pokémon; a box Pokémon read as a 100-byte party struct passed every check of the search (its checksum is its
// own, "level" and "HP" are the next Pokémon's OT id, "max HP" its nickname) and, with a byte from 1 to 6 three bytes
// in front of it, was taken for a team of one. The live reader turned it down as torn (stats over 999) on every poll,
// the search kept it, and the player's real team was never read: "Looking for your team …" for good, the run never
// updated – while the session's self-check said "party: ok". Synthetic RAM shaped like the player's (measured with
// their save in mGBA: a Beedrill from the PC at 0x02010168 with a 1 at 0x02010165, the team at 0x02019C20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DATA = mkdtempSync(join(tmpdir(), 'sls-g3scan-'));
process.env.SLS_DATA_DIR = DATA;
test.after(() => rmSync(DATA, { recursive: true, force: true }));

const { readLiveParty, findEntry, LiveTables, expandedEntry } = await import('../shared/live/parse.mjs');
const { partyVerdict, SelfCheck } = await import('../shared/live/selfcheck.mjs');

const json = (f) => JSON.parse(readFileSync(new URL(`../shared/data/${f}`, import.meta.url), 'utf8'));
const cs3 = json('charset_gen3.json');
const code3 = Object.fromEntries(Object.entries(cs3.table).filter(([, v]) => v.length === 1).map(([k, v]) => [v, parseInt(k, 16)]));
const enc3 = (s) => [...s].map((c) => code3[c]);
const ORDERS = ['GAEM', 'GAME', 'GEAM', 'GEMA', 'GMAE', 'GMEA', 'AGEM', 'AGME', 'AEGM', 'AEMG', 'AMGE', 'AMEG', 'EGAM', 'EGMA', 'EAGM', 'EAMG', 'EMGA', 'EMAG', 'MGAE', 'MGEA', 'MAGE', 'MAEG', 'MEGA', 'MEAG'];

/** A Gen 3 Pokémon: the 80-byte box part (checksum and encryption as the game writes them) and the party part. */
function pk3({ pid, otId, species, nick, level = 5, hp = 20, maxHp = 20, stats = [10, 10, 10, 10, 10] }) {
  const d = new Uint8Array(100);
  const dv = new DataView(d.buffer);
  dv.setUint32(0, pid, true);
  dv.setUint32(4, otId, true);
  d.fill(0xff, 8, 18);
  d.set(enc3(nick).slice(0, 10), 8);
  d[18] = 0x02; // language
  d[0x13] = 0x02; // hasSpecies
  const order = ORDERS[pid % 24];
  const plain = new Uint8Array(48);
  const pv = new DataView(plain.buffer);
  pv.setUint16(order.indexOf('G') * 12, species, true);
  let sum = 0;
  for (let i = 0; i < 48; i += 2) sum = (sum + pv.getUint16(i, true)) & 0xffff;
  dv.setUint16(28, sum, true);
  const key = (pid ^ otId) >>> 0;
  for (let i = 0; i < 48; i += 4) dv.setUint32(32 + i, (pv.getUint32(i, true) ^ key) >>> 0, true);
  d[84] = level;
  d[85] = 0xff; // no mail
  dv.setUint16(86, hp, true);
  dv.setUint16(88, maxHp, true);
  stats.forEach((v, i) => dv.setUint16(90 + 2 * i, v, true));
  return d;
}

const emerald = findEntry(json('addresses.json'), { platform: 'gba', code: 'BPEE' });
// Seaglass: the pair its code names (romloc.mjs gen3MapTable party3) – the team is found there by its count byte
const maps3 = { party3: { player: 0x02019c20, enemy: 0x02019e78 }, gMain: 0x030014b4 };
const ids = Object.assign([], { 15: 15, 17: 17, 199: 199, 216: 216, 239: 239, 262: 262, 297: 297 });
const T = new LiveTables({ charsetGen3: cs3 }).withSpecies({ engine: 'expanded', map: ids });
const ME = 0x38bb7632; // (its low byte 0x32 = 50: the "level" of a box Pokémon read as a party struct)

/** EWRAM with a PC box in front of the team: box Pokémon 80 bytes apart from `box`, a 1 three bytes before the first. */
function ewram({ box = 0x02010168, team = 0x02019c20, count = 5 } = {}) {
  const ram = new Uint8Array(0x40000);
  const at = (a) => a - 0x02000000;
  // the PC: Beedrill "Fireball", Elekid, then another of the player's – each the box part only (80 bytes)
  const pc = [
    pk3({ pid: 0xc49d03ca, otId: ME, species: 15, nick: 'Fireball' }),
    pk3({ pid: 0x19a5dde6, otId: ME, species: 239, nick: 'Elekid' }),
    pk3({ pid: 0x2a3b4c5d, otId: ME, species: 17, nick: 'Beaky' }),
  ];
  pc.forEach((m, i) => ram.set(m.subarray(0, 80), at(box) + i * 80));
  ram[at(box) - 3] = 1; // (any byte of what lies in front of it – 0x01 in the player's RAM)
  // the team: the count byte three bytes in front of gPlayerParty
  const mons = [
    pk3({ pid: 0x11111111, otId: ME, species: 297, nick: 'Soda', level: 25, hp: 109, maxHp: 109, stats: [80, 40, 34, 29, 39] }),
    pk3({ pid: 0x22222222, otId: ME, species: 216, nick: 'Margarita', level: 24, hp: 68, maxHp: 68 }),
    pk3({ pid: 0x33333333, otId: ME, species: 199, nick: 'Shine', level: 24, hp: 92, maxHp: 92 }),
    pk3({ pid: 0x44444444, otId: ME, species: 17, nick: 'Redbull', level: 24, hp: 71, maxHp: 71 }),
    pk3({ pid: 0x61e27b31, otId: ME, species: 262, nick: 'Whiskey', level: 18, hp: 58, maxHp: 58 }),
  ].slice(0, count);
  ram[at(team) - 3] = mons.length;
  mons.forEach((m, i) => ram.set(m, at(team) + i * 100));
  const read = (a, n) => (typeof a === 'string' ? (a = parseInt(a, 16)) : a, a >= 0x02000000 && a + n <= 0x02040000 ? ram.subarray(at(a), at(a) + n) : new Uint8Array(n));
  return { ram, read };
}

test('#97: a box Pokémon read as a party struct (stats over 999 – the next one\'s nickname) is no team: the real team behind it is found', () => {
  const entry = expandedEntry(emerald, maps3);
  const { read } = ewram();
  const state = {};
  const r = readLiveParty(entry, read, T, state);
  assert.ok(r?.party, `a team, not ${JSON.stringify(r)}`);
  assert.deepEqual(r.party.map((m) => [m.species, m.nickname, m.level]), [[297, 'Soda', 25], [216, 'Margarita', 24], [199, 'Shine', 24], [17, 'Redbull', 24], [262, 'Whiskey', 18]]);
  assert.equal(state.party3, 0x02019c20);
  // poll after poll it stays the team (3.3.1: { torn: true } on every poll, the PC's Beedrill kept as "the team")
  for (let i = 0; i < 5; i++) assert.equal(readLiveParty(entry, read, T, state).party.length, 5);
});

test('#97: with no team in memory yet, a box Pokémon with a 1 in front of it is still none – nothing is read, nothing kept', () => {
  const entry = expandedEntry(emerald, null);
  const { read } = ewram({ count: 0 });
  const state = {};
  assert.equal(readLiveParty(entry, read, T, state), null);
  assert.equal(state.party3 ?? null, null, 'no place remembered');
});

test('#97: a team found where the search put it once, which then stops being one, is searched for again', () => {
  const entry = expandedEntry(emerald, maps3);
  const { read } = ewram();
  // a state from before the fix: the search had settled on the PC's Beedrill
  const state = { party3: 0x02010168, count3: 0x02010165, enemy3: 0x02010168 + 600 };
  let r = readLiveParty(entry, read, T, state);
  for (let i = 0; i < 3 && !r?.party; i++) {
    state.lastScan3 = 0; // (the app searches again every 3 s)
    r = readLiveParty(entry, read, T, state);
  }
  assert.equal(state.party3, 0x02019c20);
  assert.equal(r.party.length, 5);
});

test('#97: the self-check says "wait", not "ok", while every read of the team failed – with why', () => {
  const s = new SelfCheck();
  for (let i = 0; i < 10; i++) s.see('party', partyVerdict({ torn: true }));
  assert.deepEqual(s.status(), { status: { party: 'wait' }, why: { party: 'checksum' } });
  assert.equal(s.usable('party'), true, 'not "unsure": the game may have no team yet');
  s.see('party', partyVerdict({ party: [{ species: 1 }] }));
  assert.deepEqual(s.status(), { status: { party: 'ok' }, why: {} });
});
