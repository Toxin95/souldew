// The level cap of a player before the Tight caps mode – one answer for the board, the play view, the rule checks, the
// stream API / OBS and the challenge modes (web/lib/run.mjs levelCap, shared/streamapi.mjs levelCapOf, web/lib/modes.mjs
// firstCap). Where it comes from, in this order:
//
//  1. the caps read from the player's own game – its trainers (shared/live/romcaps.mjs, filed as `romcaps:<slot>` by
//     the play view): what the randomized game really has, so they win in a randomized run;
//  2. the curated list of the unmodified game (shared/routes.mjs: HeartGold/SoulSilver's bosses, the gym aces of Gen
//     1/2/5–7), changed by the randomizer's level change the way UPR ZX changes every trainer's Pokémon (uprLevel) –
//     calculated, not read (`source: 'scaled'`: the app says so);
//  3. the caps read from the game for every other game (Gen 3/4, hacks).
//
// Ticket #25 (HeartGold rando, +45 % trainer levels: "cap 13", Falkner's Staryu at 19 – 13 × 1.45 = 18.85 → 19), T94
// (Ultra Moon rando: the unmodified game's caps), a Black 2 rando ("cap 13, gym 1" – the table won over the 19 its ROM
// has).
import { levelCapFor, hgssCaps, gymCapsFamily, vanillaCapFor, romCapFor, capsByTrials } from './routes.mjs';

/** HeartGold/SoulSilver game codes (every language): the curated route list and bosses (web/lib/run.mjs profileOf). */
export const HGSS_CODES = Object.freeze(['IPKE', 'IPGE', 'IPKD', 'IPGD', 'IPKF', 'IPGF', 'IPKS', 'IPGS', 'IPKI', 'IPGI']);
export const isHgssRun = (manifest) => HGSS_CODES.includes(String(manifest?.game?.code || '').toUpperCase());

/**
 * A level after the randomizer's level change of `pct` percent – exactly as UPR ZX 4.6.1 computes it for trainers'
 * and totems' Pokémon (AbstractRomHandler.applyLevelModifierToTrainerPokemon, randomizeTotemPokemon):
 * `Math.min(100, (int) Math.round(level * (1.0 + pct / 100.0)))`. Java's Math.round rounds halves up, as JavaScript's
 * does (50 × 1.45 = 72.5 → 73), and both compute the factor in doubles the same way. The highest level of a team stays
 * the highest after it (the change is monotonic), so the cap of a changed team is the changed cap.
 */
export function uprLevel(level, pct) {
  if (!Number.isFinite(level) || !pct) return level;
  return Math.min(100, Math.round(level * (1 + pct / 100)));
}

/**
 * The randomizer's level change of a run: { trainers, totems } in percent (UPR ZX: "Adjust trainer levels", Sun/Moon
 * and Ultra Sun/Ultra Moon "Adjust totem levels" – each only while its switch is on), null when the run isn't
 * randomized or changes no level. The bridge hands the numbers to UPR as integers (Integer.parseInt).
 */
export function levelChange(manifest) {
  const r = manifest?.randomizer;
  if (!r?.enabled) return null;
  const v = r.values || {};
  const pct = (flag, key) => (v[flag] ? Math.trunc(Number(v[key]) || 0) : 0);
  const trainers = pct('trainersLevelModified', 'trainersLevelModifier');
  const totems = pct('totemLevelsModified', 'totemLevelModifier');
  return trainers || totems ? { trainers, totems } : null;
}

const NONE = Object.freeze({ cap: null, boss: null });

/** A cap from a curated list, changed by the run's level change where it has one: { cap, boss, source, pct? }. */
function fromList(cap, boss, change, more = {}) {
  const pct = boss?.trial === 'totem' ? change?.totems : change?.trainers;
  return pct && boss ? { cap: uprLevel(cap, pct), boss, source: 'scaled', pct, ...more } : { cap, boss, source: 'table', ...more };
}

/**
 * The cap before Tight caps. `badges` the badges the game has (HeartGold/SoulSilver: 0 when unknown), `badgesRead`
 * whether they were read from the game itself (the caps read from it need that), `trials` Sun/Moon's and Ultra
 * Sun/Ultra Moon's trials passed, `romcaps` the caps read from the player's game, `defeated` the bosses marked beaten
 * on the board ({ key: truthy } – HeartGold/SoulSilver).
 * → { cap, boss, source } – `source`: 'rom' (read from the game), 'table' (the unmodified game's – exact: the run
 * changes no level), 'scaled' (the unmodified game's with the randomizer's level change `pct`: calculated); `vanilla`
 * on a gym-ace table's. `boss` as the lists give it (shared/routes.mjs) – the caller names it. { cap: null } when no cap
 * is known.
 */
export function baseCap({ manifest, badges, badgesRead = false, trials, romcaps = null, defeated = {} } = {}) {
  const change = levelChange(manifest);
  if (isHgssRun(manifest)) {
    const which = hgssCaps(manifest);
    if (!which) return NONE;
    const r = levelCapFor(Number.isInteger(badges) ? badges : 0, defeated || {}, which === 'vanilla');
    if (!r.boss) return { cap: r.cap, boss: null, source: 'table' }; // (everyone beaten: 100)
    return fromList(r.cap, { key: r.boss.key, name: r.boss.name }, change);
  }
  const g = manifest?.game || {};
  const hack = !!(g.hackId || g.hackName || manifest?.patch);
  const rom = badgesRead && Number.isInteger(badges) ? romCapFor(romcaps, badges) : null;
  // a ROM hack's trainers have levels of their own: only what its game says
  const family = hack ? null : gymCapsFamily(g.id || manifest?.base?.gameId || '');
  if (family) {
    // randomized: the game's own trainers (a randomizer may also have added Pokémon to a boss's team)
    if (manifest?.randomizer?.enabled && rom) return { ...rom, source: 'rom' };
    const v = vanillaCapFor(family, capsByTrials(family) ? trials : badges);
    if (v) return fromList(v.cap, v.boss, change, { vanilla: true });
  }
  return rom ? { ...rom, source: 'rom' } : NONE;
}
