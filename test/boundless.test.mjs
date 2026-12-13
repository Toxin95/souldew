// Pokémon Boundless Black 2 (shared/hackprofiles.mjs): a Black 2 hack with a game code of its own (IMWE) and 1,025
// Pokémon. Recognised by that code, read as Black 2 with its own species, items and abilities, with what isn't safe
// for it switched off. Checked with the real game (v1.0.8, from a new game to Route 19 – scripts/rom-matrix/plans/
// boundless-black-2.json); the synthetic tests below build what that showed and what the hack's documentation
// describes for the rest; the last test runs on a real patched ROM when there is one:
//   SOULDEW_TEST_ROMS=/folder/with/roms node --test test/boundless.test.mjs
// (any .nds in the folder whose header says IMWE – "Boundless Black 2 v1.0.8.nds": boundless-black-2-v1.0.8.xdelta from the
// download/ folder of github.com/magickappy/boundless-black-2 – not a release – on Black 2 (USA, Europe) D4427FD1, the
// result's SHA-256 dccaf33c…; never commit ROMs). Without it,
// that test is skipped – docs/TESTED_GAMES.md › "Boundless Black 2" says what it checks and what else to look at.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { hackProfile, baseCodeOf, hackOff, HACK_PROFILES } from '../shared/hackprofiles.mjs';
import { identifyRom, matchHackHeader, matchCatalog, dsGeneration } from '../shared/romid.mjs';
import { findEntry, readLiveParty, LiveTables, FAKEMON } from '../shared/live/parse.mjs';
import { encryptPK4 } from '../shared/gen4save.mjs';
import { gen5Species, gen5ItemNames } from '../shared/live/romspecies.mjs';
import { gen5ZoneLocations, romLocations } from '../shared/live/romloc.mjs';
import { romTypes } from '../shared/live/romtypes.mjs';
import { linkUnavailable } from '../shared/link.mjs';
import { cheatSupported, giftSupported, readBalls } from '../shared/live/cheats.mjs';
import { raidSupport } from '../shared/live/raidhp.mjs';
import { shinyFamily } from '../shared/shiny.mjs';
import { romData } from '../server/lib/romloc.mjs';
import { dsCaps } from '../shared/live/romcaps.mjs';
import { romFeatures } from '../shared/live/features.mjs';
import { listNdsFiles, ndsFile, parseNarc } from '../shared/nds.mjs';
import { gen5Messages } from '../shared/live/romloc.mjs';
import { ndsRom, narc, gen5Text } from './fixtures/nds.mjs';

const json = (f) => JSON.parse(readFileSync(new URL(`../shared/data/${f}`, import.meta.url), 'utf8'));
const SHARED = new URL('../shared/', import.meta.url).pathname;
const catalog = json('catalog.json');
const TABLE = json('addresses.json');
const api = json('pokeapi.json');
const EN = api.names.en;
const OTHER = ['de', 'fr', 'es', 'it'].map((l) => api.names[l]).filter(Boolean);
const T = new LiveTables({
  charsetGen1: json('charset_gen1.json'), charsetGen2: json('charset_gen2.json'), charsetGen3: json('charset_gen3.json'),
  gen1Index: json('gen1_index_to_dex.json'), gen3Index: json('gen3_index_to_dex.json'), gen4: json('gen4.json'),
});

// ---------------------------------------------------------------- a synthetic Boundless Black 2

