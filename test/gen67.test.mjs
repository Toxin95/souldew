// Gen 6/7 (3DS) live party: PK6/PK7 crypto checked against real Pokémon files (PKHeX test data), the RAM slot layout,
// update versions, empty and stale slots, and the whole path the page takes (findEntry → regionsFor → readLiveParty).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { decryptPK6, encryptPK6, pk6Mon, pk6Why, slotBytes, partyFromRegion, readGen67, readGen67Battle, runningVersion, SLOT_STRIDE, STATS_OFFSET, BOX_SIZE, PARTY_BYTES, partyObjectAt, scanPartyObjects, ctrPartyPlan, locateCtrParty, PARTY_LEAD, orderedSlots, regions67, probeGen67, scanHeadedParties, headedPartyAt } from '../shared/live/gen67.mjs';
import { findEntry, regionsFor, readLiveParty, regionReader, readLiveBattle } from '../shared/live/parse.mjs';
import { areaLabel } from '../shared/overlay.mjs';

const fixture = (f) => new Uint8Array(readFileSync(new URL(`./fixtures/pk67/${f}`, import.meta.url)));
const addresses = JSON.parse(readFileSync(new URL('../shared/data/addresses.json', import.meta.url), 'utf8'));
const loc6 = JSON.parse(readFileSync(new URL('../shared/data/locations_gen6.json', import.meta.url), 'utf8'));
const loc7 = JSON.parse(readFileSync(new URL('../shared/data/locations_gen7.json', import.meta.url), 'utf8'));

const w16 = (b, o, v) => {
  b[o] = v & 0xff;
  b[o + 1] = (v >> 8) & 0xff;
};
const w32 = (b, o, v) => {
  b[o] = v & 0xff;
  b[o + 1] = (v >>> 8) & 0xff;
  b[o + 2] = (v >>> 16) & 0xff;
  b[o + 3] = (v >>> 24) & 0xff;
};

/** A decrypted 260-byte party PK6/PK7 (checksum written by encryptPK6). */
function mon({ ec = 0x12345678, pid = 0xa1b2c3d4, species = 25, nick = 'Pika', level = 12, hp = 30, maxHp = 35, status = 0, tid = 12345, sid = 54321, met = 8, egg = false, form = 0, gender = 1 } = {}) {
  const d = new Uint8Array(BOX_SIZE + 0x1c);
  w32(d, 0, ec);
  w16(d, 0x08, species);
  w16(d, 0x0c, tid);
  w16(d, 0x0e, sid);
  w32(d, 0x18, pid);
  d[0x1d] = (form << 3) | (gender << 1);
  for (let i = 0; i < nick.length; i++) w16(d, 0x40 + i * 2, nick.charCodeAt(i));
  w16(d, 0x5a, 84);
  w16(d, 0x5c, 45);
  w32(d, 0x74, egg ? 0x40000000 : 0);
  w16(d, 0xda, met);
  d[0xdd] = 5;
  w32(d, 0xe8, status);
  d[0xec] = level;
  w16(d, 0xf0, hp);
  w16(d, 0xf2, maxHp);
  for (let o = 0xf4; o < 0xfe; o += 2) w16(d, o, 20);
  return d;
}

/** Six RAM slots (0x1E4 apart): encrypted box data at +0, encrypted party stats at +0x158. */
function ramParty(mons) {
  const r = new Uint8Array(PARTY_BYTES);
  mons.forEach((m, i) => {
    const e = encryptPK6(m);
    r.set(e.subarray(0, BOX_SIZE), i * SLOT_STRIDE);
    r.set(e.subarray(BOX_SIZE), i * SLOT_STRIDE + STATS_OFFSET);
  });
  return r;
}

test('real PK6/PK7 files (PKHeX test data): checksum, species, nickname, met location and level, form', () => {
  const expect = {
    'spewpa-route7.pk6': { species: 665, nick: 'Spewpa', met: 38, metLevel: 14, form: 17, place: loc6.map['38'].en },
    'zigzagoon.pk6': { species: 263, nick: 'Zigzagoon', met: 206, metLevel: 3, form: 0, place: loc6.map['206'].en },
    'scatterbug.pk7': { species: 664, nick: 'Scatterbug', met: 20, metLevel: 9, form: 7, place: loc7.map['20'].en },
    'jynx-lola.pk7': { species: 124, nick: 'LOLA', met: 30013, metLevel: 29, form: 0, place: loc7.map['30013'].en },
  };
  assert.deepEqual(readdirSync(new URL('./fixtures/pk67/', import.meta.url)).filter((f) => /\.pk[67]$/.test(f)).sort(), Object.keys(expect).sort());
  for (const [file, e] of Object.entries(expect)) {
    const plain = fixture(file);
    // the game's own checksum matches ours on the decrypted data: encrypt → decrypt is the identity
    const enc = encryptPK6(plain);
    assert.notDeepEqual(enc.subarray(8, 64), plain.subarray(8, 64), `${file} is really encrypted`);
    const { data, checksumOk } = decryptPK6(enc);
    assert.ok(checksumOk, file);
    assert.deepEqual(data, plain, file);
    // a party mon: give it party stats and read it like the live reader does
    const party = new Uint8Array(BOX_SIZE + 0x1c);
    party.set(plain.subarray(0, BOX_SIZE));
    party[0xec] = 30;
    w16(party, 0xf0, 40);
    w16(party, 0xf2, 50);
    const m = pk6Mon(encryptPK6(party), file.endsWith('7') ? 7 : 6);
    assert.equal(m.species, e.species, file);
    assert.equal(m.nickname, e.nick, file);
    assert.equal(m.metLocation, e.met, file);
    assert.equal(m.metLevel, e.metLevel, file);
    assert.equal(m.form, e.form, file);
    assert.ok(e.place, `${file}: met location ${e.met} has a name`);
  }
  // the file names say where they were caught
  assert.equal(expect['spewpa-route7.pk6'].place, 'Route 7');
  assert.equal(expect['jynx-lola.pk7'].place, 'the Kanto region'); // moved over from the Virtual Console Red/Blue/Yellow
});

test('pk6Mon: the 3DS games\' status numbers become the app\'s status codes (a paralysed mon read 1 in Ultra Sun)', () => {
  const st = (status) => pk6Mon(encryptPK6(mon({ status })), 7).status;
  assert.equal(st(0), 0);
  assert.equal(st(1), 0x40); // paralysis – read as "asleep" before
  assert.equal(st(2), 1); // sleep
  assert.equal(st(3), 0x20); // freeze
  assert.equal(st(4), 0x10); // burn
  assert.equal(st(5), 0x08); // poison
  assert.equal(st(0x40), 0x40); // a Gen 3–5 flag value is still read as such
});

test('pk6Mon: fields, shiny, gender signs, and what it rejects', () => {
  const m = pk6Mon(encryptPK6(mon({ nick: 'Nidoran', level: 7, hp: 0, maxHp: 22, status: 0x08, met: 8 })), 6);
  assert.equal(m.nickname, 'Nidoran♀');
  assert.equal(m.species, 25);
  assert.equal(m.level, 7);
  assert.equal(m.hp, 0);
  assert.equal(m.status, 0x08);
  assert.equal(m.gender, 'F');
  assert.equal(m.metLocation, 8);
  assert.deepEqual(m.moves, [84, 45]);
  assert.equal(m.key, `a1b2c3d4-12345-54321`);
  assert.equal(m.shiny, false);
  // Gen 6+: shiny below 16 (Gen 3–5: below 8)
  const pid = ((12345 ^ 54321 ^ 0xc3d4 ^ 12) << 16 | 0xc3d4) >>> 0;
  assert.equal(pk6Mon(encryptPK6(mon({ pid })), 6).shiny, true);
  const bad = encryptPK6(mon());
  bad[0x20] ^= 1; // one flipped bit in the box data
  assert.equal(pk6Mon(bad, 6), null);
  assert.equal(pk6Mon(encryptPK6(mon({ species: 800 })), 6), null, 'Gen 7 species in a Gen 6 game');
  assert.equal(pk6Mon(encryptPK6(mon({ species: 800 })), 7).species, 800);
  assert.equal(pk6Mon(encryptPK6(mon({ level: 0 })), 6), null);
  assert.equal(pk6Mon(encryptPK6(mon({ hp: 40, maxHp: 35 })), 6), null);
  assert.equal(pk6Mon(encryptPK6(mon({ status: 0x1234 })), 6), null);
  assert.equal(pk6Mon(encryptPK6(mon({ egg: true, level: 1, hp: 0, maxHp: 0 })), 6).isEgg, true);
});

