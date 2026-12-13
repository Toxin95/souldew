// Game Boy ROM hacks built from the pret disassemblies (Crystal Legacy, Polished Crystal, Shin Pokémon …) may add
// variables to WRAM and so move everything after them: Crystal Legacy keeps the whole WRAMX bank 11 bytes further on
// (the party at 0xDCE2 instead of 0xDCD7). Reading such a hack with the retail addresses finds nothing – or the wrong
// bytes. Where a variable lives can be read from the ROM itself: the game's code loads it by its address
// (ld a,[nn] / ld [nn],a / ld hl,nn …), and a hack's code names the moved address as often as the retail game names the
// original one. So the shift is the one that the code's references agree on for the most-used variables (the party
// count, the battle mode, the current map), and each address of the memory table follows it where the code agrees.
import { findEntry } from './parse.mjs';

// opcodes followed by a 16-bit address: ld a,[nn] · ld [nn],a · ld hl,nn · ld de,nn · ld bc,nn
const OPS = new Set([0xfa, 0xea, 0x21, 0x11, 0x01]);
const hex = (v) => (typeof v === 'string' ? parseInt(v, 16) : Number(v));
const isWram = (a) => a >= 0xc000 && a < 0xe000;

/** How often the code names each WRAM address: Uint16Array(0x2000) indexed by addr − 0xC000. */
export function wramRefs(rom) {
  const n = new Uint16Array(0x2000);
  for (let i = 0; i + 2 < rom.length; i++) {
    if (!OPS.has(rom[i])) continue;
    const a = rom[i + 1] | (rom[i + 2] << 8);
    if (isWram(a) && n[a - 0xc000] < 0xffff) n[a - 0xc000]++;
  }
  return n;
}

/** Every WRAM address field of a memory-table entry (and its maps.json entry): [path, address]. */
function addressFields(obj, path = [], out = []) {
  for (const [k, v] of Object.entries(obj || {})) {
    if (k === 'match' || k === 'memory' || k === 'sources' || k === 'source') continue;
    if (typeof v === 'string' && /^0x[0-9a-f]{4}$/i.test(v) && /addr$/i.test(k) && isWram(hex(v))) out.push([[...path, k], hex(v)]);
    else if (v && typeof v === 'object' && !Array.isArray(v)) addressFields(v, [...path, k], out);
  }
  return out;
}

/**
 * The WRAM shift of a GB/GBC ROM against a memory-table entry: { delta, moved: { '0xDCD7': '0xDCE2', … } } – or null
 * when the code uses the retail addresses (or doesn't say). `entry` = addresses.json entry, `mapEntry` = its maps.json
 * entry (the current map's addresses), both optional parts of one picture. Never throws.
 */
export function gbWramShift(rom, entry, mapEntry = null, { range = 0x80 } = {}) {
  try {
    if (!rom || !entry || entry.gen > 2) return null;
    const refs = wramRefs(rom);
    const count = (a) => (isWram(a) ? refs[a - 0xc000] : 0);
    // the anchors: variables every Pokémon game reads in hundreds of places
    const anchors = [entry.partyCountAddr, entry.inBattle?.addr, mapEntry?.mapGroupAddr, mapEntry?.curMapAddr].filter(Boolean).map(hex);
    if (!anchors.length) return null;
    // a shift counts when it fits every anchor at once (a single busy address nearby proves nothing): the score is the
    // least-named anchor at that shift
    const score = (d) => Math.min(...anchors.map((a) => count(a + d)));
    let best = { delta: 0, score: score(0) };
    for (let d = -range; d <= range; d++) {
      const sc = score(d);
      if (d && sc > best.score && anchors.every((a) => count(a + d) > count(a))) best = { delta: d, score: sc };
    }
    // clear evidence only: every anchor is named often at the new place and far more often than at the retail one
    if (!best.delta || best.score < 8 || best.score < score(0) * 4) return null;
    const d = best.delta;
    const fields = [...addressFields(entry), ...addressFields(mapEntry || {})];
    const moved = {};
    // an anchor's 4 KB bank moved: its other variables are taken along (their neighbours may be busier, so counts
    // alone would mislead) – unless the code never names the new place but often the old one. Elsewhere only clear
    // evidence moves an address.
    const banks = new Set(anchors.map((a) => a >> 12));
    for (const [, a] of fields) {
      const here = count(a);
      const there = count(a + d);
      const move = banks.has(a >> 12) ? !(here >= 5 && there === 0) : there >= 5 && there > 2 * here;
      if (move) moved[`0x${a.toString(16).toUpperCase()}`] = `0x${(a + d).toString(16).toUpperCase()}`;
    }
    return { delta: d, moved };
  } catch {
    return null;
  }
}