// species text: 1–649 the National Dex's (as the game writes them), 650–709 unused, then later Pokémon in an order of
// the hack's own – Sprigatito (#906) at 710, Chespin (#650) at 711 – and one name no Pokémon has (a fakémon) at 712
const SPECIES = [...EN.slice(0, 650), ...Array(60).fill(''), 'Sprigatito', 'Chespin', 'Zorblax'];
const ITEMS = ['', 'Master Ball', 'Ultra Ball', 'Great Ball', 'Poké Ball', ...Array.from({ length: 1000 }, (_, i) => `Item ${i + 5}`)];
ITEMS[1100] = 'Booster Energy';
function personal(count) {
  return Array.from({ length: count + 1 }, (_, i) => {
    const e = new Uint8Array(0x4c);
    // types: Grass/Grass for Sprigatito's slot, Bug/Steel (6, 8) for everything else; catch rate 45
    e[6] = i === 710 ? 11 : 6;
    e[7] = i === 710 ? 11 : 8;
    e[8] = 45;
    return e;
  });
}
function zones() {
  const z = new Uint8Array(48 * 60);
  for (let i = 0; i < 60; i++) z[i * 48 + 0x1a] = 1 + (i % 5);
  z[3 * 48 + 0x1b] = 4; // a flag, as in Black 2: the place stays
  z[7 * 48 + 0x1b] = 4 | 1; // low bits set: a place past 255 in a hack – not guessed
  return z;
}
function boundless({ code = 'IMWE' } = {}) {
  const texts = Array.from({ length: 110 }, () => gen5Text(['']));
  texts[64] = gen5Text(ITEMS);
  texts[90] = gen5Text(SPECIES);
  texts[109] = gen5Text(['', 'Aspertia City', 'Route 19', 'Floccesy Town', 'Route 20', 'Virbank City', ...Array.from({ length: 60 }, (_, i) => `Place ${i}`)]);
  return ndsRom({ title: 'POKEMON B2', code, files: { 'a/0/0/2': narc(texts), 'a/0/1/2': narc([zones()]), 'a/0/1/6': narc(personal(712)) } });
}

// the party in RAM as Black 2 keeps it (test/gen5live.test.mjs): behind the pointer at 0x02000024, the trainer block after
const TID = 4321;
const SID = 8765;
function pk5({ pid, species, level = 12, item = 0, ability = 0, abilityHigh = 0, tag = false }) {
  const mon = new Uint8Array(220);
  const dv = new DataView(mon.buffer);
  dv.setUint32(0, pid, true);
  dv.setUint16(0x08, species, true);
  dv.setUint16(0x0a, item, true);
  dv.setUint16(0x0c, TID, true);
  dv.setUint16(0x0e, SID, true);
  dv.setUint16(0x28, 33, true);
  dv.setUint16(0x2a, 919, true); // the last move of the hack (Generation 9's numbers)
  dv.setUint16(0x2c, 1000, true); // past it: no move
  mon[0x15] = ability;
  mon[0x41] = 3;
  if (tag) mon.set([abilityHigh, 0x42, 0x32, 0x41, 0x01], 0x43);
  mon[0x8c] = level;
  dv.setUint16(0x8e, 30, true);
  dv.setUint16(0x90, 30, true);
  for (let i = 0x92; i < 0x9c; i += 2) dv.setUint16(i, 20 + i, true);
  return encryptPK4(mon);
}
function memory(mons) {
  const blocks = [];
  const write = (addr, bytes) => blocks.push({ addr, bytes: Uint8Array.from(bytes) });
  const CORE = 0x02000000 + 0x200000 + 0x19728 - 8;
  write(0x02000024, [0x00, 0x00, 0x20, 0x02]);
  write(CORE, [6, 0, 0, 0, mons.length, 0, 0, 0, ...mons.flatMap((x) => [...x])]);
  write(CORE + 0x600 + 0x14, [TID & 0xff, TID >> 8, SID & 0xff, SID >> 8]);
  write(CORE + 0x8300, [0xb8, 0x0b, 0, 0, 1]);
  return (addr, len) => {
    const out = new Uint8Array(len);
    for (const b of blocks) for (let i = 0; i < len; i++) {
      const o = addr + i - b.addr;
      if (o >= 0 && o < b.bytes.length) out[i] = b.bytes[o];
    }
    return out;
  };
}

// ---------------------------------------------------------------- the profile