test('the RAM party: slots in order, empty and stale slots end it, a swap in progress is no party', () => {
  const a = mon({ ec: 1, pid: 11, species: 650, nick: 'Chespin' });
  const b = mon({ ec: 2, pid: 22, species: 661, nick: 'Fletchling' });
  const c = mon({ ec: 3, pid: 33, species: 659, nick: 'Bunnelby' });
  const ram = ramParty([a, b, c]);
  assert.deepEqual(partyFromRegion(ram, 6).map((m) => m.nickname), ['Chespin', 'Fletchling', 'Bunnelby']);
  assert.deepEqual(slotBytes(ram, 1).subarray(0, BOX_SIZE), encryptPK6(b).subarray(0, BOX_SIZE));
  // blank slots (the games' "empty" Pokémon: all zero, encrypted) end the party as well
  const blank = ramParty([a, b, new Uint8Array(BOX_SIZE + 0x1c)]);
  assert.equal(partyFromRegion(blank, 6).length, 2);
  // what a deposited Pokémon left behind, half overwritten: the party ends there
  const stale = ramParty([a, b, c]);
  stale.fill(0x77, 2 * SLOT_STRIDE + 40, 2 * SLOT_STRIDE + 80);
  assert.equal(partyFromRegion(stale, 6).length, 2);
  // slot 0 not a Pokémon (title screen, another update's address): no party
  assert.equal(partyFromRegion(new Uint8Array(PARTY_BYTES), 6), null);
  assert.equal(partyFromRegion(ramParty([mon({ status: 0xffff })]), 6), null);
  // the same Pokémon twice: read while the party menu swaps two slots
  assert.equal(partyFromRegion(ramParty([a, a]), 6), null);
  assert.equal(partyFromRegion(ram.subarray(0, 100), 6), null);
});

test('addresses: the four 3DS entries, found by title ID or game code, every update version read', () => {
  const ctr = addresses.games.filter((g) => g.platform === '3ds');
  assert.deepEqual(ctr.map((g) => [g.id, g.gen]), [['xy', 6], ['oras', 6], ['sm', 7], ['usum', 7]]);
  assert.equal(findEntry(addresses, { platform: '3ds', titleId: '0004000000055E00' }).id, 'xy');
  assert.equal(findEntry(addresses, { platform: '3ds', titleId: '000400000011c400' }).id, 'oras');
  assert.equal(findEntry(addresses, { platform: '3ds', code: 'A2BA' }).id, 'usum');
  assert.equal(findEntry(addresses, { platform: '3ds', titleId: '0004000000099999' }), null);
  // XY and ORAS: the 1.0 cartridge and the last update keep the party (and the badges) in different places, moved by
  // the same distance – three trackers agree on these
  const xy = ctr[0].partyAddrs;
  assert.equal(parseInt(xy[0].addr, 16) - parseInt(xy[1].addr, 16), parseInt(xy[0].badges, 16) - parseInt(xy[1].badges, 16));
  const oras = ctr[1].partyAddrs;
  assert.equal(parseInt(oras[0].addr, 16) - parseInt(oras[1].addr, 16), parseInt(oras[0].badges, 16) - parseInt(oras[1].badges, 16));
  const regions = regionsFor(ctr[0]);
  assert.deepEqual(regions.map((r) => [r.name, r.len]), [['party', PARTY_LEAD + PARTY_BYTES], ['party', PARTY_LEAD + PARTY_BYTES], ['badges', 1], ['badges', 1], ['battle', 580 * 24], ['battle', 580 * 24], ['zone', 2]]); // (Gen 6: both copies of the battlers, #90)
  assert.ok(regions.every((r) => r.len <= 32 * 1024), 'each region is one RPC request');
  assert.ok(regions.length <= 16, 'the 3DS host watches at most 16 regions');
  // Gen 7: one battle base, the two flags and the battle's party table (#90)
  for (const g of [ctr[2], ctr[3]]) {
    assert.deepEqual(regionsFor(g).filter((r) => r.name.startsWith('battle')).map((r) => r.len), [816 * 24, 1, 1, 24]);
    assert.ok(regionsFor(g).length <= 16, 'the 3DS host watches at most 16 regions');
  }
});

/** A memory reader over { address: bytes }. */
const memory = (map) => (addr, len) => {
  for (const [a, b] of Object.entries(map)) {
    const at = addr - Number(a);
    if (at >= 0 && at + len <= b.length) return b.subarray(at, at + len);
  }
  return null;
};

test('readGen67: the update the game runs is found and kept; badges; a shrinking party is confirmed first', () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const a = mon({ ec: 1, pid: 11, species: 650, nick: 'Chespin', level: 9 });
  const b = mon({ ec: 2, pid: 22, species: 661, nick: 'Fletchling' });
  // cartridge 1.0: the 1.5 address is only 0x10 further on – it reads this party shifted, which isn't one
  const state = {};
  const ram = new Uint8Array(PARTY_BYTES + 0x100);
  ram.set(ramParty([a, b]));
  const mem = { 0x08ce1ce8: ram, 0x08c6a6a0: Uint8Array.of(0b111) };
  const r = readGen67(xy, memory(mem), state);
  assert.equal(r.version, '1.0');
  assert.equal(r.badges, 3);
  assert.equal(r.party.length, 2);
  assert.equal(state.g67, 1);
  // one Pokémon deposited: the first read with fewer is held back, the second one counts
  ram.set(ramParty([a]));
  assert.equal(readGen67(xy, memory(mem), state), null);
  assert.equal(readGen67(xy, memory(mem), state).party.length, 1);
  // updated to 1.5
  const s2 = {};
  const r2 = readGen67(xy, memory({ 0x08ce1cf8: ramParty([b]), 0x08c6a6b0: Uint8Array.of(0xff) }), s2);
  assert.equal(r2.version, '1.5');
  assert.equal(r2.badges, 8);
  // nothing there (title screen): null
  assert.equal(readGen67(xy, memory({}), {}), null);
});

test('Bad Eggs: a slot failing its checksum with the very same bytes is skipped after a few reads – the team behind it stays', () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const a = mon({ ec: 1, pid: 11, species: 650, nick: 'Chespin' });
  const b = mon({ ec: 2, pid: 22, species: 661, nick: 'Fletchling' });
  const c = mon({ ec: 3, pid: 33, species: 659, nick: 'Bunnelby' });
  const egg = (r, slot) => {
    r[slot * SLOT_STRIDE + 0x30] ^= 0x5a; // a damaged byte in the box data: the checksum fails
    return r;
  };
  // in the middle: first read as the party's end (a write in progress), then skipped
  const mid = egg(ramParty([a, b, c]), 1);
  const s1 = {};
  const reads = [];
  for (let i = 0; i < 4; i++) reads.push(readGen67(xy, memory({ 0x08ce1ce8: mid }), s1)?.party.map((m) => m.nickname) || null);
  assert.deepEqual(reads.at(-1), ['Chespin', 'Bunnelby']);
  // in slot 0: no team at first, then the team without it
  const first = egg(ramParty([a, b, c]), 0);
  const s2 = {};
  for (let i = 0; i < 2; i++) assert.equal(readGen67(xy, memory({ 0x08ce1ce8: first }), s2), null);
  assert.deepEqual(readGen67(xy, memory({ 0x08ce1ce8: first }), s2).party.map((m) => m.nickname), ['Fletchling', 'Bunnelby']);
  // bytes that change between reads are a write in progress, never a Bad Egg
  const s3 = {};
  for (let i = 0; i < 5; i++) {
    const r = ramParty([a, b, c]);
    r[1 * SLOT_STRIDE + 0x30] ^= i + 1;
    assert.equal(partyFromRegion(r, 6, (s3.bad ||= {})).length, 1);
  }
  // only garbage that never changes (another update's address): no party, however often it is read
  const junk = new Uint8Array(PARTY_BYTES).fill(0x3c);
  const s4 = {};
  for (let i = 0; i < 5; i++) assert.equal(readGen67(xy, memory({ 0x08ce1ce8: junk }), s4), null);
});

test('the page\'s path: Azahar regions → regionReader → readLiveParty; outside battle no battle panel', () => {
  const sm = findEntry(addresses, { platform: '3ds', titleId: '0004000000164800' });
  const party = ramParty([mon({ species: 722, nick: 'Rowlet', level: 5, hp: 20, maxHp: 20, met: 6 })]);
  const withLead = new Uint8Array(PARTY_LEAD + PARTY_BYTES);
  withLead.set(party, PARTY_LEAD); // (nothing where the party object is: the slots in memory order)
  const regions = regionsFor(sm).map((rg) => ({ ...rg, hex: Buffer.from(rg.addr === 0x34195e10 - PARTY_LEAD ? withLead : new Uint8Array(rg.len)).toString('hex') }));
  const res = readLiveParty(sm, regionReader(regions), null, {});
  assert.equal(res.party[0].nickname, 'Rowlet');
  assert.equal(res.party[0].species, 722);
  assert.equal(res.party[0].metLocation, 6);
  assert.equal(loc7.map['6'].en, 'Route 1');
  assert.equal(readLiveBattle(sm, regionReader(regions), null, {}, res.party), null);
});

