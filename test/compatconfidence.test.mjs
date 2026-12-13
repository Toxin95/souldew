// Never wrong, only unsure: the memory table entry for carts of other languages (Game Boy carts never read with the
// English addresses unless their own code confirms them, Japanese ones never), the confidence per feature ("checked" in
// this very game – shared/data/verified.json – or "recognised, not checked yet") and the generated verified.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findEntry, gameLang } from '../shared/live/parse.mjs';
import { gbConfirm, gbLiveEntry, GB_PARTY_FIELDS } from '../shared/live/romwram.mjs';
import { featureConfidence, sessionConfidence, romFeatures, shownAs, LEVELS, FEATURES } from '../shared/live/features.mjs';
import { bagLayoutKey, cheatsFor } from '../shared/live/cheats.mjs';
import { mapEntryFor } from '../shared/live/location.mjs';
import { gbHeaderFacts } from '../shared/romid.mjs';
import { gymCapsFamily } from '../shared/routes.mjs';
import { buildVerified } from '../scripts/build-verified.mjs';

const L = (f) => JSON.parse(readFileSync(new URL(`../shared/data/${f}`, import.meta.url)));
const TABLE = L('addresses.json');
const MAPS = L('maps.json');
const VERIFIED = L('verified.json');
const CATALOG = L('catalog.json');
const hex = (v) => parseInt(v, 16);

