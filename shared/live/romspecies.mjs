// Which Pokémon a GBA game's species numbers stand for – read from the ROM's own species-name table, so a ROM hack
// that put other Pokémon into the slots (Light Platinum: Venipede where Weedle was, Turtwig in the unused slots
// 252–276) is shown as what the game shows, not as the vanilla Pokémon of that number. Gen 1/2 and the DS games keep
// the National Dex numbers in their structs (hacks of them add no new numbers we could misread); Gen 3 stores an
// internal index, which only the vanilla table (shared/data/gen3_index_to_dex.json) knew so far.
//
// Expanded engines (Complete FireRed Upgrade – Unbound, Radical Red –, pokeemerald-expansion and builds like Run & Bun)
// carry 900–1500 species in a table of their own order. They are reported as `engine: 'expanded'` (mapped by name):
// their RAM layout isn't the vanilla one either, so the live reader finds the party by searching for it and the map
// through SaveBlock1 (shared/live/parse.mjs, location.mjs, web/views/play.mjs) – or says the hack isn't supported.

import { hasMega, megaXY, hasAlola, formTypes } from '../forms.mjs';
import { byteTable } from './charmap.mjs';
import { listNdsFiles, ndsFile, parseNarc } from '../nds.mjs';
import { gen5Messages } from './romloc.mjs';
import { baseCodeOf } from '../hackprofiles.mjs';

/** Gen 3 text → string (null when a byte isn't a character of the table). */
function decode(rom, o, n, table) {
  const tb = byteTable(table);
  let s = '';
  for (let k = 0; k < n; k++) {
    const c = rom[o + k];
    if (c === 0xff) return s;
    const ch = tb[c];
    if (ch === undefined || ch.length !== 1) return null;
    s += ch;
  }
  return s;
}

// a species name: letters first, then letters, digits and the few signs names use ("Mr. Mime", "Ho-Oh", "Nidoran♀",
// "Type: Null"; Complete FireRed Upgrade's Unown forms "Unown !" / "UNOWN?")
const NAME = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 .'’\-♂♀:!?]*$/;
// (the unused slots 252–276 of the retail games are named "?")
const okName = (s) => s !== null && s.length >= 1 && s.length <= 12 && (/^\?+$/.test(s) || (s.length >= 2 && NAME.test(s) && s.trim() === s && !/\s{2}/.test(s)));

/**
 * The species-name table of a GBA Pokémon ROM: entry 0 is "??????????" (ten '?' and the terminator), then one name per
 * species, `stride` bytes each (11 in the retail games). → { offset, stride, names } or null.
 * Complete FireRed Upgrade hacks start their own, longer table with a shorter row of '?' (Unbound "??????", Radical Red
 * a single "?") and leave the retail one in the ROM (Radical Red even renamed its Pokémon there): of all tables found,
 * the one with the most names is the game's.
 */
export function gen3SpeciesNames(rom, charset) {
  const table = charset?.table || charset || {};
  const q = Object.entries(table).find(([, v]) => v === '?')?.[0];
  if (!q) return null;
  const Q = parseInt(q, 16);
  let best = null;
  for (let o = 0; o + 0x40 < rom.length; o++) {
    if (rom[o] !== Q) continue;
    let k = 1;
    while (k < 10 && rom[o + k] === Q) k++;
    if (rom[o + k] !== 0xff) {
      o += k - 1;
      continue;
    }
    let found = null;
    for (const stride of [11, 12, 13]) {
      const names = [];
      for (let i = 1; o + (i + 1) * stride <= rom.length; i++) {
        const s = decode(rom, o + i * stride, stride, table);
        if (!okName(s)) break;
        // a second table right behind this one (Pokémon Quetzal keeps another copy of its 1,528 names there): its
        // "??????????" head ends this one – its Pokémon would be read as species the game doesn't have
        if (names.length > 1 && s === '??????????' && decode(rom, o + (i + 1) * stride, stride, table) === names[0]) break;
        names.push(s);
      }
      if (names.length >= 380 && (!found || names.length > found.names.length - 1)) found = { offset: o, stride, names: ['', ...names] };
    }
    // (the gSpeciesInfo layout starts with the retail "??????????" only)
    if (!found && k === 10) found = speciesInfoNames(rom, o, table);
    if (found && (!best || found.names.length > best.names.length)) best = found;
    // (past a table found: its "?" placeholder slots would start shorter copies of it)
    o = found ? found.offset + found.names.length * found.stride - 1 : o + k - 1;
  }
  return best;
}