test('location tables: places only on even ids, link trades / events / eggs in their banks, German names', () => {
  for (const L of [loc6, loc7]) {
    const ids = Object.keys(L.map).map(Number);
    assert.ok(ids.filter((i) => i < 30000).every((i) => i % 2 === 0), 'odd lines are the subtitle of the place before');
    assert.equal(L.map['30002'].en, 'a Link Trade');
    assert.ok(L.map['60002'], 'eggs from the Day Care / Nursery');
  }
  assert.equal(loc6.map['6'].en, 'Vaniville Town');
  assert.equal(loc6.map['6'].de, 'Escissia');
  assert.equal(loc6.map['170'].en, 'Littleroot Town'); // ORAS's Hoenn starts at 170
  assert.equal(loc6.map['170'].de, 'Wurzelheim');
});

test('stream overlay: Gen 6/7 catch areas by their met location, in the overlay\'s language', () => {
  const tables = { loc6, loc7 };
  assert.equal(areaLabel('m6-10', { tables, lang: 'de' }), 'Aquarellia');
  assert.equal(areaLabel('m6-12', { tables, lang: 'de' }), 'Route 2');
  assert.equal(areaLabel('m7-6', { tables, lang: 'en' }), 'Route 1');
  assert.equal(areaLabel('m6-99999', { tables }), 'm6-99999');
});

/** A battle block as Omega Ruby keeps it (unencrypted): species, max HP, HP, level, battle slot. */
function battleBlock(b, at, { species, maxHp, hp, level, slot }) {
  w16(b, at + 4, species);
  w16(b, at + 6, maxHp);
  w16(b, at + 8, hp);
  b[at + 0x10] = level;
  b[at + 0x11] = slot;
}

test('battles (Gen 6): the wild or trainer base with both sides – what Omega Ruby showed live (Torchic 17/20 vs Poochyena 10/15)', () => {
  const oras = addresses.games.find((g) => g.id === 'oras');
  const party = [{ species: 255, level: 5, maxHp: 20, hp: 20 }];
  const wild = new Uint8Array(580 * 12);
  battleBlock(wild, 0, { species: 255, maxHp: 20, hp: 17, level: 5, slot: 0 });
  battleBlock(wild, 580, { species: 261, maxHp: 15, hp: 10, level: 3, slot: 12 });
  const b = readGen67Battle(oras, memory({ 0x082041fc: wild }), party);
  assert.deepEqual(b, { kind: 'wild', enemy: { species: 261, level: 3, hp: 10, maxHp: 15 }, active: { index: 0, hp: 17, maxHp: 20 } });
  // a trainer battle lives at the other base
  const t = readGen67Battle(oras, memory({ 0x08205d0c: wild }), party);
  assert.equal(t.kind, 'trainer');
  // after the battle the base is cleared: no battle; one side only is no battle either
  assert.equal(readGen67Battle(oras, memory({ 0x082041fc: new Uint8Array(580 * 12) }), party), null);
  const half = new Uint8Array(580 * 12);
  battleBlock(half, 0, { species: 255, maxHp: 20, hp: 17, level: 5, slot: 0 });
  assert.equal(readGen67Battle(oras, memory({ 0x082041fc: half }), party), null);
  // a fainted lead foe: the next one standing is shown
  battleBlock(wild, 1160, { species: 263, maxHp: 12, hp: 12, level: 2, slot: 13 });
  w16(wild, 580 + 8, 0);
  assert.equal(readGen67Battle(oras, memory({ 0x082041fc: wild }), party).enemy.species, 263);
});

test('battles (Gen 7): the opponents after the player\'s 12 battlers, the in-battle and battle-type flags decide – Ultra Sun as seen live', () => {
  const usum = addresses.games.find((g) => g.id === 'usum');
  // Rowlet L5 23/23 at battler 0, the wild Yungoos L3 16/16 at battler 12 (slot 12) – what Ultra Sun 1.0 had in memory
  const blocks = new Uint8Array(816 * 24);
  battleBlock(blocks, 0, { species: 722, maxHp: 23, hp: 23, level: 5, slot: 0 });
  battleBlock(blocks, 816 * 12, { species: 734, maxHp: 16, hp: 16, level: 3, slot: 12 });
  const mem = { 0x30002770: blocks, 0x33fc1f65: Uint8Array.of(1), 0x33fc1f44: Uint8Array.of(0) };
  assert.deepEqual(readGen67Battle(usum, memory(mem), [{ species: 722, level: 5, maxHp: 23 }]),
    { kind: 'wild', enemy: { species: 734, level: 3, hp: 16, maxHp: 16 }, active: { index: 0, hp: 23, maxHp: 23 } });
  // Hau's Popplio: the type byte is 1 from the trainer's cutscene on
  mem[0x33fc1f44] = Uint8Array.of(1);
  assert.equal(readGen67Battle(usum, memory(mem), null).kind, 'trainer');
  mem[0x33fc1f65] = Uint8Array.of(0); // over – the battle memory may still be there
  assert.equal(readGen67Battle(usum, memory(mem), null), null);
  // Sun/Moon: the same layout at their flags
  const sm = addresses.games.find((g) => g.id === 'sm');
  assert.equal(readGen67Battle(sm, memory({ 0x30002770: blocks, 0x341c8ccd: Uint8Array.of(1), 0x341c8cac: Uint8Array.of(0) }), null).kind, 'wild');
});

// ---- who is out (#90) ------------------------------------------------------------------------------------------------
// Pokémon Y 1.0 as souldew saw it live (Shauna's battle, a team of three: Fennekin, Pikachu, Bunnelby): blocks 0–2 the
// player's in party order, 3 Chespin, 4–7 the battle's own copy, which changes first. +0x152 the turn a battler was last
// sent out on (10000: not yet), the moves' PP from +0x110 every 14 bytes.
function battler6(b, at, { species, maxHp, hp = maxHp, level, slot, sent = 10000, pp = [35, 30, 25, 0], exp = 0x87 }) {
  battleBlock(b, at, { species, maxHp, hp, level, slot });
  b[at] = exp & 0xff;
  w16(b, at + 0x152, sent);
  pp.forEach((v, k) => { b[at + 0x110 + k * 14] = v; });
}
const Y_TEAM = [{ species: 653, maxHp: 19, level: 5, slot: 0 }, { species: 25, maxHp: 22, level: 7, slot: 1 }, { species: 659, maxHp: 17, level: 4, slot: 2 }];
const Y_FOE = { species: 650, maxHp: 21, level: 5, slot: 12, sent: 0 };
const Y_PARTY = Y_TEAM.map((m) => ({ species: m.species, level: m.level, maxHp: m.maxHp, hp: m.maxHp }));
/** The trainer base of Pokémon Y: the first copy, then the battle's own (`copy` overrides per slot), 24 blocks read. */
function yBattle(first, copy = first) {
  const b = new Uint8Array(580 * 24);
  [...first, Y_FOE].forEach((m, i) => battler6(b, i * 580, m));
  [...copy, Y_FOE].forEach((m, i) => battler6(b, (first.length + 1 + i) * 580, m));
  return b;
}
const at = (team, patch) => team.map((m, i) => ({ ...m, ...(patch[i] || {}) }));

test('who is out (Gen 6, #90): the one sent out last – a switch, back again, a knockout and the one sent after it', () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const read = (b) => memory({ 0x082059e0: b });
  const state = {};
  const out = (b, party = Y_PARTY) => readGen67Battle(xy, read(b), party, state).active;
  // the lead
  assert.deepEqual(out(yBattle(at(Y_TEAM, { 0: { sent: 0 } }))), { index: 0, hp: 19, maxHp: 19 });
  // Pikachu sent in on turn 1: the battle's own copy says it ~4 s before the first one – followed at once
  const lead = at(Y_TEAM, { 0: { sent: 0, hp: 13 } });
  assert.deepEqual(out(yBattle(lead, at(lead, { 1: { sent: 1 } }))), { index: 1, hp: 22, maxHp: 22 });
  // Bunnelby on turn 2, Fennekin back on turn 3 (its turn set anew)
  assert.equal(out(yBattle(at(lead, { 1: { sent: 1 }, 2: { sent: 2, hp: 8 } }))).index, 2);
  assert.equal(out(yBattle(at(lead, { 0: { sent: 3 }, 1: { sent: 1 }, 2: { sent: 2, hp: 8 } }))).index, 0);
  // Bunnelby out again and knocked out: the next one is still to be chosen – a guess, the first of the party standing
  const ko = at(lead, { 0: { sent: 3 }, 1: { sent: 1 }, 2: { sent: 4, hp: 0 } });
  assert.deepEqual(out(yBattle(ko)), { index: 0, hp: 13, maxHp: 19, guess: true });
  // Pikachu sent after it (the next turn's number)
  assert.deepEqual(out(yBattle(at(ko, { 1: { sent: 8 } }))), { index: 1, hp: 22, maxHp: 22 });
  // the blocks keep their order whatever the party's – the party slot comes from species, level and max HP
  const reordered = [Y_PARTY[1], Y_PARTY[2], Y_PARTY[0]];
  assert.equal(out(yBattle(at(ko, { 1: { sent: 8 } })), reordered).index, 0);
  // a battle with nobody that can be told apart (two alike) still maps them in slot order
  const twins = [{ ...Y_TEAM[0] }, { ...Y_TEAM[0], slot: 1 }];
  const tb = new Uint8Array(580 * 24);
  [{ ...twins[0], sent: 0 }, { ...twins[1], sent: 1 }, Y_FOE].forEach((m, i) => battler6(tb, i * 580, m));
  assert.equal(readGen67Battle(xy, read(tb), [Y_PARTY[0], Y_PARTY[0]], {}).active.index, 1);
});