test('findEntry, Game Boy: a Japanese cart is never read with an English entry', () => {
  assert.equal(findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED', region: 0 }), null, 'Pocket Monsters Aka: region 0');
  assert.equal(findEntry(TABLE, { platform: 'gb', title: 'POKEMON GREEN', region: 0 }), null);
  assert.equal(findEntry(TABLE, { platform: 'gb', title: 'POKEMON YELLOW', region: 0 }), null);
  assert.equal(findEntry(TABLE, { platform: 'gbc', title: 'POKEMON_GLD', code: 'AAUJ' }), null, 'a code ending in J');
  assert.equal(findEntry(TABLE, { platform: 'gbc', title: 'PM_CRYSTAL', code: 'BXTJ' }), null);
  assert.equal(findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED', lang: 'jp' }), null, 'the catalog says Japanese');
});

test('findEntry, Game Boy: another language is a relative of the English entry that needs its code to confirm it', () => {
  // German, French, Italian, Spanish Gold/Silver/Crystal: their manufacturer code says so
  for (const [code, lang] of [['AAUD', 'de'], ['AAUF', 'fr'], ['AAUI', 'it'], ['AAUS', 'es']]) {
    const e = findEntry(TABLE, { platform: 'gbc', title: 'POKEMON_GLD', code });
    assert.deepEqual([e.id, e.lang, e.confirm], [`gold_us~${lang}`, lang, 'lang'], code);
  }
  assert.equal(findEntry(TABLE, { platform: 'gbc', title: 'PM_CRYSTAL', code: 'BYTD' }).id, 'crystal_us~de');
  assert.equal(findEntry(TABLE, { platform: 'gbc', title: 'POKEMON_SLV', code: 'AAXF' }).id, 'silver_us~fr');
  // the English carts as they were
  assert.equal(findEntry(TABLE, { platform: 'gbc', title: 'POKEMON_GLD', code: 'AAUE' }).confirm, undefined);
  assert.equal(findEntry(TABLE, { platform: 'gbc', title: 'PM_CRYSTAL', code: 'BYTU' }).id, 'crystal_us');
  // German Red is "POKEMON RED" too: told by the catalog's language …
  const de = findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED', region: 1, lang: 'de' });
  assert.deepEqual([de.id, de.confirm], ['red_us~de', 'lang']);
  assert.equal(findEntry(TABLE, { platform: 'gb', title: 'POKEMON BLUE', lang: 'fr' }).id, 'blue_us~fr');
  // … or, unknown to the catalog, by a global checksum that isn't the English cart's: the same entry, to be confirmed
  const odd = findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED', region: 1, checksum: 0x1234 });
  assert.deepEqual([odd.id, odd.confirm], ['red_us', 'rom']);
  assert.equal(findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED', region: 1, checksum: 0x91e6 }).confirm, undefined, 'the English Red');
  assert.equal(findEntry(TABLE, { platform: 'gbc', title: 'POKEMON YEL', code: 'LOW', region: 1, checksum: 0x047c }).id, 'yellow_us');
  // German Yellow names itself (POKEMON YELAPSD, #101): Yellow in German, to be confirmed by its code (see below)
  assert.deepEqual(['id', 'lang', 'confirm'].map((k) => findEntry(TABLE, { platform: 'gbc', title: 'POKEMON YEL', code: 'APSD' })[k]), ['yellow_us~de', 'de', 'lang']);
  // another manufacturer code after "POKEMON YEL" isn't taken for a language
  assert.equal(findEntry(TABLE, { platform: 'gbc', title: 'POKEMON YEL', code: 'APSX' }), null);
  // a caller that knows only code and title: as before
  assert.equal(findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED' }).id, 'red_us');
  // the catalog's language of a game id
  assert.deepEqual(['pokemon-red', 'pokemon-red-de', 'pokemon-green-jp', 'pokemon-diamond-eu', 'pokemon-black-kr', null].map(gameLang), ['en', 'de', 'jp', 'en', 'ko', null]);
  // the header facts the server reads
  const head = new Uint8Array(0x200);
  head.set([0xce, 0xed, 0x66, 0x66, 0xcc, 0x0d, 0x00, 0x0b], 0x104);
  head[0x14a] = 0;
  head[0x14e] = 0x91;
  head[0x14f] = 0xe6;
  assert.deepEqual(gbHeaderFacts(head), { region: 0, checksum: 0x91e6 });
  assert.equal(gbHeaderFacts(new Uint8Array(0x200)), null);
});

test('findEntry: Gen 3 in Japanese stays unknown, French/Italian/Spanish Emerald and Ruby/Sapphire have entries; DS other languages are searched for', () => {
  for (const code of ['BPEJ', 'AXVJ', 'BPRJ']) assert.equal(findEntry(TABLE, { platform: 'gba', code, title: 'POKEMON' }), null, code);
  // the other-language Emerald and Ruby/Sapphire share the European tables (the German carts' addresses)
  for (const [code, id] of [['BPEF', 'emerald_eu'], ['BPEI', 'emerald_eu'], ['BPES', 'emerald_eu'], ['AXVF', 'ruby_eu'], ['AXVS', 'ruby_eu'], ['AXVI', 'ruby_eu'], ['AXPF', 'sapphire_eu']]) assert.equal(findEntry(TABLE, { platform: 'gba', code, title: 'POKEMON' })?.id, id, code);
  // the other-language FireRed/LeafGreen have tables of their own (pokebot-gen3, Ironmon-Tracker)
  assert.equal(findEntry(TABLE, { platform: 'gba', code: 'BPRF' }).id, 'firered_eu');
  // DS: a relative read through the party search, never at the English pointers
  for (const [code, id] of [['ADAD', 'diamond_us'], ['APAF', 'pearl_us'], ['CPUS', 'platinum_us'], ['IPKI', 'heartgold_us'], ['IPGJ', 'soulsilver_us']]) {
    const e = findEntry(TABLE, { platform: 'nds', code });
    assert.deepEqual([e.id, e.scanOnly, e.saveDataPtrAddr], [`${id}~${code}`, true, null], code);
  }
});

/**
 * A Game Boy ROM whose code names an entry's addresses `delta` bytes further on: `ld a,[nn]` (FA lo hi) `times` times for
 * each address, except the ones in `skip` (paths like 'battleEnemy.speciesAddr').
 */
function fakeRom(entry, mapEntry, delta, { times = 3, anchorTimes = 12, skip = [] } = {}) {
  const refs = [];
  const fields = (o, p = []) => {
    for (const [k, v] of Object.entries(o || {})) {
      if (['match', 'memory', 'sources', 'source'].includes(k)) continue;
      if (typeof v === 'string' && /^0x[0-9a-f]{4}$/i.test(v) && /addr$/i.test(k)) refs.push([[...p, k].join('.'), hex(v)]);
      else if (v && typeof v === 'object' && !Array.isArray(v)) fields(v, [...p, k]);
    }
  };
  fields(entry);
  fields(mapEntry, ['map']);
  const anchors = new Set([entry.partyCountAddr, entry.inBattle?.addr, mapEntry?.curMapAddr, mapEntry?.mapGroupAddr].filter(Boolean).map(hex));
  const rom = new Uint8Array(0x10000);
  let o = 0x150;
  for (const [p, a] of refs) {
    if (skip.some((s) => p === s || p.startsWith(`${s}.`)) || p.startsWith('world.')) continue;
    const n = anchors.has(a) ? anchorTimes : GB_PARTY_FIELDS.includes(p) && p !== 'partyCountAddr' ? 0 : times;
    for (let i = 0; i < n; i++) {
      rom.set([0xfa, (a + delta) & 0xff, (a + delta) >> 8, 0x00], o);
      o += 4;
    }
  }
  return rom;
}

test('gbConfirm: the anchors at one shift, then every address on its own – by the code or by the struct layout', () => {
  const red = TABLE.games.find((g) => g.id === 'red_us');
  const m = MAPS.games.red_us;
  const c = gbConfirm(fakeRom(red, m, 5), red, m);
  assert.equal(c.ok, true);
  assert.equal(c.delta, 5);
  assert.ok(c.score >= 8);
  assert.equal(c.fields.partyCountAddr, 'code');
  // never named in the fake code, fixed by the layout to the party count: count + 1, + 8, + 6 × 44, + 6 × 11
  for (const f of ['partySpeciesAddr', 'partyAddr', 'otNamesAddr', 'nicknamesAddr']) assert.equal(c.fields[f], 'struct', f);
  assert.equal(c.fields['battleEnemy.speciesAddr'], 'code');
  // the English layout itself: delta 0
  assert.equal(gbConfirm(fakeRom(red, m, 0), red, m).delta, 0);
  // too little evidence for the anchors: not confirmed
  assert.deepEqual(gbConfirm(fakeRom(red, m, 5, { anchorTimes: 3 }), red, m).ok, false);
  assert.equal(gbConfirm(new Uint8Array(0x8000), red, m).ok, false);
  assert.equal(gbConfirm(null, red, m).ok, false);
});

test('gbLiveEntry: the entry the live readers use for a Game Boy game, from the ROM\'s own data', () => {
  const red = findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED' });
  const us = { header: { system: 'gb', code: '', title: 'POKEMON RED', region: 1, checksum: 0x91e6 }, vanilla: true };
  assert.equal(gbLiveEntry(red, us, TABLE).entry, red, 'the English cart: the table as it is');
  assert.deepEqual(gbLiveEntry(red, { ...us, header: { ...us.header, region: 0 } }, TABLE), { entry: null, why: 'japan' });
  assert.deepEqual(gbLiveEntry(red, null, TABLE), { entry: null, why: 'romdata' });
  // German Red (the catalog's language): only what its code confirms
  const deHeader = { ...us.header, checksum: 0x4321, lang: 'de' };
  assert.deepEqual(gbLiveEntry(red, { header: deHeader, vanilla: true }, TABLE), { entry: null, why: 'unconfirmed' }, 'no gbCheck: nothing read');
  const m = MAPS.games.red_us;
  const check = gbConfirm(fakeRom(red, m, 5, { skip: ['battleEnemy'] }), red, m);
  const got = gbLiveEntry(red, { header: deHeader, vanilla: true, gbCheck: check }, TABLE).entry;
  assert.equal(got.id, 'red_us~de');
  assert.equal(got.partyCountAddr, `0x${(hex(red.partyCountAddr) + 5).toString(16).toUpperCase()}`);
  assert.equal(got.nicknamesAddr, `0x${(hex(red.nicknamesAddr) + 5).toString(16).toUpperCase()}`);
  assert.equal(got.battleEnemy, null, 'the battle\'s addresses aren\'t confirmed: no battle');
  assert.equal(got.inBattle, null);
  assert.equal(got.wram.confirmed, true);
  assert.ok(got.wram.missing.includes('battleEnemy.speciesAddr'));
  // its place: the English game's maps, shifted with it (the copy of the map header is checked against the ROM's)
  const mp = mapEntryFor(MAPS, got);
  assert.equal(mp.curMapAddr, `0x${(hex(m.curMapAddr) + 5).toString(16).toUpperCase()}`);
  // the team's own addresses not confirmed: nothing read
  const noParty = gbConfirm(fakeRom(red, m, 5, { anchorTimes: 12 }), red, m);
  noParty.fields.partyAddr = null;
  noParty.fields.partySpeciesAddr = null;
  assert.deepEqual(gbLiveEntry(red, { header: deHeader, vanilla: true, gbCheck: noParty }, TABLE), { entry: null, why: 'unconfirmed' });
  // a cart that isn't the English one (Gen 1, unknown checksum): confirmed the same way, keeps the English id
  const odd = gbLiveEntry(red, { header: { ...us.header, checksum: 0x1111 }, vanilla: false, gbCheck: gbConfirm(fakeRom(red, m, 0), red, m) }, TABLE).entry;
  assert.equal(odd.id, 'red_us');
  assert.equal(odd.partyAddr, red.partyAddr);
  // a hack that moved its RAM (Crystal Legacy: 11 bytes): as before – gbWramShift's moved addresses
  const crystal = findEntry(TABLE, { platform: 'gbc', title: 'PM_CRYSTAL', code: 'BYTE' });
  const moved = { '0xDCD7': '0xDCE2' };
  const hack = gbLiveEntry(crystal, { header: { system: 'gbc', code: 'BYTE', title: 'PM_CRYSTAL', region: 1, checksum: 0x5555 }, vanilla: false, wram: { delta: 11, moved } }, TABLE).entry;
  assert.equal(hack.partyCountAddr, '0xDCE2');
  assert.equal(hack.id, 'crystal_us');
  // Gen 3+: untouched
  const em = findEntry(TABLE, { platform: 'gba', code: 'BPEE' });
  assert.equal(gbLiveEntry(em, null, TABLE).entry, em);
});

// #101: the German Yellow ("POKEMON YEL" + APSD, Game Boy Color) found no entry – no live reading at all. It is read like
// the German Red: with the US Yellow's addresses only where its own code confirms them, else not at all (as before).
test('German Yellow (APSD): the US Yellow\'s layout where its code confirms it – by the header alone or with the catalog\'s language', () => {
  const m = MAPS.games.yellow_us;
  for (const lang of [undefined, 'de', 'fr']) {
    const header = { system: 'gbc', code: 'APSD', title: 'POKEMON YEL', region: 1, checksum: 0x1234, ...(lang ? { lang } : {}) };
    const e = findEntry(TABLE, { platform: 'gbc', ...header });
    assert.deepEqual([e.id, e.lang, e.confirm], ['yellow_us~de', 'de', 'lang'], `the code says German (catalog: ${lang})`);
    assert.deepEqual(gbLiveEntry(e, { header, vanilla: true }, TABLE), { entry: null, why: 'unconfirmed' }, 'no gbCheck: nothing read');
    assert.deepEqual(gbLiveEntry(e, { header, vanilla: true, gbCheck: gbConfirm(new Uint8Array(0x10000), e, m) }, TABLE), { entry: null, why: 'unconfirmed' }, 'code that doesn\'t name them');
    const got = gbLiveEntry(e, { header, vanilla: true, gbCheck: gbConfirm(fakeRom(e, m, 0), e, m) }, TABLE).entry;
    assert.equal(got.id, 'yellow_us~de');
    assert.equal(got.partyCountAddr, TABLE.games.find((g) => g.id === 'yellow_us').partyCountAddr);
    assert.equal(got.wram.confirmed, true);
    assert.deepEqual(cheatsFor(got), [], 'no cheats: its bag isn\'t known');
  }
});

test('no cheats in a Game Boy cart of another language or one that isn\'t the English: its bag isn\'t known', () => {
  const red = findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED' });
  assert.equal(bagLayoutKey(red), 'gb:red_us');
  assert.equal(bagLayoutKey({ ...red, id: 'red_us~de', lang: 'de', confirm: 'lang' }), '');
  assert.equal(bagLayoutKey({ ...red, confirm: 'rom' }), '');
  assert.deepEqual(cheatsFor({ ...red, id: 'red_us~de', lang: 'de', confirm: 'lang' }), []);
  // (a DS game of another language keeps its own rules – the bag found from the party)
  assert.equal(bagLayoutKey(findEntry(TABLE, { platform: 'nds', code: 'IPKD' })), 'ds:hgss~lang');
});

// ---- confidence per feature -------------------------------------------------------------------------------------------

const gbRom = (o = {}) => ({ header: { system: 'gb', code: '', title: 'POKEMON RED', region: 1, checksum: 0x91e6 }, vanilla: true, types: { species: { 1: ['grass', 'poison'] }, chart: {} }, data: null, caps: null, ...o });

test('featureConfidence: checked where it was seen in this very game, recognised elsewhere, off with a reason', () => {
  assert.deepEqual(LEVELS, ['verified', 'derived', 'table', 'unsure', 'off']);
  const red = featureConfidence(gbRom(), TABLE, { verified: VERIFIED, curatedCaps: true });
  assert.deepEqual(Object.keys(red), FEATURES);
  for (const k of ['party', 'location', 'battle', 'catch', 'types', 'caps']) assert.equal(red[k].level, 'verified', k);
  assert.deepEqual(red.items, { level: 'off', why: 'gen' }, 'Gen 1 holds no items');
  assert.equal(red.moves.level, 'table', 'moves weren\'t part of the checks: recognised');
  // Blue: the same memory table, never played in the matrix – recognised; its types read from the ROM: derived
  const blue = featureConfidence(gbRom({ header: { system: 'gb', code: '', title: 'POKEMON BLUE', region: 1, checksum: 0x9d0a } }), TABLE, { verified: VERIFIED, curatedCaps: true });
  assert.equal(blue.party.level, 'table');
  assert.equal(blue.types.level, 'derived');
  // without verified.json nothing is "checked"
  assert.equal(featureConfidence(gbRom(), TABLE, { curatedCaps: true }).party.level, 'table');
  // a modified ROM isn't "checked" by the retail game's run – unless it's the catalog hack that was
  assert.equal(featureConfidence(gbRom({ vanilla: false }), TABLE, { verified: VERIFIED }).party.level, 'table');
  const legacy = featureConfidence({ header: { system: 'gbc', code: 'BYTE', title: 'PM_CRYSTAL', region: 1, checksum: 0x5555 }, vanilla: false, wram: { delta: 11, moved: { '0xDCD7': '0xDCE2' } }, types: { species: { 1: ['grass'] } } }, TABLE, { verified: VERIFIED, hackId: 'crystal-legacy' });
  assert.equal(legacy.party.level, 'verified');
  assert.equal(legacy.catch.level, 'derived', 'its moved RAM was found by its code – and catches weren\'t seen');
  assert.equal(legacy.caps.level, 'off');
  // souldew's own randomizer keeps the memory layout: a randomized Red is checked where Red is
  assert.equal(featureConfidence(gbRom({ vanilla: false }), TABLE, { verified: VERIFIED, randomized: true }).party.level, 'verified');
  // German Red: recognised only with what its code confirms – off when nothing is
  const deHeader = { system: 'gb', code: '', title: 'POKEMON RED', region: 1, checksum: 0x4321, lang: 'de' };
  const offDe = featureConfidence({ header: deHeader, vanilla: true, types: null }, TABLE, { verified: VERIFIED });
  assert.ok(FEATURES.every((k) => offDe[k].level === 'off' && offDe[k].why === 'unconfirmed'));
  const red0 = TABLE.games.find((g) => g.id === 'red_us');
  const gbCheck = gbConfirm(fakeRom(red0, MAPS.games.red_us, 0, { skip: ['battleEnemy'] }), red0, MAPS.games.red_us);
  const de = featureConfidence({ header: deHeader, vanilla: true, gbCheck, types: null }, TABLE, { verified: VERIFIED, curatedCaps: true });
  assert.equal(de.party.level, 'derived', 'never "checked": the English game was played');
  assert.equal(de.battle.level, 'off');
  // a Japanese cart: off
  assert.ok(Object.values(featureConfidence(gbRom({ header: { ...gbRom().header, region: 0 } }), TABLE, { verified: VERIFIED })).every((c) => c.level === 'off' && c.why === 'japan'));
  // Gen 3: firered_eu stands for four languages – only the German cart was played
  const fr3 = (code) => featureConfidence({ header: { system: 'gba', code, title: 'POKEMON FIRE' }, vanilla: true, data: { gen: 3 }, types: { species: { 1: [] }, chart: {} }, caps: { caps: [1] } }, TABLE, { verified: VERIFIED });
  assert.equal(fr3('BPRD').party.level, 'verified');
  assert.equal(fr3('BPRF').party.level, 'table');
  assert.equal(fr3('BPRF').location.level, 'derived', 'the place names from the ROM');
  assert.equal(fr3('BPEF').party.level, 'table', 'French Emerald: emerald_eu, never played in French');
  assert.equal(fr3('BPEF').location.level, 'derived');
  assert.deepEqual(fr3('BPEJ').party, { level: 'off', why: 'noEntry' });
  // DS: another language found by the party search – derived, never checked
  const hg = (code) => featureConfidence({ header: { system: 'nds', code, title: 'POKEMON HG' }, vanilla: true, data: { gen: 4 }, types: null, caps: null }, TABLE, { verified: VERIFIED, curatedCaps: true });
  assert.equal(hg('IPKE').party.level, 'verified');
  assert.equal(hg('IPKE').battle.level, 'table', 'only team and place were seen in HeartGold');
  assert.equal(hg('IPKD').party.level, 'derived');
  // 3DS: the played cart by its product code (Ultra Sun, not Ultra Moon)
  const ctr = (code) => featureConfidence({ header: { system: '3ds', code, title: '', titleId: null }, vanilla: null, data: { gen: 7 }, types: null }, TABLE, { verified: VERIFIED });
  assert.equal(ctr('A2AA').party.level, 'verified');
  assert.equal(ctr('A2BA').party.level, 'table');
  // the old romFeatures answer is unchanged in shape
  assert.deepEqual(Object.keys(romFeatures(gbRom(), TABLE)), FEATURES);
});

test('sessionConfidence and shownAs: the self-check makes a feature unsure, a reader\'s refusal off', () => {
  const base = featureConfidence(gbRom(), TABLE, { verified: VERIFIED, curatedCaps: true });
  const s = sessionConfidence(base, { party: 'yes', battle: 'no' }, { status: { party: 'unsure' }, why: { party: 'stats' } });
  assert.deepEqual(s.party, { level: 'unsure', why: 'stats' });
  assert.deepEqual(s.battle, { level: 'off', why: 'live' });
  assert.deepEqual(s.items, base.items);
  assert.equal(sessionConfidence(null), null);
  assert.deepEqual(['verified', 'derived', 'table', 'unsure', 'off'].map(shownAs), ['checked', 'recognised', 'recognised', 'unsure', 'off']);
});

test('verified.json is what docs/TESTED_GAMES.md says – generated, every id known', () => {
  const md = readFileSync(new URL('../docs/TESTED_GAMES.md', import.meta.url), 'utf8');
  assert.deepEqual(buildVerified(md), VERIFIED, 'run node scripts/build-verified.mjs');
  const ids = new Set(TABLE.games.map((g) => g.id));
  for (const id of Object.keys(VERIFIED.games)) assert.ok(ids.has(id), id);
  const hacks = new Set(CATALOG.hacks.map((h) => h.id));
  for (const id of Object.keys(VERIFIED.hacks)) assert.ok(hacks.has(id), id);
  for (const v of [...Object.values(VERIFIED.games), ...Object.values(VERIFIED.hacks)]) {
    assert.ok(v.features.length && v.features.every((f) => FEATURES.includes(f)));
    assert.ok(v.sources.length);
  }
  // only what was run: Diamond, SoulSilver, LeafGreen (English) and the Gen 3 carts in French aren't in it
  for (const id of ['diamond_us', 'soulsilver_us', 'leafgreen_us', 'yellow_us', 'blue_us', 'gold_us']) assert.equal(VERIFIED.games[id], undefined, id);
  assert.deepEqual(VERIFIED.games.firered_eu.codes, ['BPRD']);
  // a matrix row the script doesn't know fails loudly
  assert.throws(() => buildVerified(md.replace('| Red | ✅ |', '| Mystery | ✅ |')), /Mystery/);
});

test('curated caps: the catalog\'s Korean and European releases too (routes.mjs gymCapsFamily)', () => {
  assert.equal(gymCapsFamily('pokemon-black-kr'), 'bw');
  assert.equal(gymCapsFamily('pokemon-white-2-kr'), 'b2w2');
  assert.equal(gymCapsFamily('pokemon-black-2-jp'), 'b2w2');
  assert.equal(gymCapsFamily('pokemon-diamond-eu'), null, 'Diamond has no curated list');
  assert.equal(gymCapsFamily('pokemon-red-de'), 'rb');
});