/**
 * Newer pokeemerald-expansion builds (Too Many Types 2) have no name table: each species' name is a 13-byte field of
 * its entry in gSpeciesInfo, a struct of a few hundred bytes (0x104 in Too Many Types 2). The entry of "??????????"
 * (SPECIES_NONE) starts the field, the stride is where Bulbasaur's name follows. Species the build left out are
 * zeroed – an empty name (no Pokémon) – and the table ends at the first entry that is neither, or where a second
 * array of the same struct starts again with the first species. → { offset, stride, names } or null.
 *
 * A build can leave out whole generations (P_GEN_9_POKEMON off: 120 zeroed entries after Pecharunt's place) or its
 * Megas – while every alternate form (the Megas, Primal Kyogre, the regional forms …) is numbered after the National
 * Dex. A run of blanks therefore doesn't end the table as long as names follow it (MAX_GAP); it used to end after 16,
 * and every form behind such a gap had no species: a caught Mega or Alolan form was no Pokémon to the live reader.
 */
const MAX_GAP = 640; // (the Gen 6–9 Pokémon, 380 of them, and a few left-out forms)
function speciesInfoNames(rom, o, table) {
  const field = (p) => {
    if (p + 13 > rom.length) return null;
    let blank = true;
    for (let k = 0; k < 13; k++) if (rom[p + k] !== 0) blank = false;
    if (blank) return '';
    const s = decode(rom, p, 13, table);
    return okName(s) && !/^\?+$/.test(s) ? s : null;
  };
  for (let stride = 14; stride <= 0x400; stride++) {
    if (!field(o + stride) || !field(o + 2 * stride) || !field(o + 3 * stride)) continue;
    const names = [''];
    let blanks = 0;
    for (let i = 1; ; i++) {
      const s = field(o + i * stride);
      if (s === null) break;
      if (i > 2 && s && s === names[1] && field(o + (i + 1) * stride) === names[2]) break; // a second array
      blanks = s ? 0 : blanks + 1;
      if (blanks > MAX_GAP) break;
      names.push(s);
    }
    while (names.length > 1 && !names[names.length - 1]) names.pop();
    if (names.length > 380) return { offset: o, stride, names };
  }
  return null;
}

/** Name → comparable key: "Farfetch’d" = "FARFETCH'D" = "FARFETCHD", "Nidoran♀" = "NIDORANF". */
export const nameKey = (s) => String(s || '').toUpperCase().replace(/♀/g, 'F').replace(/♂/g, 'M').normalize('NFD').replace(/[^A-Z0-9]/g, '');

/**
 * internal index → National Dex number for a Gen 3 ROM. `names` = gen3SpeciesNames().names, `vanilla` = the retail
 * index table (gen3_index_to_dex.json map), `dexNames` = English species names by National Dex number, `otherNames` =
 * the same lists in the other languages the games came out in (German, French, Spanish, Italian: a German ROM calls
 * Charmander "GLUMANDA"). A slot whose name is the vanilla Pokémon's – in any of these languages – keeps the vanilla
 * number; any other name is looked up by name (English first); a name no Pokémon has (a fakémon) is listed in
 * `unknown`, never mapped to a real one. → { map, unknown, changed, forms? } (`forms`: a named form – see formWord)
 */