test('who is out (Gen 6, #90): a switch on the very first turn shares the lead\'s 0 – the change seen decides', () => {
  const oras = addresses.games.find((g) => g.id === 'oras');
  const party = [{ species: 255, level: 5, maxHp: 21 }, { species: 25, level: 7, maxHp: 22 }, { species: 659, level: 4, maxHp: 17 }];
  const team = [{ species: 255, maxHp: 21, level: 5, slot: 0, sent: 0 }, { species: 25, maxHp: 22, level: 7, slot: 1 }, { species: 659, maxHp: 17, level: 4, slot: 2 }];
  const foe = { species: 265, maxHp: 14, level: 2, slot: 12, sent: 0 };
  const wild = (t) => {
    const b = new Uint8Array(580 * 24);
    [...t, foe, ...t, foe].forEach((m, i) => battler6(b, i * 580, m));
    return memory({ 0x082041fc: b });
  };
  // what Omega Ruby showed live: Torchic out, then Pikachu sent in before either moved – both at 0, Torchic's block unchanged
  const state = {};
  assert.equal(readGen67Battle(oras, wild(team), party, state).active.index, 0);
  const sw = at(team, { 1: { sent: 0 } });
  assert.deepEqual(readGen67Battle(oras, wild(sw), party, state).active, { index: 1, hp: 22, maxHp: 22 });
  assert.equal(readGen67Battle(oras, wild(sw), party, state).active.index, 1, 'it holds');
  // a reader that didn't see it change (souldew opened mid-battle) can't tell: the lead, as a guess
  assert.deepEqual(readGen67Battle(oras, wild(sw), party, {}).active, { index: 0, hp: 21, maxHp: 21, guess: true });
  // the battle over: what was seen goes with it
  assert.equal(readGen67Battle(oras, memory({ 0x082041fc: new Uint8Array(580 * 24) }), party, state), null);
  assert.equal(state.g67Sent, null);
});

test('who is out (Gen 6): the copy is found where it starts – a 6-on-6 battle\'s from block 12, nothing read behind it', () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const team = Array.from({ length: 6 }, (_, i) => ({ species: 10 + i, maxHp: 30 + i, level: 20 + i, slot: i }));
  const foes = Array.from({ length: 6 }, (_, i) => ({ species: 100 + i, maxHp: 40, level: 20, slot: 12 + i, sent: i ? 10000 : 0 }));
  const party = team.map((m) => ({ species: m.species, level: m.level, maxHp: m.maxHp }));
  const b = new Uint8Array(580 * 24);
  const first = at(team, { 0: { sent: 0 } });
  [...first, ...foes].forEach((m, i) => battler6(b, i * 580, m));
  // the copy (blocks 12–23): the fifth Pokémon sent in on turn 2 – only there yet
  [...at(first, { 4: { sent: 2 } }), ...foes].forEach((m, i) => battler6(b, (12 + i) * 580, m));
  assert.equal(readGen67Battle(xy, memory({ 0x082059e0: b }), party, {}).active.index, 4);
  // a 1-on-1 wild battle: the copy at 2–3; what lies behind it (another battler-looking block that says "sent on turn
  // 50") is no part of this battle
  const w = new Uint8Array(580 * 24);
  [{ ...team[0], sent: 0 }, { ...foes[0] }, { ...team[0], sent: 0 }, { ...foes[0] }, { ...team[1], slot: 1, sent: 50 }].forEach((m, i) => battler6(w, i * 580, m));
  assert.deepEqual(readGen67Battle(xy, memory({ 0x08203ed0: w }), party, {}).active, { index: 0, hp: 30, maxHp: 30 });
});

test('who is out where the battle doesn\'t say (Gen 7, a Gen 6 double battle): the lead, then whoever takes a hit or uses PP', () => {
  const usum = addresses.games.find((g) => g.id === 'usum');
  const party = [{ species: 722, level: 12, maxHp: 37 }, { species: 734, level: 10, maxHp: 30 }, { species: 731, level: 9, maxHp: 28 }];
  const mem = (hps, foe = 10) => {
    const b = new Uint8Array(816 * 24);
    party.forEach((p, i) => battleBlock(b, i * 816, { species: p.species, maxHp: p.maxHp, hp: hps[i], level: p.level, slot: i }));
    battleBlock(b, 816 * 12, { species: 19, maxHp: 20, hp: 20, level: foe, slot: 12 });
    return memory({ 0x30002770: b, 0x33fc1f65: Uint8Array.of(1), 0x33fc1f44: Uint8Array.of(0) });
  };
  const state = {};
  // the start: the first of the party that can fight – a guess
  assert.deepEqual(readGen67Battle(usum, mem([0, 30, 28]), party, state).active, { index: 1, hp: 30, maxHp: 30, guess: true });
  // the third one takes a hit: it is out (still a guess – a switch shows only with the next hit)
  assert.equal(readGen67Battle(usum, mem([0, 30, 28]), party, state).active.index, 1);
  assert.deepEqual(readGen67Battle(usum, mem([0, 30, 20]), party, state).active, { index: 2, hp: 20, maxHp: 28, guess: true });
  // healed on the bench (a Potion on the second): no switch
  assert.equal(readGen67Battle(usum, mem([0, 30, 20]), party, state).active.index, 2);
  // down: the first one still standing
  assert.equal(readGen67Battle(usum, mem([0, 30, 0]), party, state).active.index, 1);
  // only one left that can fight: that one, no guess
  assert.deepEqual(readGen67Battle(usum, mem([0, 30, 0]), party, state).active, { index: 1, hp: 30, maxHp: 30 });
  // a new battle starts anew from the lead
  assert.equal(readGen67Battle(usum, mem([37, 30, 28], 11), party, state).active.index, 0);
  // Gen 6, a double battle's two leads (both sent out on turn 0): the one using PP is followed
  const xy = addresses.games.find((g) => g.id === 'xy');
  const two = (pp1) => {
    const b = new Uint8Array(580 * 24);
    const t = at(Y_TEAM, { 0: { sent: 0 }, 1: { sent: 0, pp: [pp1, 30, 25, 0] } });
    [...t, Y_FOE, ...t, Y_FOE].forEach((m, i) => battler6(b, i * 580, m));
    return memory({ 0x082059e0: b });
  };
  const s2 = {};
  assert.deepEqual(readGen67Battle(xy, two(35), Y_PARTY, s2).active, { index: 0, hp: 19, maxHp: 19, guess: true });
  assert.equal(readGen67Battle(xy, two(34), Y_PARTY, s2).active.index, 1);
});