test('Boundless Black 2: one profile, checked with the real game, built on Black 2 – its code reads as Black 2’s, nothing else changes', () => {
  const p = hackProfile({ system: 'nds', code: 'imwe' });
  assert.equal(p.hackId, 'boundless-black-2');
  assert.equal(p.verified, true, 'checked with the real v1.0.8 ROM');
  // what the real game hasn't shown yet stays named (docs/TESTED_GAMES.md › "Boundless Black 2")
  for (const k of ['boxes', 'johto', 'mega', 'faint', 'badges']) assert.ok(p.unchecked.includes(k), k);
  assert.ok(Object.isFrozen(p.unchecked));
  assert.equal(p.randomizer, 'unsupported');
  assert.equal(hackProfile({ hackId: 'boundless-black-2' }), p);
  assert.equal(hackProfile({ platform: 'nds', code: 'IMWE' }), p, 'a live bridge’s HELLO names the platform');
  assert.equal(hackProfile({ system: 'gba', code: 'IMWE' }), null, 'another system: no');
  assert.equal(hackProfile({ system: 'nds', code: 'IREO' }), null, 'Black 2 itself: no profile');
  assert.equal(baseCodeOf('IMWE'), 'IREO');
  assert.equal(baseCodeOf('ipke'), 'IPKE', 'any other code stays');
  for (const f of ['link', 'raid', 'cheats']) assert.equal(hackOff({ system: 'nds', code: 'IMWE' }, f), true, f);
  assert.equal(hackOff({ system: 'nds', code: 'IREO' }, 'link'), false);
  // every profile names a catalog hack of its base game and its system
  for (const x of HACK_PROFILES) {
    const h = catalog.hacks.find((c) => c.id === x.hackId);
    assert.ok(h, x.hackId);
    assert.equal(h.baseGameId, x.baseGameId);
    assert.equal(h.system, x.system);
    assert.equal(h.romCode, x.code, 'the catalog names the same code');
    assert.equal(h.uprCompatible, 'no', 'the New-run wizard says it can’t be randomized');
    assert.ok(catalog.games.find((g) => g.id === x.baseGameId)?.crc32?.includes(h.baseCrc32), 'the patch’s base ROM is a Black 2 dump');
  }
});

test('Boundless Black 2: the library recognises the ROM by its game code – as the hack, its game Black 2, Gen 5', () => {
  const rom = boundless();
  const info = identifyRom(rom.subarray(0, 0x200));
  assert.deepEqual([info.system, info.code], ['nds', 'IMWE']);
  assert.equal(matchCatalog(info, catalog), null, 'no base game has this code');
  assert.equal(matchHackHeader(info, catalog)?.id, 'boundless-black-2');
  assert.equal(matchHackHeader({ ...info, title: '' }, catalog)?.id, 'boundless-black-2', 'whatever the title says');
  assert.equal(matchHackHeader({ system: 'nds', code: 'IREO', title: 'POKEMON B2' }, catalog), null, 'Black 2 isn’t the hack');
  assert.equal(dsGeneration('IMWE'), 5, 'not "an unknown DS code = Gen 4"');
});

test('Boundless Black 2: live tracking reads it as Black 2, through the party search – marked as the hack', () => {
  const e = findEntry(TABLE, { platform: 'nds', code: 'IMWE', title: 'POKEMON B2' });
  assert.equal(e.id, 'black2_us~IMWE');
  assert.equal(e.gen, 5);
  assert.equal(e.scanOnly, true);
  assert.equal(e.hack, 'boundless-black-2');
  // what isn't safe for it is off – and says why (the hack, not "another version")
  assert.equal(cheatSupported(e, 'rareCandy', { untried: true }), false, 'no cheats: its items are numbered its own way');
  assert.equal(giftSupported(e), false);
  assert.equal(readBalls(e, () => new Uint8Array(0x100), {}), null, 'the Poké Ball count isn’t guessed');
  assert.deepEqual(raidSupport(e), { ok: false, why: 'hack' });
  assert.equal(linkUnavailable({ system: 'nds', code: 'IMWE' }), 'hack');
  assert.equal(linkUnavailable({ system: 'nds', hackId: 'boundless-black-2', code: 'IREO' }), 'hack', 'a run’s game names the hack');
  assert.equal(linkUnavailable({ system: 'nds', code: 'IREO' }), null, 'Black 2 still links');
  assert.equal(shinyFamily('nds', 'IMWE')?.gen, 5, 'the shiny patcher knows what it is (and refuses it as a hack)');
});

