// What souldew can read for a game, feature by feature – so the app shows only what it can read with confidence and
// hides the rest instead of showing made-up values. Two stages:
// - romFeatures: what the ROM data makes possible at all (server/lib/romloc.mjs romData + the memory table entry) –
//   for the library's "what souldew reads" line and as the starting point of a session;
// - FeatureCheck: what the live readers have confirmed in this session (a team read cleanly a few times, held items
//   and moves that all have names, a place, a battle, a catch filed) – the play view and the diagnostics file.
// Status per feature: 'yes' (can read / confirmed), 'partial' (part of it: types without their matchups), 'wait' (can
// read, not confirmed yet), 'no' (can't – hidden).
import { findEntry } from './parse.mjs';
import { gbLiveEntry } from './romwram.mjs';
import { battleOk } from './selfcheck.mjs';

export const FEATURES = ['party', 'items', 'moves', 'location', 'battle', 'catch', 'types', 'caps'];

/**
 * The memory table entry the live readers will use for a ROM (romData result): findEntry by its whole header – a Game
 * Boy cart of another language only with the addresses its own code confirms (shared/live/romwram.mjs gbLiveEntry).
 * → { entry, why } (entry null: no live reading – `why` says why).
 */
export function romEntry(rom, addresses) {
  const h = rom?.header;
  if (!h?.system) return { entry: null, why: 'header' };
  const found = findEntry(addresses, { platform: h.system, code: h.code, title: h.title, titleId: h.titleId, region: h.region, checksum: h.checksum, lang: h.lang });
  if ((h.system === 'gb' || h.system === 'gbc') && found) return gbLiveEntry(found, rom, null);
  return { entry: found, why: found ? null : h.region === 0 || h.lang === 'jp' ? 'japan' : 'noEntry' };
}

/**
 * From the ROM data alone. `rom` = romData() result (header, species, data, types, caps, items, moves, vanilla),
 * `addresses` = addresses.json, `curatedCaps` = the game has a curated cap list (shared/routes.mjs: HeartGold/SoulSilver,
 * the unmodified Gen 1/2/5 games). → { party, items, moves, location, battle, catch, types, caps } of 'yes'|'partial'|'no'.
 */
export function romFeatures(rom, addresses, { curatedCaps = false } = {}) {
  return featureBase(rom, addresses, { curatedCaps }).f;
}

/** romFeatures with the entry it went by and why everything is off when it is. */
function featureBase(rom, addresses, { curatedCaps = false } = {}) {
  const out = Object.fromEntries(FEATURES.map((f) => [f, 'no']));
  const h = rom?.header;
  if (!h?.system) return { f: out, entry: null, why: 'header' };
  const { entry, why } = romEntry(rom, addresses);
  const gen = entry?.gen || { gb: 1, gbc: 2, gba: 3, nds: 4 }[h.system];
  const expanded = rom.species?.engine === 'expanded';
  // the team: a memory table entry, and for an expanded GBA engine its species table (else "not supported")
  if (!entry) return { f: out, entry: null, why: why || 'noEntry' };
  if (expanded && !rom.species?.map) return { f: out, entry, why: 'expanded' };
  // a scan of a modified ROM that failed (too slow on a weak PC, ticket #52): nothing is known of what it changed – it
  // isn't read as the game it was built from
  if (rom.failed && !rom.vanilla) return { f: out, entry, why: 'failed' };
  out.party = 'yes';
  out.catch = 'yes';
  // held items, by name: none in Gen 1, Gen 2's aren't named (the app has no names for them); an expanded engine numbers
  // them its own way – named only from its item table
  out.items = gen <= 2 ? 'no' : expanded ? (rom.items ? 'yes' : 'no') : 'yes';
  out.moves = 'yes';
  // the place: Gen 1/2 from the tables, Gen 3–5 from the ROM's own place names
  out.location = gen <= 2 || rom.data ? 'yes' : 'no';
  out.battle = gen <= 2 ? (entry.battleEnemy ? 'yes' : 'no') : gen === 3 ? (entry.enemyPartyAddr ? 'yes' : 'no') : 'yes';
  // types: the game's own (read from the ROM); a game with types of its own needs its chart for matchups; a ROM whose
  // types couldn't be read: only an unmodified one has the official ones
  const t = rom.types;
  // (3DS: the app's own Gen 6/7 types and chart – a 3DS game's types aren't read from its RomFS)
  out.types = t?.species ? (t.chart || !t.own ? 'yes' : 'partial') : rom.vanilla || h.system === '3ds' ? 'yes' : 'no';
  // level caps: a curated list, or caps read from the game's trainers – and its badges must be readable live (an
  // expanded engine's only through the badge flags its own scripts name)
  // (so must a decomp hack whose RAM moved – romloc.mjs gen3RamMoved – whose badges are read like an expanded engine's)
  // (a DS hack whose species are mapped by name – Boundless Black 2 – keeps its base game's badges: no flags needed)
  const flagsOnly = (expanded && h.system === 'gba') || rom.data?.maps3?.moved;
  out.caps = curatedCaps || (rom.caps && (!flagsOnly || Number.isInteger(rom.caps.badgeFlags))) ? 'yes' : 'no';
  return { f: out, entry, why: null };
}