// Gen 7 (#90): the battle's party table (Sun/Moon, Ultra Sun/Ultra Moon: 0x30000484) – six pointers to the player's
// battlers, block start - 8, in the battle's order: the one out first. Trusted once it reorders within a battle.
test('who is out (Gen 7, #90): the battle\'s party table, once it is seen to reorder – strict, and dropped when it contradicts', () => {
  const usum = addresses.games.find((g) => g.id === 'usum');
  const sm = addresses.games.find((g) => g.id === 'sm');
  assert.equal(usum.battle.partyTable, '0x30000484');
  assert.equal(sm.battle.partyTable, '0x30000484');
  const party = [{ species: 722, level: 12, maxHp: 37 }, { species: 734, level: 10, maxHp: 30 }, { species: 731, level: 9, maxHp: 28 }];
  const ptr = (block) => 0x30002770 + block * 816 - 8;
  const mem = ({ hps = [37, 30, 28], order = [0, 1, 2], foe = 10, raw = null } = {}) => {
    const b = new Uint8Array(816 * 24);
    party.forEach((p, i) => battleBlock(b, i * 816, { species: p.species, maxHp: p.maxHp, hp: hps[i], level: p.level, slot: i }));
    battleBlock(b, 816 * 12, { species: 19, maxHp: 20, hp: 20, level: foe, slot: 12 });
    const t = new Uint8Array(24);
    (raw || order.map(ptr)).forEach((v, i) => w32(t, i * 4, v));
    return memory({ 0x30002770: b, 0x30000484: t, 0x33fc1f65: Uint8Array.of(1), 0x33fc1f44: Uint8Array.of(0) });
  };
  // the region is read with the battle
  assert.ok(regionsFor(usum).some((r) => r.addr === 0x30000484 && r.len === 24));
  const state = {};
  // the start: not trusted yet – the guess (the lead) as before
  assert.deepEqual(readGen67Battle(usum, mem(), party, state).active, { index: 0, hp: 37, maxHp: 37, guess: true });
  // the third is sent in, no hit yet: the table puts it first – trusted from now on, no guess
  assert.deepEqual(readGen67Battle(usum, mem({ order: [2, 1, 0] }), party, state).active, { index: 2, hp: 28, maxHp: 28 });
  // back to the first (the switch the HP guess never saw)
  assert.deepEqual(readGen67Battle(usum, mem({ order: [0, 1, 2] }), party, state).active, { index: 0, hp: 37, maxHp: 37 });
  // the next battle: trusted from its start – a lead that isn't the first of the party
  assert.deepEqual(readGen67Battle(usum, mem({ order: [1, 0, 2], foe: 11 }), party, state).active, { index: 1, hp: 30, maxHp: 30 });
  // out and down: the next one is still to be chosen – the guess (the first standing)
  assert.equal(readGen67Battle(usum, mem({ order: [1, 0, 2], hps: [37, 0, 28], foe: 11 }), party, state).active.guess, true);
  // anything that isn't the player's blocks, each once, all of them: not used (the guess)
  for (const raw of [[ptr(0), ptr(0), ptr(2)], [ptr(0), ptr(1)], [ptr(0) + 4, ptr(1), ptr(2)], [ptr(12), ptr(1), ptr(2)], [0, ptr(1), ptr(2), ptr(0)], [0x08000000, ptr(1), ptr(2)]]) {
    assert.equal(readGen67Battle(usum, mem({ raw, hps: [37, 30, 20], foe: 12 }), party, { g67TableOk: true }).active.guess, true, raw.map((v) => v.toString(16)).join());
  }
  // a battler the table can't have out (third or later) takes a hit: the table is wrong for this game – dropped
  const s2 = { g67TableOk: true };
  assert.equal(readGen67Battle(usum, mem({ order: [0, 1, 2], foe: 13 }), party, s2).active.index, 0);
  assert.equal(readGen67Battle(usum, mem({ order: [0, 1, 2], hps: [37, 30, 20], foe: 13 }), party, s2).active.guess, true);
  assert.equal(s2.g67TableBad, true);
  assert.equal(readGen67Battle(usum, mem({ order: [1, 0, 2], hps: [37, 30, 20], foe: 14 }), party, s2).active.guess, true, 'not used again');
  // a game whose table never reorders: the guess, as before (a whole battle with one Pokémon out)
  const s3 = {};
  assert.equal(readGen67Battle(usum, mem({ foe: 15 }), party, s3).active.guess, true);
  assert.equal(readGen67Battle(usum, mem({ hps: [30, 30, 28], foe: 15 }), party, s3).active.guess, true);
  assert.equal(s3.g67TableOk, undefined);
  // Sun/Moon: the same
  const smem = (order) => {
    const b = new Uint8Array(816 * 24);
    party.forEach((p, i) => battleBlock(b, i * 816, { species: p.species, maxHp: p.maxHp, hp: p.maxHp, level: p.level, slot: i }));
    battleBlock(b, 816 * 12, { species: 19, maxHp: 20, hp: 20, level: 3, slot: 12 });
    const t = new Uint8Array(24);
    order.forEach((v, i) => w32(t, i * 4, ptr(v)));
    return memory({ 0x30002770: b, 0x30000484: t, 0x341c8ccd: Uint8Array.of(1), 0x341c8cac: Uint8Array.of(0) });
  };
  const s4 = {};
  readGen67Battle(sm, smem([0, 1, 2]), party, s4);
  assert.deepEqual(readGen67Battle(sm, smem([1, 0, 2]), party, s4).active, { index: 1, hp: 30, maxHp: 30 });
});

test('the place sign (Gen 7): the zone in the player\'s position, both game pairs', () => {
  const usum = addresses.games.find((g) => g.id === 'usum');
  const sm = addresses.games.find((g) => g.id === 'sm');
  assert.equal(usum.zoneAddr, '0x33F6D74A');
  assert.equal(sm.zoneAddr, '0x34183CC6');
  assert.ok(regionsFor(usum).some((r) => r.name === 'zone' && r.addr === 0x33f6d74a && r.len === 2));
});

// ticket #35 (Pokémon X, 2.8.3): the team stopped changing in the sidebar – the first address that held a party was
// kept for the session, whatever happened at the other update's address afterwards
test('runningVersion: the update souldew started the 3DS game with → the version whose address is read first', () => {
  assert.equal(runningVersion(undefined), null); // a player that doesn't say (Azahar over RPC)
  assert.equal(runningVersion(null), '1.0'); // no update installed
  assert.equal(runningVersion({ installed: false, why: 'randomized', gameVersion: '1.5' }), '1.0');
  assert.equal(runningVersion({ installed: true, gameVersion: '1.5', tracking: 'known' }), '1.5');
  assert.equal(runningVersion({ installed: true, gameVersion: null, tracking: 'older' }), null);
});

test('readGen67 (#35): 1.5 holds the live party, 1.0 a copy that stands still – the installed update and the changes decide', () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const ghost = ramParty([mon({ ec: 1, pid: 11, species: 650, nick: 'Chespin', level: 9 })]);
  const lv = (level, more = []) => ramParty([mon({ ec: 1, pid: 11, species: 650, nick: 'Chespin', level }), ...more]);
  const combee = mon({ ec: 5, pid: 55, species: 415, nick: 'Combee', level: 4, gender: 0 });
  // the update is known (souldew installed 1.5): its address wins although 1.0 also holds a party that passes
  const s1 = { ctrVersion: runningVersion({ installed: true, gameVersion: '1.5' }) };
  const r1 = readGen67(xy, memory({ 0x08ce1cf8: lv(12), 0x08ce1ce8: ghost }), s1);
  assert.equal(r1.version, '1.5');
  assert.equal(r1.party[0].level, 12);
  // locked on 1.0 before the update was known: moves to 1.5 once it is, and says so
  const s2 = {};
  assert.equal(readGen67(xy, memory({ 0x08ce1ce8: ghost }), s2).version, '1.0');
  s2.ctrVersion = '1.5';
  assert.equal(readGen67(xy, memory({ 0x08ce1cf8: lv(12), 0x08ce1ce8: ghost }), s2).version, '1.5');
  assert.deepEqual(s2.g67Log, [{ from: '1.0', to: '1.5', why: 'update' }]);
  // nothing known (no update info) and locked on the copy: the live party levels up and catches a Combee while the
  // copy stands still – after two such changes the lock moves, the level and the Combee show
  const s3 = {};
  const mem = { 0x08ce1ce8: ghost, 0x08ce1cf8: lv(9) };
  s3.g67 = 1; // (as the 2.8.3 reader left it)
  assert.equal(readGen67(xy, memory(mem), s3).party[0].level, 9);
  mem[0x08ce1cf8] = lv(10);
  assert.equal(readGen67(xy, memory(mem), s3).version, '1.0'); // one change elsewhere: not yet
  mem[0x08ce1cf8] = lv(10, [combee]);
  const r3 = readGen67(xy, memory(mem), s3);
  assert.equal(r3.version, '1.5');
  assert.deepEqual(r3.party.map((m) => [m.nickname, m.level]), [['Chespin', 10], ['Combee', 4]]);
  assert.deepEqual(s3.g67Log, [{ from: '1.0', to: '1.5', why: 'stale' }]);
  // and stays there: the copy never takes it back, the update preference neither
  s3.ctrVersion = '1.0';
  assert.equal(readGen67(xy, memory(mem), s3).version, '1.5');
});

test('readGen67 (#35): the lock holds through a moment without a party, moves after a few polls; two live copies never flap', () => {
  const oras = addresses.games.find((g) => g.id === 'oras');
  const team = (level) => ramParty([mon({ ec: 7, pid: 77, species: 252, nick: 'Treecko', level })]);
  const A = 0x08cf727c; // 1.0
  const B = 0x08cfb26c; // 1.4
  // locked on 1.0; one poll where it is being rewritten (no party) while 1.4 holds one: nothing read, the lock stays
  const s = {};
  const mem = { [A]: team(5) };
  assert.equal(readGen67(oras, memory(mem), s).version, '1.0');
  mem[A] = new Uint8Array(PARTY_BYTES).fill(0x3c);
  mem[B] = team(5);
  assert.equal(readGen67(oras, memory(mem), s), null);
  mem[A] = team(6);
  assert.equal(readGen67(oras, memory(mem), s).version, '1.0');
  assert.equal(s.g67Log, undefined);
  // 1.0 holds no party for good: the third poll moves the lock (the checksum fails there)
  mem[A] = new Uint8Array(PARTY_BYTES).fill(0x3c);
  assert.equal(readGen67(oras, memory(mem), s), null);
  assert.equal(readGen67(oras, memory(mem), s), null);
  assert.equal(readGen67(oras, memory(mem), s).version, '1.4');
  assert.deepEqual(s.g67Log, [{ from: '1.0', to: '1.4', why: 'invalid' }]);
  // two copies that both follow the game: the lock stays where it is
  const t = {};
  const both = { [A]: team(5), [B]: team(5) };
  readGen67(oras, memory(both), t);
  for (let lv = 6; lv < 10; lv++) {
    both[A] = team(lv);
    both[B] = team(lv);
    assert.equal(readGen67(oras, memory(both), t).version, '1.4');
  }
  assert.equal(t.g67Log, undefined);
});