// ---------------------------------------------------------------- its data from the ROM

test('Boundless Black 2: its Pokémon past 649 are read by the names in the ROM, never by number', () => {
  const sp = gen5Species(boundless(), { dexNames: EN, dexNamesOther: OTHER });
  assert.equal(sp.gen, 5);
  assert.equal(sp.engine, 'expanded');
  assert.equal(sp.count, 712);
  assert.equal(sp.map[25], 25, 'Pikachu keeps its number');
  assert.equal(sp.map[29], 29, 'Nidoran♀ (the game writes ♀ its own way)');
  assert.equal(sp.map[710], 906, 'Sprigatito');
  assert.equal(sp.map[711], 650, 'Chespin');
  assert.equal(sp.map[700], 0, 'an unused slot is no Pokémon');
  assert.deepEqual(sp.unknown, { 712: 'Zorblax' }, 'a name no Pokémon has: its own, never a real one');
  // Black 2 itself (the same text without the later Pokémon): nothing to map – the retail numbers
  const b2 = ndsRom({ code: 'IREO', files: { 'a/0/0/2': narc(Array.from({ length: 91 }, (_, i) => gen5Text(i === 90 ? [...EN.slice(0, 650), 'Egg', 'Bad Egg'] : [''])) ) } });
  const v = gen5Species(b2, { dexNames: EN, dexNamesOther: OTHER });
  assert.deepEqual([v.engine, v.changed, v.map], ['vanilla', 0, undefined]);
  // fail closed: a text whose names 1–649 aren't the Pokémon's maps nothing
  const odd = ndsRom({ code: 'IMWE', files: { 'a/0/0/2': narc([gen5Text(['', ...EN.slice(1, 300), ...Array(400).fill('Missingno')])]) } });
  assert.equal(gen5Species(odd, { dexNames: EN }), null);
  assert.equal(gen5Species(new Uint8Array(0x400), { dexNames: EN }), null, 'not a DS game');
});

test('Boundless Black 2: held items by the names in its text (1,179 items, numbered its own way); Black 2 keeps the app’s', () => {
  const names = gen5ItemNames(boundless());
  assert.equal(names[4], 'Poké Ball');
  assert.equal(names[1100], 'Booster Energy');
  const b2 = ndsRom({ code: 'IREO', files: { 'a/0/0/2': narc([gen5Text(['', 'Master Ball', 'Ultra Ball', 'Great Ball', 'Poké Ball', ...Array(400).fill('x')])]) } });
  assert.equal(gen5ItemNames(b2), null, 'a retail-sized item list: the app’s own names');
});

test('Boundless Black 2: a zone whose place may lie past 255 has no place rather than the wrong one', () => {
  const z = zones();
  const map = gen5ZoneLocations(z);
  assert.equal(map[3], 4, 'flag 4 at +0x1B (as every Black 2 zone has): its place');
  assert.equal(map[7], 0, 'low bits set at +0x1B: no place');
  const loc = romLocations(boundless());
  assert.equal(loc.family, 'b2w2', 'its places from the ROM, as Black 2’s');
  assert.equal(loc.names[loc.mapLoc[0]], 'Aspertia City');
});

test('Boundless Black 2: each Pokémon’s types by its National Dex number – the later ones too', () => {
  const sp = gen5Species(boundless(), { dexNames: EN, dexNamesOther: OTHER });
  const t = romTypes(boundless(), { speciesMap: sp });
  assert.deepEqual(t.species[906], ['grass'], 'Sprigatito (the hack’s 710)');
  assert.deepEqual(t.species[650], ['bug', 'steel'], 'Chespin’s slot here');
  assert.deepEqual(t.species[1], ['bug', 'steel']);
  assert.equal(t.species[710], undefined, 'never under the hack’s own number');
  assert.equal(t.catchRates[906], 45);
  assert.deepEqual(t.species[FAKEMON + 712], ['bug', 'steel'], 'its own Pokémon under its own number');
});

// ---------------------------------------------------------------- the team, live