export function gen3SpeciesMap(names, vanilla, dexNames, otherNames = []) {
  const byKey = new Map();
  for (const list of [dexNames, ...otherNames]) {
    (list || []).forEach((n, id) => {
      if (n && id && !byKey.has(nameKey(n))) byKey.set(nameKey(n), id);
    });
  }
  const isVanilla = (v, key) => [dexNames, ...otherNames].some((list) => list?.[v] && nameKey(list[v]) === key);
  // A name that fills the game's 10 letters may be a shortened longer one (Run & Bun: "Corvknight", "Flechinder",
  // "Crabminabl"): the one longer Pokémon name that has its letters in that order and starts the same is it.
  const longer = [...byKey.entries()].filter(([k]) => k.length > 10);
  const inOrder = (short, long) => {
    let j = 0;
    for (let k = 0; k < long.length && j < short.length; k++) if (long[k] === short[j]) j++;
    return j === short.length;
  };
  const abbreviated = (key) => {
    if (key.length < 10) return 0;
    // (one Pokémon, in whichever language: Radical Red's "Poltegeist" fits the English and the French name alike)
    const hits = new Set(longer.filter(([k]) => k[0] === key[0] && k.length > key.length && inOrder(key, k)).map(([, id]) => id));
    return hits.size === 1 ? [...hits][0] : 0;
  };
  // Complete FireRed Upgrade names Unown's forms ("Unown B", Radical Red "UNOWNB"): they are Unown
  const unown = byKey.get('UNOWN');
  const form = (key) => (unown && /^UNOWN[A-Z]$/.test(key) ? unown : 0);
  // The engines name an alternate form like its species ("Charizard" for both Megas – mapped above). A hack that names
  // it with the form in front or behind ("Mega Lucario", "MegaChariz", "Alolan Vulpix"; "Vulpix-A" isn't one) is
  // that species too, the form kept: { id, form } (Mega X 1 / Y 2 – which one the base stats tell when the name doesn’t –, every other Mega, Primal and Alolan form 1 –
  // shared/forms.mjs; Galar, Hisui and Paldea forms are only their species)
  const FORM_WORD = /^(MEGA|PRIMAL|ALOLAN?|GALAR(?:IAN)?|HISUI(?:AN)?|PALDEAN?)(.+)$|^(.+?)(MEGA[XY]?|PRIMAL|ALOLAN?|GALAR(?:IAN)?|HISUI(?:AN)?|PALDEAN?)$/;
  const formWord = (key) => {
    const m = FORM_WORD.exec(key);
    const word = m && (m[1] || m[4]);
    let rest = m && (m[2] || m[3]);
    if (!rest) return null;
    let xy = 0;
    if (m[1] === 'MEGA' && /^.{4,}[XY]$/.test(rest) && !byKey.has(rest)) {
      xy = rest.endsWith('X') ? 1 : 2;
      rest = rest.slice(0, -1);
    }
    if (m[4]?.length === 5) xy = m[4].endsWith('X') ? 1 : 2; // ("…MEGAX")
    if (rest.length < 4) return null;
    // (a name that fills the game's field may be shortened, as above: "MegaChariz")
    const hits = byKey.has(rest) ? new Set([byKey.get(rest)]) : key.length >= 10 && rest.length >= 5
      ? new Set([...byKey.entries()].filter(([k]) => k[0] === rest[0] && k.length > rest.length && inOrder(rest, k)).map(([, v]) => v)) : new Set();
    if (hits.size !== 1) return null;
    const id = [...hits][0];
    const w = word.replace(/[XY]$/, '').replace(/(IAN|AN)$/, '');
    const f = w === 'MEGA' ? (megaXY(id) ? xy : hasMega(id) ? 1 : 0) : w === 'PRIMAL' ? (hasMega(id) ? 1 : 0) : w === 'ALOL' || w === 'ALOLA' ? 1 : 0;
    return { id, form: f };
  };
  const map = [0];
  const unknown = {};
  const forms = {};
  let changed = 0;
  for (let i = 1; i < names.length; i++) {
    const v = vanilla[i] || 0;
    const key = nameKey(names[i]);
    if (v && isVanilla(v, key)) {
      map[i] = v;
      continue;
    }
    // "?" placeholder slots (252–276 in the retail games) are no Pokémon
    if (!key) {
      map[i] = 0;
      continue;
    }
    let id = byKey.get(key) || abbreviated(key) || form(key) || 0;
    if (!id) {
      const f = formWord(key);
      if (f) {
        id = f.id;
        if (f.form) forms[i] = f.form;
      }
    }
    map[i] = id;
    if (!id) unknown[i] = names[i];
    if (id !== v) changed++;
  }
  return { map, unknown, changed, ...(Object.keys(forms).length ? { forms } : {}) };
}