/** A party object as the game keeps it: the six slots, then u32 6 and u32 the count (Omega Ruby 1.0, checked live). */
function partyObject(mons) {
  const r = new Uint8Array(PARTY_BYTES + 8);
  r.set(ramParty(mons));
  w32(r, PARTY_BYTES, 6);
  w32(r, PARTY_BYTES + 4, mons.length);
  return r;
}

test('the party object: slots + capacity 6 + the count – found in a window of memory, nothing else passes', () => {
  const torchic = mon({ ec: 0x4079df0c, pid: 0x4079df0c, species: 255, nick: 'Torchic', level: 5, hp: 20, maxHp: 20 });
  const obj = partyObject([torchic]);
  assert.equal(partyObjectAt(obj, 0, 6)[0].species, 255);
  // the count must match the Pokémon in it, the capacity must be 6
  const wrong = obj.slice();
  w32(wrong, PARTY_BYTES + 4, 2);
  assert.equal(partyObjectAt(wrong, 0, 6), null);
  w32(wrong, PARTY_BYTES + 4, 1);
  w32(wrong, PARTY_BYTES, 5);
  assert.equal(partyObjectAt(wrong, 0, 6), null);
  // the save data's copy (the box layout, 0x104 per Pokémon, no tail) and a bare party without the tail aren't one
  const win = new Uint8Array(0x10000);
  win.set(ramParty([torchic]), 0x100);
  win.set(encryptPK6(torchic).subarray(0, BOX_SIZE), 0x2000);
  win.set(obj, 0x727c - 0x7000 + 0x1000);
  assert.deepEqual(scanPartyObjects(0x08cf6000, win, 6).map((h) => h.addr.toString(16)), ['8cf727c']);
  // the plan: Gen 6 only, the heap in rounds of a few windows, the ones by the known addresses first
  const oras = addresses.games.find((g) => g.id === 'oras');
  const plan = ctrPartyPlan(oras);
  assert.ok(plan.length > 40 && plan.every((r) => r.length <= 5));
  const first = plan[0].map((w) => w.addr);
  assert.ok(first.some((a) => a <= 0x08cf727c && a + 0x10000 >= 0x08cf727c + PARTY_BYTES + 8), 'the 1.0 address in the first round');
  const all = plan.flat().map((w) => w.addr);
  assert.ok(all.some((a) => a <= 0x08000000) && all.some((a) => a + 0x10000 >= 0x09000000));
  // Gen 7 (3.2.3): its heap around the known parties – not checked in a real game, see the Gen 7 test below
  const smPlan = ctrPartyPlan(addresses.games.find((g) => g.id === 'sm')).flat().map((w) => w.addr);
  assert.ok(smPlan.some((a) => a <= 0x34195e10 && a + 0x10000 >= 0x34195e10 + PARTY_BYTES) && smPlan.some((a) => a <= 0x33f7fa44 && a + 0x10000 >= 0x33f7fa44 + PARTY_BYTES));
  assert.ok(smPlan.every((a) => a >= 0x33000000 && a < 0x35000000));
  assert.deepEqual(ctrPartyPlan({ gen: 5 }), []);
});

/** A 3DS player's memory for locateCtrParty: `objs` { addr: bytes } in an otherwise empty heap. */
function heap(objs) {
  let watched = [];
  return {
    watched: () => watched,
    keys: {},
    async watch(regions, key = 'extra') {
      this.keys[key] = regions;
      watched = Object.values(this.keys).flat();
      return true;
    },
    read(addr, len) {
      if (!watched.some((r) => addr >= r.addr && addr + len <= r.addr + r.len)) return null;
      const b = new Uint8Array(len);
      for (const [a, bytes] of Object.entries(objs)) {
        const at = Number(a) - addr;
        if (at + bytes.length <= 0 || at >= len) continue;
        const from = Math.max(0, -at);
        b.set(bytes.subarray(from, Math.min(bytes.length, len - at)), Math.max(0, at));
      }
      return b;
    },
  };
}

test('locateCtrParty: the one party object in the heap is found and read next to the known addresses (#37)', async () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const toffee = mon({ ec: 21, pid: 21, species: 650, nick: 'Toffee', level: 14 });
  const oreo = mon({ ec: 22, pid: 22, species: 659, nick: 'Oreo', level: 12 });
  const pretzel = mon({ ec: 23, pid: 23, species: 511, nick: 'Pretzel', level: 10 });
  // the team at a place no address knows; the 1.0 address holds a copy of the team that stands still
  const live = 0x08d2a510;
  const objs = { [live]: partyObject([toffee, oreo]), 0x08ce1ce8: partyObject([toffee, oreo]) };
  const mem = heap(objs);
  const state = {};
  // the copy at 1.0 is read first
  const read = (a, n) => mem.read(a, n) || memory({ 0x08ce1ce8: objs[0x08ce1ce8] })(a, n);
  assert.equal(readGen67(xy, read, state).version, '1.0');
  // two more party objects of the player's away from the known addresses: ambiguous – nothing is taken
  const third = 0x08d40000;
  objs[third] = partyObject([toffee, oreo]);
  let r = await locateCtrParty(xy, mem, state, { team: readGen67(xy, read, state).party });
  assert.equal(r.found, null);
  assert.equal(r.why, 'ambiguous');
  assert.equal(state.g67Extra, undefined);
  delete objs[third];
  // one at the known address, one elsewhere: the other one is read next to it
  r = await locateCtrParty(xy, mem, state, { team: [pk6Mon(encryptPK6(toffee), 6)] });
  assert.equal(r.found, '0x8D2A510');
  assert.equal(r.alongside, 1);
  assert.ok(r.windows > 100);
  assert.deepEqual(state.g67Extra, [{ addr: '0x8D2A510', version: null, found: true }]);
  assert.deepEqual(mem.keys.party, [{ addr: live, len: PARTY_BYTES, name: 'party' }], 'the party found stays watched');
  assert.deepEqual(mem.keys.partySearch, [], 'the search windows are let go');
  // Pretzel is caught: only the live object gets it – the lock moves there at once
  const read2 = (a, n) => mem.read(a, n) || memory({ 0x08ce1ce8: objs[0x08ce1ce8] })(a, n);
  assert.equal(readGen67(xy, read2, state).party.length, 2);
  objs[live] = partyObject([toffee, oreo, pretzel]);
  const got = readGen67(xy, read2, state);
  assert.deepEqual(got.party.map((m) => m.nickname), ['Toffee', 'Oreo', 'Pretzel']);
  assert.deepEqual(state.g67Log, [{ from: '1.0', to: 'found', why: 'grew' }]);
  // only the known address has one: nothing to add
  const s3 = {};
  r = await locateCtrParty(xy, heap({ 0x08ce1ce8: partyObject([toffee]) }), s3, { team: [pk6Mon(encryptPK6(toffee), 6)] });
  assert.deepEqual([r.found, r.known, s3.g67Extra], ['0x8CE1CE8', true, undefined]);
  // another trainer's party (a battle's) is never taken for the player's
  const foe = mon({ ec: 99, pid: 99, species: 19, nick: 'Rattata', level: 3, tid: 1, sid: 2 });
  const s2 = {};
  r = await locateCtrParty(xy, heap({ 0x08d00000: partyObject([foe]) }), s2, { team: [pk6Mon(encryptPK6(toffee), 6)] });
  assert.equal(r.found, null);
  assert.equal(s2.g67Extra, undefined);
  // (Gen 5 has no such search)
  assert.equal(await locateCtrParty({ gen: 5 }, mem, {}), null);
});