/** A copy of a memory-table (or maps.json) entry with the moved addresses of gbWramShift() put in. */
export function shiftEntry(entry, shift) {
  if (!entry || !shift?.moved) return entry;
  const walk = (o) => {
    if (Array.isArray(o)) return o.map(walk);
    if (!o || typeof o !== 'object') return o;
    const out = {};
    for (const [k, v] of Object.entries(o)) {
      const key = typeof v === 'string' ? `0x${v.replace(/^0x/i, '').toUpperCase()}` : null;
      out[k] = key && /addr$/i.test(k) && shift.moved[key] ? shift.moved[key] : walk(v);
    }
    return out;
  };
  return walk(entry);
}

// ---- other languages: every address confirmed by the ROM's own code -------------------------------------------------
// A Game Boy cart says little about its language: the German Red is "POKEMON RED" like the English one, only Gold,
// Silver and Crystal name it in their manufacturer code (AAUD …). The European versions keep the English struct layout
// (names of 11 bytes – the Japanese of 6, which is why a Japanese cart is never read with an English entry: findEntry),
// but whether their variables sit where the English ones do only their code can say. gbConfirm asks it: the anchors
// (the party count, the battle mode, the current map) must be named often at one shift – the same one –, and then every
// address of the entry on its own: named by the code at the shifted place, or fixed by the struct layout to an address
// that is (the party's species list right after its count …). What the code doesn't confirm isn't read.

/** Code references that confirm an address on its own (the English games name each of their variables 2–200 times). */
const CONFIRM_REFS = 2;
/** The least-named anchor at the chosen shift: as gbWramShift's evidence for a moved bank. */
const ANCHOR_REFS = 8;

/** Address fields whose place the struct layout ties to another field's: [field, base field, distance(entry)]. */
const STRUCT_TIES = [
  ['partySpeciesAddr', 'partyCountAddr', () => 1],
  ['partyAddr', 'partyCountAddr', () => 8], // (count, six species, 0xFF)
  ['otNamesAddr', 'partyAddr', (e) => 6 * (e.structSize || 0)],
  ['nicknamesAddr', 'otNamesAddr', (e) => 6 * (e.nameLength || 0)],
  ['box.speciesAddr', 'box.countAddr', () => 1],
  ['box.monsAddr', 'box.countAddr', () => 22], // (count, 20 species, 0xFF)
  ['box.otNamesAddr', 'box.monsAddr', (e) => 20 * (e.box?.structSize || 33)],
  ['box.nicknamesAddr', 'box.otNamesAddr', (e) => 20 * (e.nameLength || 0)],
];

/** The fields the team can't be read without. */
export const GB_PARTY_FIELDS = ['partyCountAddr', 'partySpeciesAddr', 'partyAddr', 'otNamesAddr', 'nicknamesAddr'];

/**
 * Does a Game Boy ROM's code agree with a memory-table entry (and its maps.json entry)? → { ok, delta, score, fields:
 * { 'partyAddr': 'code' | 'struct' | null, … }, why? } – `ok` when the anchors are named at least ANCHOR_REFS times each
 * at one shift (0 included), `fields` how each address of the entry is confirmed there (null: not at all). Never throws.
 */