/**
 * Species data of a ROM for the live reader: Gen 3 only (see the top). `opts` = { gen3Charset, gen3Index (the
 * vanilla map), dexNames, dexNamesOther (gen3SpeciesMap otherNames) }. → { gen: 3, engine: 'vanilla' | 'expanded', count, changed, map?, unknown?, source } or
 * null (not a GBA Pokémon ROM, or no species table found). `map` is left out when nothing differs from vanilla.
 * Never throws.
 */
export function romSpecies(rom, opts = {}) {
  try {
    if (!rom || rom.length < 0x200 || rom[0xb2] !== 0x96 || rom[3] !== 0xea) return null;
    const t = gen3SpeciesNames(rom, opts.gen3Charset);
    if (!t) return null;
    // the retail games have 412 entries (411 species + "??????????"); an engine with hundreds more is an expanded one
    const engine = t.names.length > 450 || t.stride !== 11 ? 'expanded' : 'vanilla';
    const source = { names: t.offset, stride: t.stride };
    // an expanded engine numbers its species its own way (Run & Bun: National Dex order, forms after them) – mapped by
    // name alone; a form ("Zigzagoon" from Galar) is its species
    const m = gen3SpeciesMap(t.names, engine === 'expanded' ? [] : opts.gen3Index || [], opts.dexNames || [], opts.dexNamesOther || []);
    const out = { gen: 3, engine, count: t.names.length - 1, changed: m.changed, source };
    if (m.changed) Object.assign(out, { map: m.map, unknown: m.unknown });
    if (m.forms) out.forms = m.forms;
    return out;
  } catch {
    return null;
  }
}

/**
 * Species data of a Gen 5 ROM (Black, White, Black 2, White 2 – and a hack with a game code of its own that is one of
 * them: shared/hackprofiles.mjs). The retail games keep the National Dex number in the Pokémon's data, 1–649; a hack
 * that added the later Pokémon (Boundless Black 2: 1,025 of them, 710–1085 in an order of its own) numbers those its own
 * way – read here by the names in the ROM's species text, never by number. The text bank is the one in a/0/0/2 whose
 * names 1–649 are the National Dex's (Black 2: bank 90 – 687 entries, the ones after 649 Egg, Bad Egg and placeholders).
 * `opts` = { dexNames, dexNamesOther } as for romSpecies. → { gen: 5, engine: 'vanilla' | 'expanded', count, changed,
 * map?, unknown?, source } (`map` only when a number past 649 names a Pokémon) or null. Never throws.
 */