// ---- Gen 7: the party found by its party object's pointers (3.2.3) -----------------------------------------------------
// NOT CHECKED IN A REAL GAME: memory images built from the struct format (the party object as Sun 1.0 and Ultra Moon 1.0
// keep it – gameParty –, PK7 with Gen 6's checksum). Sun/Moon and Ultra Sun/Ultra Moon 1.2 keep the party elsewhere than
// 1.0 – there is no address of theirs in addresses.json, the search finds it.
test('Gen 7 (synthetic memory): the party object is found by its pointers where no address knows it – an update\'s party', async () => {
  const sm = addresses.games.find((g) => g.id === 'sm');
  const rowlet = mon({ ec: 41, pid: 41, species: 722, nick: 'Rowlet', level: 5, hp: 22, maxHp: 22 });
  const pikipek = mon({ ec: 42, pid: 42, species: 731, nick: 'Pikipek', level: 3, hp: 12, maxHp: 12 });
  // "1.2": the party 0x1234 bytes further on than 1.0's (a made-up distance), the order changed in the menu
  const at = 0x34195e10 + 0x1234;
  const obj = gameParty(at, [rowlet, pikipek], { order: [1, 0, 2, 3, 4, 5] });
  // a window of memory: found by the pointers, in the game's order
  const win = new Uint8Array(0x10000);
  const base = at - PARTY_LEAD - 0x3000;
  win.set(obj, 0x3000);
  const hits = scanHeadedParties(base, win, 7);
  assert.deepEqual(hits.map((h) => h.addr), [at]);
  assert.deepEqual(hits[0].party.map((m) => m.nickname), ['Pikipek', 'Rowlet']);
  assert.equal(headedPartyAt(base, win, 0x3000, 7).length, 2);
  // not a party: the pointers off by one slot's worth, a count past the Pokémon, the slots alone, noise
  const off = obj.slice();
  w32(off, 0, at - 0x40 + 7 * SLOT_STRIDE);
  assert.equal(headedPartyAt(at - PARTY_LEAD, off, 0, 7), null);
  const more = obj.slice();
  more[0x18] = 3;
  assert.equal(headedPartyAt(at - PARTY_LEAD, more, 0, 7), null, 'the count must be the Pokémon read');
  const bare = new Uint8Array(0x10000);
  bare.set(ramParty([rowlet, pikipek]), 0x2000);
  assert.deepEqual(scanHeadedParties(0x34000000, bare, 7), []);
  const noise = new Uint8Array(0x10000).map((_, i) => (i * 2654435761) >>> 24);
  assert.deepEqual(scanHeadedParties(0x34000000, noise, 7), []);
  // the search: the 1.0 address holds nothing (the update moved it) – the found party is read from then on, in order
  const mem = heap({ [at - PARTY_LEAD]: obj });
  const state = {};
  assert.equal(readGen67(sm, mem.read.bind(mem), state), null, 'nothing at the 1.0 address');
  const r = await locateCtrParty(sm, mem, state, { team: null });
  assert.equal(r.found, `0x${at.toString(16).toUpperCase()}`);
  assert.deepEqual(state.g67Extra, [{ addr: r.found, version: null, found: true }]);
  assert.deepEqual(mem.keys.party, [{ addr: at - PARTY_LEAD, len: PARTY_LEAD + PARTY_BYTES, name: 'party' }], 'watched with its party object in front');
  const got = readGen67(sm, mem.read.bind(mem), state);
  assert.deepEqual(got.party.map((m) => m.nickname), ['Pikipek', 'Rowlet']);
  // Gen 6's form (slots, then u32 6 and the count) is taken in Gen 7 too
  const tail = partyObject([rowlet]);
  const s2 = {};
  const r2 = await locateCtrParty(sm, heap({ 0x33f90000: tail }), s2, { team: null });
  assert.equal(r2.found, '0x33F90000');
  // another trainer's party (a battle's) isn't the player's
  const foe = mon({ ec: 99, pid: 99, species: 734, nick: 'Yungoos', level: 3, tid: 7, sid: 8 });
  const s3 = {};
  const r3 = await locateCtrParty(sm, heap({ [at - PARTY_LEAD]: gameParty(at, [foe]) }), s3, { team: [pk6Mon(encryptPK6(rowlet), 7)] });
  assert.equal(r3.found, null);
  assert.equal(s3.g67Extra, undefined);
});

test('ticket #98: a party object the search finds with the catch in it already is read at once – no second change needed', async () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const chespin = mon({ ec: 31, pid: 31, species: 650, nick: 'Chespin', level: 12 });
  const fletch = mon({ ec: 32, pid: 32, species: 661, nick: 'Fletchling', level: 9 });
  const pancham = mon({ ec: 33, pid: 33, species: 674, nick: 'Pancham', level: 8 });
  // the known 1.0 address holds a copy of the team that no longer follows the game; the game's party lies elsewhere
  // and Pancham is in it already – the catch was made, the nickname typed, before the search ran (the question's turn)
  const live = 0x08d31000;
  const stale = partyObject([chespin, fletch]);
  const objs = { [live]: partyObject([chespin, fletch, pancham]) };
  const mem = heap(objs);
  const read = (a, n) => mem.read(a, n) || memory({ 0x08ce1ce8: stale })(a, n);
  const state = {};
  for (let i = 0; i < 3; i++) assert.equal(readGen67(xy, read, state).party.length, 2, 'the copy is all souldew sees');
  const r = await locateCtrParty(xy, mem, state, { team: readGen67(xy, read, state).party });
  assert.equal(r.found, '0x8D31000');
  // the very next read: Pancham – before 3.2.2 the found place had to change once more (the next battle's experience)
  const got = readGen67(xy, read, state);
  assert.deepEqual(got.party.map((m) => m.nickname), ['Chespin', 'Fletchling', 'Pancham']);
  assert.deepEqual(state.g67Log, [{ from: '1.0', to: 'found', why: 'grew' }]);
  // and stays: the copy at 1.0 never takes it back
  assert.equal(readGen67(xy, read, state).party.length, 3);
});

test('ticket #98: a found place moves the lock at once only for a Pokémon never seen – a deposited one, another trainer\'s party don\'t', async () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const chespin = mon({ ec: 41, pid: 41, species: 650, nick: 'Chespin', level: 12 });
  const fletch = mon({ ec: 42, pid: 42, species: 661, nick: 'Fletchling', level: 9 });
  // Fletchling was in the team, then deposited: the team (at the known address) is Chespin alone. A found party object
  // that still has both is an old copy – not a catch: the lock stays
  const team = { 0x08ce1ce8: partyObject([chespin, fletch]) };
  const old = 0x08d50000;
  const objs = { [old]: partyObject([chespin, fletch]) };
  const mem = heap(objs);
  const read = (a, n) => mem.read(a, n) || memory(team)(a, n);
  const state = {};
  assert.equal(readGen67(xy, read, state).party.length, 2);
  team[0x08ce1ce8] = partyObject([chespin]);
  assert.equal(readGen67(xy, read, state), null); // (a shrink is confirmed by a second read)
  assert.equal(readGen67(xy, read, state).party.length, 1);
  await locateCtrParty(xy, mem, state, { team: [pk6Mon(encryptPK6(chespin), 6)] });
  assert.equal(state.g67Extra?.[0]?.addr, '0x8D50000');
  for (let i = 0; i < 3; i++) assert.deepEqual(readGen67(xy, read, state).party.map((m) => m.nickname), ['Chespin']);
  assert.equal(state.g67Log, undefined);
  // the found block is reused for another trainer's party that keeps changing: never read, never moved to
  const foe = (lv) => mon({ ec: 99, pid: 99, species: 19, nick: 'Rattata', level: lv, tid: 1, sid: 2 });
  for (let lv = 3; lv < 7; lv++) {
    objs[old] = partyObject([foe(lv), foe(lv + 1)].map((m, i) => (i ? mon({ ec: 98, pid: 98, species: 16, nick: 'Pidgey', level: lv, tid: 1, sid: 2 }) : m)));
    assert.deepEqual(readGen67(xy, read, state).party.map((m) => m.nickname), ['Chespin']);
  }
  assert.equal(state.g67Log, undefined);
});

// ---- the party's order and count (#79, #81, #37) ------------------------------------------------------------------------
/**
 * What the game keeps at a party address `addr` (checked live in Y, Omega Ruby, Sun and Ultra Moon 1.0): the party
 * object { 6 pointers, u8 count } PARTY_LEAD bytes before the first slot, six Pokémon objects { vtable, → box data,
 * → party stats } 0x40 before their slots. `order[i]`: the memory slot the game's slot i is (the menu's "move" swaps
 * the pointers); `mons[j]`: the Pokémon in memory slot j.
 */
