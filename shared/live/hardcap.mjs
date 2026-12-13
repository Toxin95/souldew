// The "hard level cap" host rule (3.0.3): a Pokémon at the level cap gains no more EXP – the game itself treats the cap
// as its highest level. Holding the EXP value from outside (a memory write after the frame) can't be airtight: the game
// adds the EXP and levels up inside one frame (Gen 3: Task_GiveExpWithExpBar sets the EXP and calls
// CalculateMonStats in the same step), so the level-up – its message, a new move, an evolution – would already have
// happened. Instead souldew changes the game's own level-100 checks while it runs, in the copy of the ROM the fast
// player holds (never the file, never the save, nothing in the save state):
//
//   Cmd_getexp, state 2: `level == MAX_LEVEL` → no EXP, no "gained EXP" message for that Pokémon (as at level 100)
//   Cmd_getexp, state 3: `level != MAX_LEVEL` → the EXP that is left after a level-up isn't given past the cap
//   ItemUseCB_RareCandy:  `level != MAX_LEVEL` → "It won't have any effect." at the cap
//
// Each is `cmp r0, #100` right after GetMonData(mon, MON_DATA_LEVEL) and a conditional branch. The patch puts the cap
// into the compare and turns "equal" into "at least" (beq → bcs, bne → bcc), so a Pokémon above the cap (the rule was
// switched on late) is held where it is, never lowered. With the cap the game's EXP Share, Lucky Egg, trainer bonus and
// the multi-level award all stop at the cap, because they all go through these two checks; the Rare Candy is the only
// other way a level comes in a retail Gen 3 game (the Day Care is outside the rule – see docs).
//
// The sites are found in the ROM itself, the same way in every language and revision: the battle script command table
// (248 Thumb pointers; command 0x23 is Cmd_getexp), the item table (44-byte entries whose item id is their index;
// item 68 is the Rare Candy, its field-use function names ItemUseCB_RareCandy) and in those functions the exact
// instruction pattern. Anything else – a ROM hack with another battle engine, a pattern found twice or not at all –
// gives `why` and the rule shows as unavailable for that game. Ruby/Sapphire, Emerald and FireRed/LeafGreen compile
// these functions to the same instructions (pokeruby, pokeemerald, pokefirered).

import { tightCap } from '../modes.mjs';
import { romCapFor } from '../routes.mjs';

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

/** The vanilla games' highest level (the compare's original immediate). */
export const MAX_LEVEL = 100;
/** The cap while souldew doesn't know it yet (a game that just started): nobody gains EXP – never more than allowed. */
export const HARDCAP_FREEZE = 1;
/** Bus address of the GBA cartridge (ROM file offset 0). */
export const GBA_ROM_BASE = 0x08000000;

const BEQ = 0xd0;
const BNE = 0xd1;
const BCS = 0xd2; // unsigned higher or same: level >= cap
const BCC = 0xd3; // unsigned lower: level < cap

const isThumbPtr = (v, size) => v >>> 24 === 0x08 && (v & 1) === 1 && (v & 0x01ffffff) < size;
/** A Thumb BL pair (two halfwords: 11110 hi, 11111 lo). */
const isBl = (b, o) => (b[o + 1] & 0xf8) === 0xf0 && (b[o + 3] & 0xf8) === 0xf8;

/** The battle script command table: 248 Thumb pointers in a row (Gen 3 retail), not part of a longer run. */
function commandTable(rom) {
  const size = rom.length;
  for (let o = 4; o + 4 * 249 <= size; o += 4) {
    if (!isThumbPtr(u32(rom, o), size) || isThumbPtr(u32(rom, o - 4), size)) continue;
    let n = 0;
    while (n < 260 && o + 4 * (n + 1) <= size && isThumbPtr(u32(rom, o + 4 * n), size)) n++;
    // (Emerald: the table is followed by another pointer – 249 in a row)
    if (n === 248 || n === 249) return { off: o, n: 248 };
    o += 4 * Math.max(0, n - 1);
  }
  return null;
}

/** Offsets in [from, to) of `movs r1, #0x38; bl GetMonData; cmp r0, #0x64; b<cond>` – the level read and its check. */
function levelChecks(rom, from, to, cond) {
  const out = [];
  for (let o = from; o + 10 <= to; o += 2) {
    if (rom[o] === 0x38 && rom[o + 1] === 0x21 && isBl(rom, o + 2) && rom[o + 6] === 0x64 && rom[o + 7] === 0x28 && rom[o + 9] === cond) out.push(o + 6);
  }
  return out;
}

/** The end of the function that starts at `start`: the next function the table knows, at most `max` bytes on. */
const endOf = (starts, start, max) => Math.min(start + max, ...starts.filter((s) => s > start));