test('Boundless Black 2: the team reads with its own species, items, moves and abilities – unknown numbers left out', () => {
  const rom = boundless();
  const sp = gen5Species(rom, { dexNames: EN, dexNamesOther: OTHER });
  const items = gen5ItemNames(rom);
  const TT = T.withSpecies(sp, { items: { names: items } });
  const e = findEntry(TABLE, { platform: 'nds', code: 'IMWE' });
  const mons = [
    pk5({ pid: 0x11111111, species: 710, item: 1100, ability: 65 }),
    pk5({ pid: 0x22222222, species: 25, ability: 280 & 0xff, abilityHigh: 280 >> 8, tag: true }),
    pk5({ pid: 0x33333333, species: 711, ability: 301 & 0xff, abilityHigh: 301 >> 8, tag: true }),
    pk5({ pid: 0x44444444, species: 712 }),
  ];
  const r = readLiveParty(e, memory(mons), TT, {});
  assert.deepEqual(r.party.map((m) => m.species), [906, 25, 650, FAKEMON + 712]);
  assert.equal(r.party[0].itemName, 'Booster Energy', 'its own item name');
  assert.equal(r.party[0].itemOwn, true, 'never the retail name of that number');
  assert.deepEqual(r.party[0].moves, [33, 919], 'Generation 9’s moves; past the hack’s last one: left out');
  assert.equal(r.party[0].summary.ability, 65);
  assert.equal(r.party[1].summary.ability, 280, 'past 255 through the high byte the hack stores at +0x43');
  assert.equal(r.party[2].summary.ability, undefined, 'past 298 the hack numbers abilities its own way: left out');
  // without the ROM's species (not read yet): a number past 649 is no Pokémon – never a made-up one
  const raw = readLiveParty(e, memory([pk5({ pid: 0x55555555, species: 710 }), pk5({ pid: 0x66666666, species: 25 })]), T, {});
  assert.ok(!raw?.party?.some((m) => m.species === 710));
  // and Black 2 reads as before: the tag bytes mean nothing there
  const b2 = findEntry(TABLE, { platform: 'nds', code: 'IREO' });
  const v = readLiveParty(b2, memory([pk5({ pid: 0x77777777, species: 25, ability: 9, abilityHigh: 1, tag: true })]), T, {});
  assert.equal(v.party[0].summary.ability, 9);
  assert.equal(v.party[0].itemOwn, undefined);
});

// ---------------------------------------------------------------- a real patched ROM (optional)

const DIR = process.env.SOULDEW_TEST_ROMS;
const codeOf = (f) => {
  const fd = openSync(f, 'r');
  const b = Buffer.alloc(16);
  readSync(fd, b, 0, 16, 0);
  closeSync(fd);
  return b.toString('latin1', 12, 16);
};
const real = DIR && existsSync(DIR) ? readdirSync(DIR).filter((f) => /\.nds$/i.test(f)).map((f) => join(DIR, f)).filter((f) => codeOf(f) === 'IMWE') : [];

test('real ROM: Boundless Black 2 – recognised, its 1,025 Pokémon, items and places read from it', { skip: real.length ? false : 'needs a patched Boundless Black 2 ROM in SOULDEW_TEST_ROMS (see docs/TESTED_GAMES.md)' }, () => {
  for (const f of real) {
    const bytes = new Uint8Array(readFileSync(f));
    assert.equal(matchHackHeader(identifyRom(bytes.subarray(0, 0x200)), catalog)?.id, 'boundless-black-2', f);
    const r = romData(bytes, SHARED);
    assert.equal(r.species?.gen, 5, `${f}: the species text`);
    assert.equal(r.species.engine, 'expanded', f);
    const ids = new Set(r.species.map.filter(Boolean));
    for (const id of [1, 649, 650, 906, 1025]) assert.ok(ids.has(id), `${f}: #${id} in its species`);
    assert.ok(ids.size >= 1000, `${f}: ${ids.size} Pokémon named`);
    assert.ok(r.items?.names?.length > 1000, `${f}: its item names`);
    assert.ok(r.data?.names?.length > 100, `${f}: its places`);
    assert.ok(Object.keys(r.types?.species || {}).length >= 1000, `${f}: the Pokémon’s types`);
    // the documented caps against the game's leaders: each at its leader's ace or one above (Cheren 14 → 15)
    assert.deepEqual(r.caps?.caps, [15, 21, 28, 34, 38, 45, 53, 58], f);
    const aces = leaderAces(bytes);
    r.caps.leaders.forEach((n, i) => assert.ok(aces[n] && r.caps.caps[i] - aces[n] >= 0 && r.caps.caps[i] - aces[n] <= 1, `${n}: ace ${aces[n]}, cap ${r.caps.caps[i]}`));
    assert.equal(aces.Iris, r.caps.final.cap, 'the champion');
    assert.equal(romFeatures(r, TABLE).caps, 'yes', 'the caps are shown – its badges are read like Black 2’s');
  }
});