function gameParty(addr, mons, { order = [0, 1, 2, 3, 4, 5], count = mons.filter(Boolean).length, flag = 0 } = {}) {
  const whole = new Uint8Array(PARTY_LEAD + PARTY_BYTES);
  for (let i = 0; i < 6; i++) w32(whole, i * 4, addr - 0x40 + order[i] * SLOT_STRIDE);
  whole[0x18] = count;
  whole[0x19] = flag;
  for (let j = 0; j < 6; j++) {
    const obj = PARTY_LEAD - 0x40 + j * SLOT_STRIDE;
    w32(whole, obj, 0x006185bc);
    w32(whole, obj + 4, addr + j * SLOT_STRIDE);
    w32(whole, obj + 8, addr + j * SLOT_STRIDE + STATS_OFFSET);
  }
  const slots = ramParty(mons.map((m) => m || new Uint8Array(BOX_SIZE + 0x1c)));
  for (let j = 0; j < 6; j++) if (!mons[j]) slots.fill(0, j * SLOT_STRIDE, j * SLOT_STRIDE + 0x40); // (zeros where nothing was)
  // (between the slots: the next object's head, as in memory)
  const out = new Uint8Array(whole);
  for (let j = 0; j < 6; j++) {
    out.set(slots.subarray(j * SLOT_STRIDE, j * SLOT_STRIDE + BOX_SIZE), PARTY_LEAD + j * SLOT_STRIDE);
    out.set(slots.subarray(j * SLOT_STRIDE + STATS_OFFSET, j * SLOT_STRIDE + STATS_OFFSET + 0x1c), PARTY_LEAD + j * SLOT_STRIDE + STATS_OFFSET);
  }
  return out;
}

test('the party in the game\'s order (#79, #81): rearranged in the menu, a catch behind an empty slot – what Sun 1.0 did live', () => {
  const sm = addresses.games.find((g) => g.id === 'sm');
  const at = 0x34195e10;
  const rowlet = mon({ ec: 1, pid: 11, species: 722, nick: 'Rowlet', level: 7, hp: 19, maxHp: 26 });
  const pikipek = mon({ ec: 2, pid: 22, species: 731, nick: 'Pikipek', level: 3, hp: 15, maxHp: 15 });
  const yungoos = mon({ ec: 3, pid: 33, species: 734, nick: 'Yungoos', level: 3, hp: 10, maxHp: 16 });
  const caterpie = mon({ ec: 4, pid: 44, species: 10, nick: 'Caterpie', level: 3, hp: 15, maxHp: 15 });
  const names = (r) => r?.party.map((m) => m.nickname);
  // a new game, or one just continued: the objects in order
  const state = {};
  let mem = { [at - PARTY_LEAD]: gameParty(at, [rowlet, pikipek, yungoos]) };
  assert.deepEqual(names(readGen67(sm, memory(mem), state)), ['Rowlet', 'Pikipek', 'Yungoos']);
  assert.equal(state.g67Log, undefined);
  // Pikipek moved to the front in the party menu: the game swapped the pointers (and the empty slots' – 1 0 2 5 4 3,
  // the count's byte got a flag beside it: 0x103) – the slots stayed where they were
  mem = { [at - PARTY_LEAD]: gameParty(at, [rowlet, pikipek, yungoos], { order: [1, 0, 2, 5, 4, 3], flag: 1 }) };
  assert.deepEqual(names(readGen67(sm, memory(mem), state)), ['Pikipek', 'Rowlet', 'Yungoos']);
  assert.deepEqual(state.g67Log, [{ from: null, to: null, why: 'order', order: '102543', count: 3 }]);
  // a Caterpie caught: it went into the object the 4th pointer names – memory slot 5, behind two empty ones; read in
  // memory order it never showed (souldew read Rowlet, Pikipek, Yungoos until a save and a reload)
  mem = { [at - PARTY_LEAD]: gameParty(at, [rowlet, pikipek, yungoos, null, null, caterpie], { order: [1, 0, 2, 5, 4, 3], count: 4, flag: 1 }) };
  assert.deepEqual(names(readGen67(sm, memory(mem), state)), ['Pikipek', 'Rowlet', 'Yungoos', 'Caterpie']);
  assert.equal(state.g67Log.length, 1, '(the same order: said once)');
  // one deposited (the count down to 3): confirmed by a second read as before
  mem = { [at - PARTY_LEAD]: gameParty(at, [rowlet, pikipek, null, null, null, caterpie], { order: [1, 0, 5, 2, 4, 3], count: 3, flag: 1 }) };
  assert.equal(readGen67(sm, memory(mem), state), null);
  assert.deepEqual(names(readGen67(sm, memory(mem), state)), ['Pikipek', 'Rowlet', 'Caterpie']);
  // the diagnostics name the order and the count
  assert.equal(probeGen67(sm, memory(mem)).addrs[0].order, '105243/3');
});

test('the party object is used only when it is one – the six objects, one each, each pointing at its own slot; else memory order', () => {
  const xy = addresses.games.find((g) => g.id === 'xy');
  const at = 0x08ce1ce8; // (X/Y 1.0 – the same objects in every game; checked in Y, Omega Ruby, Sun, Ultra Moon)
  const a = mon({ ec: 1, pid: 11, species: 653, nick: 'Fennekin', level: 9 });
  const b = mon({ ec: 2, pid: 22, species: 661, nick: 'Fletchling' });
  const good = gameParty(at, [a, b], { order: [1, 0, 2, 3, 4, 5] });
  const read = (whole) => readGen67(xy, memory({ [at - PARTY_LEAD]: whole }), {}).party.map((m) => m.nickname);
  assert.deepEqual(read(good), ['Fletchling', 'Fennekin']);
  const broken = (f) => { const w = new Uint8Array(good); f(w); return read(w); };
  assert.deepEqual(broken((w) => w.fill(0, 0, 0x1c)), ['Fennekin', 'Fletchling'], 'no party object there (zeros)');
  assert.deepEqual(broken((w) => w32(w, 0, at - 0x40 + 1 * SLOT_STRIDE + 4)), ['Fennekin', 'Fletchling'], 'a pointer between objects');
  assert.deepEqual(broken((w) => w32(w, 4, at - 0x40 + 1 * SLOT_STRIDE)), ['Fennekin', 'Fletchling'], 'two pointers at one object');
  assert.deepEqual(broken((w) => w32(w, 0, at - 0x40 + 6 * SLOT_STRIDE)), ['Fennekin', 'Fletchling'], 'a pointer past the six');
  assert.deepEqual(broken((w) => { w[0x18] = 7; }), ['Fennekin', 'Fletchling'], 'a count above 6');
  assert.deepEqual(broken((w) => w32(w, PARTY_LEAD - 0x40 + 4, at + 0x10)), ['Fennekin', 'Fletchling'], 'an object pointing elsewhere (another update\'s layout)');
  // only the slots read (an older reader, a frame without the party object): memory order
  assert.deepEqual(readGen67(xy, memory({ [at]: good.subarray(PARTY_LEAD) }), {}).party.map((m) => m.nickname), ['Fennekin', 'Fletchling']);
  // a count of 0 (no Pokémon yet) – and garbage at another update's address beside it: no team
  assert.equal(readGen67(xy, memory({ [at - PARTY_LEAD]: gameParty(at, []) }), {}), null);
  // the regions: the party object in front of every update's slots (one RPC request each, room in the host's 16)
  assert.deepEqual(regions67(xy).map((r) => [r.addr, r.len]), [[0x08ce1cf8 - PARTY_LEAD, PARTY_LEAD + PARTY_BYTES], [at - PARTY_LEAD, PARTY_LEAD + PARTY_BYTES]]);
  assert.equal(orderedSlots(good, at).count, 2);
  assert.equal(orderedSlots(good.subarray(0, 100), at), null);
});

// From community PR #78 (QuantumBoy-729), ported to 3.2.2
test('diagnostics (#78): a slot that holds data but is turned down says why – and the party read says so once per change', () => {
  const a = mon({ ec: 1, pid: 11, species: 650, nick: 'Chespin' });
  const b = mon({ ec: 2, pid: 22, species: 661, nick: 'Fletchling', status: 0x1234 }); // a status value the reader doesn't know
  const c = mon({ ec: 3, pid: 33, species: 659, nick: 'Bunnelby' });
  const ram = ramParty([a, b, c]);
  const rejected = [];
  assert.equal(partyFromRegion(ram, 6, null, rejected).length, 1, 'the Pokémon behind the turned-down slot stay hidden');
  assert.deepEqual(rejected.map((x) => [x.slot, x.why, x.status]), [[1, 'status', 0x1234]]);
  assert.equal(pk6Why(encryptPK6(mon({ level: 0 })), 6).why, 'level/hp');
  assert.equal(pk6Why(encryptPK6(mon({ species: 800 })), 6).why, 'species');
  const blank = [];
  partyFromRegion(ramParty([a, new Uint8Array(BOX_SIZE + 0x1c)]), 6, null, blank);
  assert.equal(blank.length, 0, 'a blank slot is no rejection');
  const entry = { gen: 6, partyAddrs: [{ addr: '0x1000' }] };
  const read = (addr, len) => (addr >= 0x1000 && addr - 0x1000 + len <= ram.length ? ram.subarray(addr - 0x1000, addr - 0x1000 + len) : null);
  const seen = [];
  const state = { onDiag: (d) => seen.push(d) };
  readGen67(entry, read, state);
  readGen67(entry, read, state);
  readGen67(entry, read, state);
  assert.equal(seen.length, 1);
  assert.deepEqual([seen[0].type, seen[0].count, seen[0].rejected[0].why], ['party3ds', 1, 'status']);
});