// ---- how sure souldew is, feature by feature ------------------------------------------------------------------------
// 'verified': seen reading this very game live (shared/data/verified.json – scripts/build-verified.mjs from
//   docs/TESTED_GAMES.md: only what was run); 'derived': worked out by souldew itself – from the ROM (its place names,
//   types, trainers' levels) or by finding the data in memory (another language's team searched for, a hack's moved
//   RAM confirmed by its code) –, every read checked as it comes (shared/live/selfcheck.mjs); 'table': the memory table's
//   addresses (pret's symbol files, the community's RAM maps), not run by souldew in this game yet; 'unsure': the
//   session's self-check failed (the play view only); 'off': not read for this game (`why`).
export const LEVELS = ['verified', 'derived', 'table', 'unsure', 'off'];

/** What the UI says of a level: 'checked' (verified), 'recognised' (derived, table – not checked yet), 'unsure', 'off'. */
export const shownAs = (level) => (level === 'verified' ? 'checked' : level === 'derived' || level === 'table' ? 'recognised' : level);

/**
 * Each feature's confidence: { feature: { level, why? } }. `rom`, `addresses`, `curatedCaps` as for romFeatures;
 * `verified` = shared/data/verified.json; `hackId` = the catalog hack the ROM is (its own verified entry – a hack is never
 * "checked" by its base game's); `randomized`: the ROM is an original randomized by souldew's own randomizer (a run's
 * – shared/restart.mjs pairRandoOk), which keeps the game's memory layout: checked where the original is.
 */
export function featureConfidence(rom, addresses, { curatedCaps = false, verified = null, hackId = null, randomized = false } = {}) {
  const { f, entry, why } = featureBase(rom, addresses, { curatedCaps });
  const id = String(entry?.id || '');
  // a retail ROM of exactly this entry (no relative found by searching, no other language) and of a cart that was
  // played (verified.json `codes` – firered_eu stands for four languages, one was played), or the catalog hack
  const v = verified?.games?.[id];
  const cart = !v?.codes || v.codes.includes(String(rom?.header?.code || '').toUpperCase());
  // (a 3DS game has no checksum souldew checks – a 1–4 GB cartridge image: the cart by its product code)
  const retail = (rom?.vanilla || randomized || rom?.header?.system === '3ds') && entry && !id.includes('~') && !entry.confirm && !entry.scanOnly;
  const seen = hackId ? verified?.hacks?.[hackId] : retail && cart ? v : null;
  const moved = !!entry && (id.includes('~') || !!entry.scanOnly || !!entry.confirm || !!entry.wram || (!rom?.vanilla && !!rom?.wram)
    || rom?.species?.engine === 'expanded' || !!rom?.data?.maps3?.moved);
  const gen = entry?.gen || 0;
  const out = {};
  for (const k of FEATURES) {
    if (f[k] === 'no') {
      out[k] = { level: 'off', why: why || offWhy(k, { gen, entry, rom }) };
      continue;
    }
    if (seen?.features?.includes(k)) {
      out[k] = { level: 'verified' };
      continue;
    }
    // from the ROM itself: its place names (Gen 3+), types, the level caps read from its trainers
    const fromRom = (k === 'location' && gen >= 3 && !!rom?.data) || (k === 'types' && !!rom?.types?.species) || (k === 'caps' && !curatedCaps && !!rom?.caps);
    out[k] = { level: fromRom || moved ? 'derived' : 'table' };
  }
  return out;
}