test('Boundless Black 2: its own level caps (the hack\'s, built into the game) – not read from its trainers', () => {
  const r = dsCaps(boundless());
  assert.deepEqual(r.caps, [15, 21, 28, 34, 38, 45, 53, 58]);
  assert.deepEqual(r.leaders, ['Cheren', 'Roxie', 'Burgh', 'Elesa', 'Clay', 'Skyla', 'Drayden', 'Marlon']);
  assert.deepEqual(r.final, { name: 'Champion', cap: 74 });
  assert.equal(dsCaps(ndsRom({ code: 'IREO' })).caps, undefined, 'Black 2 itself: from its trainers, as before');
});

test('Boundless Black 2: "souldew reads" names its level caps – its badges come from Black 2\'s save blocks, not an expanded GBA engine\'s flags', () => {
  // its species are mapped by name (engine 'expanded'), but the badges are read as in Black 2 (seen live: 0 before
  // Cheren, the cap 15) – the "badge flags" rule is a GBA expanded engine's
  const rom = { header: { system: 'nds', code: 'IMWE', title: 'POKEMON B2' }, species: { gen: 5, engine: 'expanded', map: [0, 1, 2] }, data: { names: ['x'] }, items: { names: ['', 'Master Ball'] }, types: { species: { 1: ['grass'] }, chart: {}, own: 0 }, caps: dsCaps(boundless()) };
  assert.equal(rom.caps.badgeFlags, null);
  const f = romFeatures(rom, TABLE);
  assert.deepEqual([f.party, f.items, f.location, f.battle, f.catch, f.caps], ['yes', 'yes', 'yes', 'yes', 'yes', 'yes']);
  // a GBA expanded engine still needs its badge flags
  assert.equal(romFeatures({ ...rom, header: { system: 'gba', code: 'BPEE', title: 'POKEMON EMER' }, data: { names: ['x'], maps3: {} } }, TABLE).caps, 'no');
});

// each leader's weakest team in the ROM's trainer files (Gen 5: trainer file +1 class, +3 party size; party member 8
// bytes + 2 with items + 8 with moves, the level at +2), by the trainer names text (a string per trainer)
function leaderAces(rom) {
  const files = listNdsFiles(rom);
  const data = parseNarc(ndsFile(rom, 'a/0/9/1', files));
  const parties = parseNarc(ndsFile(rom, 'a/0/9/2', files));
  const texts = parseNarc(ndsFile(rom, 'a/0/0/2', files)).map((m) => { try { return gen5Messages(m); } catch { return []; } });
  const names = texts.find((s) => s.length === data.length && s.includes('Cheren') && s.includes('Iris'));
  const aces = {};
  for (let i = 1; i < data.length; i++) {
    const d = data[i];
    const p = parties[i];
    if (!d || !p || !d[3]) continue;
    const size = 8 + (d[0] & 2 ? 2 : 0) + (d[0] & 1 ? 8 : 0);
    let ace = 0;
    for (let k = 0; k < d[3]; k++) ace = Math.max(ace, p[k * size + 2] || 0);
    const n = names[i];
    if (ace && (!aces[n] || ace < aces[n])) aces[n] = ace;
  }
  return aces;
}