/** gItems: entries of 44 bytes whose u16 item id at +14 is their index (the first few dozen items). */
function itemTable(rom) {
  const STRIDE = 44;
  for (let o = 0; o + STRIDE * 80 <= rom.length; o += 4) {
    let ok = true;
    for (let i = 1; i < 40 && ok; i++) ok = u16(rom, o + i * STRIDE + 14) === i;
    if (ok) return { off: o, stride: STRIDE };
  }
  return null;
}

/** The ROM function a small function loads by pc-relative `ldr` (ItemUseOutOfBattle_RareCandy → ItemUseCB_RareCandy). */
function loadedFunction(rom, fn) {
  const found = new Set();
  for (let o = fn; o < fn + 24 && o + 2 <= rom.length; o += 2) {
    if ((rom[o + 1] & 0xf8) !== 0x48) continue; // ldr rX, [pc, #imm]
    const at = ((o + 4) & ~3) + rom[o] * 4;
    if (at + 4 > rom.length) continue;
    const v = u32(rom, at);
    if (isThumbPtr(v, rom.length)) found.add(v);
  }
  return found.size === 1 ? [...found][0] : null;
}

/**
 * The hard cap's patch sites in a Gen 3 ROM: { sites: [{ off, cond, orig }] } – `off` the file offset of the `cmp`
 * immediate, `cond` the branch's original condition byte, `orig` the game's own 4 bytes there – or { why } when they
 * aren't there exactly once each.
 */
export function gen3HardCapSites(rom) {
  if (!(rom instanceof Uint8Array) || rom.length < 0x100000 || rom.length > 0x2000000) return { why: 'notGba' };
  const table = commandTable(rom);
  if (!table) return { why: 'engine' };
  const starts = [];
  for (let i = 0; i < table.n; i++) starts.push((u32(rom, table.off + 4 * i) & 0x01fffffe) >>> 0);
  const getexp = starts[0x23];
  const end = endOf(starts, getexp, 0x1000);
  const skip = levelChecks(rom, getexp, end, BNE); // state 2: level == 100 → skip (bne: on to the EXP)
  const stop = levelChecks(rom, getexp, end, BEQ); // state 3: level != 100 → give (beq: past it)
  if (skip.length !== 1 || stop.length !== 1) return { why: 'engine' };
  const items = itemTable(rom);
  if (!items) return { why: 'items' };
  const field = u32(rom, items.off + 68 * items.stride + 28);
  if (!isThumbPtr(field, rom.length)) return { why: 'items' };
  const cb = loadedFunction(rom, (field & 0x01fffffe) >>> 0);
  if (!cb) return { why: 'items' };
  const cbOff = (cb & 0x01fffffe) >>> 0;
  const candy = levelChecks(rom, cbOff, Math.min(cbOff + 0x100, rom.length), BEQ);
  if (candy.length !== 1) return { why: 'items' };
  const site = (off, cond) => ({ off, cond, orig: [...rom.subarray(off, off + 4)] });
  return { sites: [site(skip[0], BNE), site(stop[0], BEQ), site(candy[0], BEQ)] };
}

/** Is `cap` a level the patch can hold at (1 … 100)? */
export const validCap = (cap) => Number.isInteger(cap) && cap >= 1 && cap <= MAX_LEVEL;

/**
 * The bytes for each site: 4 bytes from the `cmp` (immediate, opcode, branch offset, condition) – the cap and "at
 * least" while `cap` is a level, the game's own bytes (`orig`) with `cap` null (the rule off). → [{ off, bytes }] or null.
 */
export function hardCapPatch(sites, cap) {
  if (!Array.isArray(sites) || !sites.length || (cap !== null && !validCap(cap))) return null;
  const out = [];
  for (const s of sites) {
    const o = s?.orig;
    if (!Number.isInteger(s?.off) || s.off < 0 || !Array.isArray(o) || o.length !== 4 || o[0] !== MAX_LEVEL || o[3] !== s.cond || (s.cond !== BEQ && s.cond !== BNE)) return null;
    out.push({ off: s.off, bytes: cap === null ? [...o] : [cap, o[1], o[2], s.cond === BEQ ? BCS : BCC] });
  }
  return out;
}

/** What the four bytes at a site read as: the cap held there, MAX_LEVEL (the game's own), or null (neither). */
export function capAt(bytes, site) {
  if (!bytes || bytes.length < 4) return null;
  if (bytes[0] === MAX_LEVEL && bytes[3] === site.cond) return MAX_LEVEL;
  const want = site.cond === BEQ ? BCS : BCC;
  return bytes[3] === want && validCap(bytes[0]) ? bytes[0] : null;
}