/** Why a feature is off when the game itself is read. */
function offWhy(k, { gen, entry, rom }) {
  if (k === 'items') return gen <= 2 ? 'gen' : 'items';
  if (k === 'location') return 'noPlaces';
  if (k === 'battle') return 'noBattle';
  if (k === 'types') return 'noTypes';
  if (k === 'caps') return rom?.caps ? 'badges' : 'noCaps';
  return entry ? 'other' : 'noEntry';
}

/**
 * The session's confidence: the ROM's (featureConfidence) with what the self-check found (SelfCheck.status() – a
 * feature that failed its checks is 'unsure', `why` from the check) and what the readers confirmed (FeatureCheck
 * status: a feature turned down there is 'off').
 */
export function sessionConfidence(base, live = null, self = null) {
  if (!base) return null;
  const out = {};
  for (const k of FEATURES) {
    const b = base[k] || { level: 'off' };
    if (b.level !== 'off' && self?.status?.[k] === 'unsure') out[k] = { level: 'unsure', why: self.why?.[k] || 'check' };
    else if (b.level !== 'off' && live?.[k] === 'no') out[k] = { level: 'off', why: 'live' };
    else out[k] = b;
  }
  return out;
}

/** Reads in a row before a feature counts as confirmed. */
const CONFIRM = 3;

/**
 * A session's confirmed features. `start` = romFeatures() (what can be read at all); each note*() call is one poll's
 * reading. status() → { feature: 'yes'|'partial'|'wait'|'no' }; changed() says whether it differs from the last call
 * (for the diagnostics log).
 */
export class FeatureCheck {
  constructor(start = {}) {
    this.start = { ...Object.fromEntries(FEATURES.map((f) => [f, 'yes'])), ...start };
    this.ok = {}; // feature → good reads in a row
    this.bad = {}; // feature → why it was given up for this session
    this.last = '';
  }

  _good(f, n = 1) {
    this.ok[f] = (this.ok[f] || 0) + n;
  }

  _fail(f, why) {
    this.bad[f] ||= why;
  }

  /** A team read: `party` (readLiveParty().party) or null/undefined (none this poll). */
  noteParty(party) {
    if (!party?.length) return;
    this._good('party');
  }

  /** The team's held items and moves: `itemName(mon)` / `moveName(id)` → '' for one the app can't name. */
  noteNames(party, { itemName, moveName }) {
    if (!party?.length) return;
    const items = party.filter((m) => m.item);
    if (items.some((m) => !itemName(m))) this._fail('items', 'an item without a name');
    else if (items.length) this._good('items');
    const moves = party.flatMap((m) => m.moves || []);
    if (moves.some((id) => !moveName(id))) this._fail('moves', 'a move without a name');
    else if (moves.length) this._good('moves');
  }

  /** The place sign: `here` (readHere()) – a name confirms it. */
  noteLocation(here) {
    if (here?.name) this._good('location');
  }

  /** A battle read (readLiveBattle()): an opponent with a sane level and HP confirms it. */
  noteBattle(fight, gen = 0) {
    if (!fight?.enemy) return;
    // (shared/live/selfcheck.mjs battleOk: level 1–100, HP within 1–999, a species of the generation)
    if (!battleOk(fight, gen).ok) this._fail('battle', 'an opponent with impossible numbers');
    else this._good('battle');
  }

  /** A catch filed under an area (applySnapshot().newCatches). */
  noteCatch(n) {
    if (n > 0) this._good('catch', CONFIRM);
  }

  /** Types: `kind` 'yes' (the game's chart or the official one), 'partial' (types only), 'no'. */
  noteTypes(kind) {
    this.types = kind;
  }

  /** Level caps: a cap shown (`cap` a number) – needs the caps and badges read from the game. */
  noteCap(cap) {
    if (Number.isInteger(cap)) this._good('caps', CONFIRM);
  }

  status() {
    const out = {};
    for (const f of FEATURES) {
      const s = this.start[f];
      if (s === 'no' || this.bad[f]) out[f] = 'no';
      else if (f === 'types') out[f] = this.types || s;
      else out[f] = (this.ok[f] || 0) >= CONFIRM ? s : 'wait';
    }
    return out;
  }

  /** The status, and whether it changed since the last call. */
  changed() {
    const st = this.status();
    const sig = JSON.stringify([st, this.bad]);
    const ch = sig !== this.last;
    this.last = sig;
    return { status: st, why: { ...this.bad }, changed: ch };
  }
}