export function gbConfirm(rom, entry, mapEntry = null, { range = 0x80 } = {}) {
  try {
    if (!rom || !entry || entry.gen > 2) return { ok: false, why: 'entry' };
    const refs = wramRefs(rom);
    const count = (a) => (isWram(a) ? refs[a - 0xc000] : 0);
    const anchors = [entry.partyCountAddr, entry.inBattle?.addr, mapEntry?.mapGroupAddr, mapEntry?.curMapAddr].filter(Boolean).map(hex);
    if (!anchors.length) return { ok: false, why: 'anchors' };
    const score = (d) => Math.min(...anchors.map((a) => count(a + d)));
    let best = { delta: 0, score: score(0) };
    for (let d = -range; d <= range; d++) {
      const sc = score(d);
      if (sc > best.score) best = { delta: d, score: sc };
    }
    if (best.score < ANCHOR_REFS) return { ok: false, why: 'anchors', delta: best.delta, score: best.score };
    const d = best.delta;
    const all = [...addressFields(entry), ...addressFields(mapEntry || {}).map(([p, a]) => [['map', ...p], a])];
    const at = new Map(all.map(([p, a]) => [p.join('.'), a]));
    const fields = {};
    for (const [p, a] of all) fields[p.join('.')] = count(a + d) >= CONFIRM_REFS ? 'code' : null;
    // the struct layout: an address at its fixed distance from a confirmed one is confirmed with it (in the order above)
    for (const [f, base, dist] of STRUCT_TIES) {
      if (!at.has(f) || !at.has(base) || fields[f]) continue;
      if (fields[base] && at.get(f) - at.get(base) === dist(entry)) fields[f] = 'struct';
    }
    return { ok: true, delta: d, score: best.score, fields, addrs: Object.fromEntries(at) };
  } catch {
    return { ok: false, why: 'error' };
  }
}

/** A copy of `entry` with the addresses gbConfirm found moved by its shift; `why` lists what isn't confirmed. */
function confirmedEntry(entry, check) {
  const d = check.delta || 0;
  const miss = Object.entries(check.fields).filter(([p, v]) => !v && !p.startsWith('map.')).map(([p]) => p);
  if (GB_PARTY_FIELDS.some((f) => miss.includes(f))) return { entry: null, why: 'party', missing: miss };
  const moved = {};
  for (const [p, v] of Object.entries(check.fields)) {
    const n = check.addrs?.[p];
    if (v && d && Number.isInteger(n) && isWram(n)) moved[`0x${n.toString(16).toUpperCase()}`] = `0x${(n + d).toString(16).toUpperCase()}`;
  }
  const out = d ? shiftEntry(entry, { moved }) : { ...entry };
  // what the code doesn't confirm is left out: the battle (both its blocks are needed – parse.mjs battleGB), the badges,
  // the PC box
  const gone = (pre) => miss.some((p) => p === pre || p.startsWith(`${pre}.`));
  if (gone('battleEnemy') || gone('inBattle')) Object.assign(out, { battleEnemy: null, inBattle: null, liveBattleHp: null });
  else if (gone('liveBattleHp')) out.liveBattleHp = null;
  if (gone('badges')) out.badges = null;
  if (gone('box')) out.box = null;
  out.wram = { delta: d, moved, confirmed: true, missing: miss };
  return { entry: out, why: null, missing: miss };
}

/**
 * The entry the live readers use for a Game Boy game, from the ROM's own data (server/lib/romloc.mjs romData: `header`
 * with the cart's region, global checksum and – for a catalog ROM – language; `vanilla`; `wram` a hack's shift; `gbCheck`
 * gbConfirm's answer). `entry` = what findEntry found from what the page knew, `table` = addresses.json (the entry is
 * looked up again with the whole header). → { entry, why }: entry null when nothing may be read – `why` 'romdata' (the
 * ROM's data isn't there), 'japan', 'unknown' (no entry), 'unconfirmed' (another language whose code doesn't confirm the
 * team's addresses). Gen 3+ entries come back as they are.
 */
export function gbLiveEntry(entry, own, table = null) {
  if (!entry || entry.gen > 2) return { entry, why: null };
  const h = own?.header;
  if (!h?.system) return { entry: null, why: 'romdata' };
  const e = table ? findEntry(table, { platform: h.system, code: h.code, title: h.title, region: h.region, checksum: h.checksum, lang: h.lang }) : entry;
  if (!e) return { entry: null, why: h.region === 0 || h.lang === 'jp' ? 'japan' : 'unknown' };
  // another language (`confirm` – findEntry) or a cart that isn't the English one: only what its code confirms
  if (e.confirm) {
    const c = own.gbCheck;
    if (!c?.ok || !c.fields) return { entry: null, why: 'unconfirmed' };
    const r = confirmedEntry(e, c);
    return r.entry ? { entry: r.entry, why: null } : { entry: null, why: 'unconfirmed' };
  }
  // a hack that moved its RAM (gbWramShift – Crystal Legacy): as before
  const wram = own.vanilla ? null : own.wram;
  return { entry: wram ? { ...shiftEntry(e, wram), wram } : e, why: null };
}