export function gen5Species(rom, opts = {}) {
  try {
    if (!rom || rom.length < 0x200) return null;
    const code = baseCodeOf(String.fromCharCode(...rom.subarray(0x0c, 0x10))).slice(0, 3);
    if (!/^IR[ABDE]$/.test(code)) return null;
    const dex = opts.dexNames || [];
    if (dex.length < 650) return null;
    const files = listNdsFiles(rom);
    const narc = ndsFile(rom, 'a/0/0/2', files);
    if (!narc) return null;
    const banks = parseNarc(narc);
    const lists = [dex, ...(opts.dexNamesOther || [])];
    const isDex = (i, n) => lists.some((l) => l?.[i] && nameKey(l[i]) === nameKey(n));
    for (let b = 0; b < banks.length; b++) {
      // (the games' text writes ♀ and ♂ as the private characters U+246E / U+246D – shown here as ⑮ / ⑭)
      const names = gen5Messages(banks[b]).map((n) => n.replace(/\u246e/g, '♀').replace(/\u246d/g, '♂'));
      if (names.length < 650) continue;
      let same = 0;
      for (let i = 1; i <= 649; i++) if (isDex(i, names[i])) same++;
      // (fail closed: a bank that isn't the species names – or a hack that renamed most of them – maps nothing)
      if (same < 640) continue;
      while (names.length > 650 && !names[names.length - 1]) names.pop();
      // 1–649 keep their numbers (the retail games' own); the rest by name – Egg, Bad Egg and blank slots are no Pokémon
      const vanilla = Array.from({ length: 650 }, (_, i) => i);
      const m = gen3SpeciesMap(names.map((n, i) => (i > 649 && /^(egg|bad egg)$/i.test(n.trim()) ? '' : n)), vanilla, dex, opts.dexNamesOther || []);
      for (const k of Object.keys(m.unknown)) if (Number(k) > 649 && !nameKey(names[k])) delete m.unknown[k];
      const mapped = m.map.filter((v, i) => i > 649 && v > 0).length;
      const out = { gen: 5, engine: mapped ? 'expanded' : 'vanilla', count: names.length - 1, changed: m.changed, source: { msg: `a/0/0/2#${b}` } };
      if (mapped) Object.assign(out, { map: m.map, unknown: m.unknown });
      return out;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * A Gen 5 hack's own item names (Boundless Black 2: 1,179 items, numbered its own way past Black 2's 638): the text bank
 * in a/0/0/2 that names items 1–4 Master, Ultra, Great and Poké Ball and has more entries than the retail games' 639.
 * → names by the game's item number, or null (a retail game – its numbers are the app's own – or no such bank).
 */
export function gen5ItemNames(rom) {
  try {
    const files = listNdsFiles(rom);
    const narc = ndsFile(rom, 'a/0/0/2', files);
    if (!narc) return null;
    const want = ['MASTERBALL', 'ULTRABALL', 'GREATBALL', 'POKEBALL'];
    for (const buf of parseNarc(narc)) {
      const names = gen5Messages(buf);
      if (names.length <= 639 || !want.every((w, i) => nameKey(names[i + 1]) === w)) continue;
      while (names.length && !names[names.length - 1]) names.pop();
      return names.length > 639 ? names : null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * The highest National Dex number a GBA ROM's species table holds (romSpecies() result): a hack with Pokémon of later
 * generations – Light Platinum's Gen 4/5 ones, Run & Bun's 1000+ – lets the player pick them by hand, not only the base
 * game's 386. null when the ROM keeps the retail species (nothing to add) or nothing is known.
 */
export function speciesCeiling(species) {
  if (!species?.map?.length) return null;
  let max = 0;
  for (const id of species.map) if (id > max) max = id;
  return max || null;
}

// The official base stats of the two Megas of Charizard and Mewtwo (HP, Atk, Def, Speed, Sp. Atk, Sp. Def – the order of
// the GBA games' base stats): which one a form of theirs is
const XY_STATS = {
  6: [[78, 130, 111, 100, 130, 85], [78, 104, 78, 100, 159, 115]],
  150: [[106, 190, 100, 130, 154, 100], [106, 150, 70, 140, 194, 120]],
};

/**
 * The Megas and Primal forms of an expanded GBA engine (romSpecies() result with `map`): they are species of their own
 * there, numbered after the National Dex (pokeemerald-expansion) or after the retail ones (Complete FireRed Upgrade) and
 * named like their species ("Charizard" – romSpecies maps them to it). Which entry is which form comes from the ROM's
 * base stats (`base` = { offset, stride }: shared/live/romtypes.mjs gbaBaseStats, romTypes().source): a further entry of
 * a species that Mega Evolves whose stats add up to clearly more than the species' own (a Mega's are 100 more – a hack
 * that rebalanced it moves a few: Radical Red's Mega Houndoom +120, Mega Sceptile +90) is its Mega; Charizard's and
 * Mewtwo's two are told apart by the official stats. The first entry of a name is the species itself, an entry of the
 * same stats or a smaller gain another form (Gigantamax, a regional form, a hack's own). → { [index]: form } (the form
 * numbers of shared/forms.mjs) merged with `species.forms` (named forms), or null when there are none. Never throws.
 *
 * The Alolan forms are named like their species too (Run & Bun, Unbound: "Sandshrew") and have the species' base stats
 * give or take a few – their types tell them (3.2.2, as the mobile app's TestFlight build 16): with `base.keys`
 * (romTypes().keys: the game's type ids → type keys) a further entry of a species with an Alolan form whose types are
 * that form's (Ice/Steel for Sandshrew) is form 1. A Galarian form (Meowth: Steel) has other types and stays its species.
 */
export function gen3Forms(rom, species, base) {
  try {
    if (!rom || species?.engine !== 'expanded' || !Array.isArray(species.map) || !Number.isInteger(base?.offset) || !(base.stride >= 8)) return species?.forms || null;
    const stats = (i) => {
      const o = base.offset + i * base.stride;
      return o >= 0 && o + 6 <= rom.length ? Array.from(rom.subarray(o, o + 6)) : null;
    };
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    // (the base stats struct keeps the two types at +6 and +7 – romtypes.mjs gbaBaseStats)
    const typesAt = (i) => {
      const o = base.offset + i * base.stride + 6;
      return Array.isArray(base.keys) && o >= 0 && o + 2 <= rom.length ? [...new Set([base.keys[rom[o]], base.keys[rom[o + 1]]])] : null;
    };
    const alolan = (i, id) => {
      const want = formTypes(id, 1, 7);
      const got = typesAt(i);
      return !!want && !!got && !got.some((k) => !k) && got.length === want.length && want.every((k) => got.includes(k));
    };
    const first = new Map();
    const out = { ...(species.forms || {}) };
    for (let i = 1; i < species.map.length; i++) {
      const id = species.map[i];
      if (!id) continue;
      if (!first.has(id)) {
        first.set(id, i);
        continue;
      }
      if (out[i]) continue;
      if (hasAlola(id) && alolan(i, id)) {
        out[i] = 1;
        continue;
      }
      if (!hasMega(id)) continue;
      const s = stats(i);
      const s0 = stats(first.get(id));
      if (!s || !s0 || s.every((x) => !x)) continue;
      const gain = sum(s) - sum(s0);
      if (gain < 60 || gain > 200) continue;
      if (megaXY(id)) {
        const d = XY_STATS[id].map((x) => x.reduce((a, v, k) => a + Math.abs(v - s[k]), 0));
        out[i] = d[1] < d[0] ? 2 : 1;
      } else out[i] = 1;
    }
    return Object.keys(out).length ? out : null;
  } catch {
    return species?.forms || null;
  }
}

// ---------------------------------------------------------------- items and moves of an expanded engine

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const codeOf = (table, ch) => {
  const k = Object.entries(table).find(([, v]) => v === ch)?.[0];
  return k === undefined ? -1 : parseInt(k, 16);
};
/** Gen 3 text with its terminator within `n` bytes, else null. */
const terminated = (rom, o, n, table) => {
  const s = decode(rom, o, n, table);
  return s !== null && rom.subarray(o, o + n).includes(0xff) ? s : null;
};

/**
 * The item table of a GBA Pokémon ROM (gItems: 44 bytes per item, its name in the first 14, its own number at +14):
 * entry 0 "????????" numbered 0, Master Ball 1, Ultra Ball 2 … An expanded engine numbers its items its own way – Complete
 * FireRed Upgrade hacks keep the retail struct in a longer table of their own (Unbound 729 entries, Radical Red 750; the
 * retail table stays in the ROM) and Unbound names a few items through a pointer in place of the text ("Wishing Piece",
 * "Deep Sea Tooth"). The table ends at the first entry of 0xFF bytes. → { offset, names } (names[item]: the game's
 * name, '' for an entry without one, null where nothing could be read) or null; of the tables found the longest.
 */
export function gen3ItemNames(rom, charset) {
  try {
    const table = charset?.table || charset || {};
    const Q = codeOf(table, '?');
    if (Q < 0) return null;
    const nameAt = (o) => {
      if (rom[o] === 0xff) return '';
      const p = u32(rom, o);
      if (rom[o + 3] >= 0x08 && rom[o + 3] <= 0x09 && p - 0x08000000 < rom.length) {
        const s = terminated(rom, p - 0x08000000, 24, table);
        if (s) return s;
      }
      return terminated(rom, o, 14, table);
    };
    let best = null;
    for (let o = 0; o + 44 * 8 <= rom.length; o += 4) {
      if (rom[o] !== Q || rom[o + 8] !== 0xff || u16(rom, o + 14) !== 0) continue;
      let k = 1;
      while (k < 8 && rom[o + k] === Q) k++;
      if (k < 8) continue;
      if (![1, 2, 3, 4].every((i) => u16(rom, o + i * 44 + 14) === i && nameAt(o + i * 44))) continue;
      const names = [''];
      let bad = 0;
      for (let i = 1; i < 4096 && o + (i + 1) * 44 <= rom.length; i++) {
        const e = o + i * 44;
        if (rom.subarray(e, e + 16).every((b) => b === 0xff)) break;
        const s = nameAt(e);
        bad = s === null ? bad + 1 : 0;
        if (bad > 8) break;
        names.push(s);
      }
      while (names.length > 1 && names[names.length - 1] === null) names.pop();
      if (!best || names.length > best.names.length) best = { offset: o, names };
      o += 44 * names.length - 4;
    }
    return best || itemNameArray(rom, table, Q);
  } catch {
    return null;
  }
}

/**
 * Item names kept apart from the item data, in an array of their own (Pokémon Quetzal): 20 bytes per name, zero after
 * the terminator, "????????" for item 0, then "Poké Ball", "Great Ball", "Ultra Ball", "Master Ball" … – the item
 * number is the index (measured: the Poké Balls in its bag are item 1). Quetzal keeps one array per language, English
 * first (then Spanish, Portuguese …, some longer): the first one found is the game's. → { offset, names } or null.
 */
const ITEM_NAME = 20;
function itemNameArray(rom, table, Q) {
  for (let o = 0; o + ITEM_NAME * 300 <= rom.length; o += 4) {
    if (rom[o] !== Q || rom[o + 8] !== 0xff) continue;
    let k = 1;
    while (k < 8 && rom[o + k] === Q) k++;
    if (k < 8 || !rom.subarray(o + 9, o + ITEM_NAME).every((b) => b === 0)) continue;
    const names = [''];
    let bad = 0;
    for (let i = 1; i < 4096 && o + (i + 1) * ITEM_NAME <= rom.length; i++) {
      const e = o + i * ITEM_NAME;
      const slot = rom.subarray(e, e + ITEM_NAME);
      // (the next language's array starts with its own "????????")
      if (slot[0] === Q && slot[7] === Q && slot[8] === 0xff) break;
      const end = slot.indexOf(0xff);
      // an unused item number is all zeros (Quetzal's TM51 … between TM50 and the items after them)
      const s = slot.every((b) => b === 0) ? '' : end >= 0 && slot.subarray(end + 1).every((b) => b === 0) ? terminated(rom, e, ITEM_NAME, table) : null;
      bad = s === null ? bad + 1 : 0;
      if (bad > 8) break;
      names.push(s);
    }
    while (names.length > 1 && !names[names.length - 1]) names.pop();
    if (names.length >= 300) return { offset: o, names };
  }
  return null;
}

/**
 * The move-name table of a GBA Pokémon ROM: entry 0 "-", then one name per move, `stride` bytes each (13 in the retail
 * games; Radical Red keeps a second one of 17 for long names). `firsts` = the names of move 1 (Pound) in the languages
 * the games came out in. → { offset, stride, names } or null; of the tables found the one with the most names.
 */
export function gen3MoveNames(rom, charset, firsts = ['Pound']) {
  try {
    const table = charset?.table || charset || {};
    const dash = codeOf(table, '-');
    if (dash < 0) return null;
    const keys = new Set(firsts.map(nameKey));
    let best = null;
    for (let o = 0; o + 64 < rom.length; o++) {
      if (rom[o] !== dash || rom[o + 1] !== 0xff) continue;
      for (let stride = 13; stride <= 20; stride++) {
        const first = terminated(rom, o + stride, stride, table);
        if (!first || !keys.has(nameKey(first))) continue;
        const names = [''];
        for (let i = 1; o + (i + 1) * stride <= rom.length; i++) {
          const s = terminated(rom, o + i * stride, stride, table);
          if (!s) break;
          names.push(s);
        }
        if (names.length > 354 && (!best || names.length > best.names.length)) best = { offset: o, stride, names };
      }
    }
    return best;
  } catch {
    return null;
  }
}

/** Levenshtein distance of two short strings. */
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/**
 * A ROM's move numbers → the National move numbers the app's move data uses (`lists` = the move names by number, English
 * first, then the other languages). Complete FireRed Upgrade keeps the retail 354 moves in their places but sorts the
 * later ones its own way (Unbound #355 is Leech Fang, the National #355 Roost); pokeemerald-expansion keeps the National
 * order. Moves 1–354 keep their number while the name is the retail one or a renamed spelling of it ("Hi Jump Kick",
 * "Faint Attack", "SmellingSalt"); any other move is looked up by name – also a shortened one ("Psystrike" fits, a
 * 12-letter field) – and a move the app doesn't know, or a hack's own one, maps to 0 (left out). Names are compared in
 * the ROM's language alone, the list that fits most of the retail moves: in German "Spotlight" is Follow Me and "Finale"
 * Self-Destruct, while an English hack's Spotlight and Finale are other moves.
 * → { map, changed, moved } (map[rom move] = National number or 0; `moved` = the known moves at another number).
 */
export function gen3MoveMap(names, lists = []) {
  const fit = (list) => {
    let n = 0;
    for (let i = 1; i <= 354 && i < names.length; i++) if (list?.[i] && nameKey(list[i]) === nameKey(names[i])) n++;
    return n;
  };
  const own = (lists || []).reduce((a, l) => (fit(l) > fit(a) ? l : a), lists?.[0] || []);
  lists = [own];
  const byKey = new Map();
  for (const list of lists) {
    (list || []).forEach((n, id) => {
      if (n && id && !byKey.has(nameKey(n))) byKey.set(nameKey(n), id);
    });
  }
  const longer = [...byKey.entries()];
  const inOrder = (short, long) => {
    let j = 0;
    for (let k = 0; k < long.length && j < short.length; k++) if (long[k] === short[j]) j++;
    return j === short.length;
  };
  const lookup = (key) => {
    if (byKey.has(key)) return byKey.get(key);
    if (key.length < 9) return 0;
    const hits = new Set(longer.filter(([k]) => k[0] === key[0] && k.length > key.length && inOrder(key, k)).map(([, id]) => id));
    return hits.size === 1 ? [...hits][0] : 0;
  };
  const near = (key, id) => (lists || []).some((list) => {
    const k = nameKey(list?.[id]);
    return !!k && k[0] === key[0] && (k === key || inOrder(key, k) || distance(key, k) <= 2);
  });
  const map = [0];
  let changed = 0;
  let moved = 0;
  for (let i = 1; i < names.length; i++) {
    const key = nameKey(names[i]);
    const id = !key ? 0 : i <= 354 && near(key, i) ? i : lookup(key);
    map[i] = id;
    if (id !== i) changed++;
    if (id && id !== i) moved++;
  }
  return { map, changed, moved };
}