// The retail Gen 3 dumps souldew knows (shared/data/catalog.json crc32 – Ruby, Sapphire, FireRed, LeafGreen, Emerald, US
// and German): a run's game must be built from one of them, with no patch or hack on top. A ROM hack can find the same
// two checks (a decomp hack compiles Cmd_getexp the same way) and still level a Pokémon some other way – EXP Candies,
// its own level-cap code – so the rule only holds where every way a level comes in is known. (The randomizer and the
// shiny-rate patch leave the battle and item code alone: a randomized original holds the cap like the original.)
const RETAIL_GEN3 = new Set([
  'F0815EE7', '61641576', 'AEAC73E6', '554DEDC4', 'BAFEDAE5', '9CC4410E', 'DD88761C', '84EE4776', 'D69C96CC', 'DAFFECEC', '1F1C08FB',
  '15E1E280', 'CAE89464', '6FCD7A98', 'B0C40C7C', '1A81EEDF', 'D12F1FDD', '34C9DF89',
]);
// The dumps the hold is proven on (scripts/hardcap-e2e.mjs against a hostile player, frame by frame, with a control run
// that does level – docs/DEVELOPMENT.md › "Hard level cap"): only these get the rule. Another retail dump has the same
// three checks, but it isn't held before it has been through the same test ('version') – fewer games rather than a rule
// that might leak somewhere.
export const HARDCAP_PROVEN = new Map([
  ['1F1C08FB', 'Emerald (USA, Europe)'],
  ['F0815EE7', 'Ruby (USA)'],
  ['554DEDC4', 'Sapphire (USA)'],
]);
/** Why a run's game (its manifest) can't hold the hard cap: null – a proven Gen 3 original (HARDCAP_PROVEN); 'version' – a retail dump not proven yet; 'rom' – a hack or a ROM souldew doesn't know; 'system' – not Gen 3 GBA. */
export function hardCapRomWhy(manifest) {
  if (manifest?.game?.system && manifest.game.system !== 'gba') return 'system';
  if (manifest?.patch || manifest?.game?.hackId || manifest?.game?.hackName) return 'rom';
  const crc = String(manifest?.base?.crc || '').toUpperCase();
  if (!RETAIL_GEN3.has(crc)) return 'rom';
  return HARDCAP_PROVEN.has(crc) ? null : 'version';
}

/**
 * Gen 3 games the hard cap never holds a cap in by their badges: German Ruby/Sapphire – their badges are read since 3.2.3
 * (parse.mjs gen3Badges), but the cap writes into the game and was never tried there (HARDCAP_PROVEN has none of them).
 */
const NO_BADGES = /^(ruby|sapphire)_(?!us)/;

/**
 * What the play view sends for the hard cap (web/views/play.mjs): `on` the rule; `held` the player's { cap, why, epoch,
 * settled } (web/lib/nativeplayer.mjs levelCap); `read` the last read { epoch, badges, romCaps, entry }; `rom` the run's
 * hardCapRomWhy. → { cap, why }:
 * cap a level to hold at (HARDCAP_FREEZE while the game's cap isn't known for this moment of it – never more than
 * allowed), null to let the game be, undefined to send nothing (the game can't hold one: `why` says why).
 */
export function hardCapWant({ on, held, read, rom = null, tight = false }) {
  if (!on) return { cap: null, why: null };
  if (rom) return { cap: null, why: rom }; // (hardCapRomWhy: a hack – never held, the game's own checks)
  if (!held) return { cap: undefined, why: 'browser' };
  // (a link session holds the cap its start had – web/lib/linksession.mjs: shown, nothing to send until it's over)
  if (held.why === 'linked') return { cap: held.cap, why: null };
  if (held.why && held.why !== 'stale') return { cap: undefined, why: held.why };
  if (!read || read.epoch !== held.epoch || !held.settled) return { cap: HARDCAP_FREEZE, why: 'reading' };
  if (NO_BADGES.test(String(read.entry || ''))) return { cap: null, why: 'noBadges' };
  if (read.romCaps === null) return { cap: null, why: 'noCaps' };
  if (!Number.isInteger(read.badges)) {
    // (badges not readable right now – a team of traded Pokémon only: the cap held in this moment stays, else none yet)
    return held.cap > HARDCAP_FREEZE ? { cap: held.cap, why: null } : { cap: HARDCAP_FREEZE, why: 'reading' };
  }
  // (the cap the run strip shows – web/lib/run.mjs levelCap; Tight caps: 5 lower, shared/modes.mjs)
  const cap = tightCap(romCapFor(read.romCaps, read.badges)?.cap, { tightCaps: !!tight });
  return validCap(cap) ? { cap, why: null } : { cap: null, why: 'noCaps' };
}
