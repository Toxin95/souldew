// Challenge modes (3.1): extra rules the host switches on in the wizard's "Challenge modes" step and on the board's
// rules – Hardcore Roulette, Type lottery, Boss sudden death, Tight caps, the Bomb and (SoulLink) Random link, next to
// the Lives rule (shared/lives.mjs), which moved into that step. Pure: the app (web/lib/run.mjs, web/lib/modes.mjs), the
// stream overlays (shared/overlay.mjs) and the stream API (shared/streamapi.mjs) all derive what a mode means right
// now from the run document, never from a state of their own – so undoing a death undoes what it set off, a change
// synced twice counts once, and every computer comes to the same answer.
//
// Random draws are the host's: the host's computer draws (a seed of its own, the candidates as its doc has them) and
// writes the result into the run document as `draw:<what>`, signed with the run's host key like the rules
// (shared/hostrules.mjs drawPayload) – every other app only shows it. The draw functions here take the seed, so a draw
// can be checked: the same candidates and seed give the same pick on every computer and in the tests. A solo Nuzlocke
// has no host key: its own app draws, unsigned.
//
// What a death sets off is decided when it is recorded: markDead (web/lib/run.mjs) stamps the death record
// (`pair:<area>`) with what the area was at that moment on that computer – the roulette's pick (`roulette`: the draw's
// `seq`), the bomb's carrier (`bomb`: its `seq`), a boss battle (`boss`). A run that ends by a mode ends by such a
// death; undoing the death reopens it (the verdict no longer holds), "play on" after it counts only deaths after it.
//
// Older apps: a run that uses any of these modes travels as run pack @6 (shared/runpack.mjs), which 3.0 refuses with
// "update to 3.1.0". On the board the host can switch a mode on mid-run only while every player's app has said it
// knows the modes (`app:<slot>`.modes, written when a 3.1 app opens the run) – an older partner is told to update.

import { rulesWithDefaults, MODE_DEFAULTS, MODES_OFF } from './rules.mjs';

export { MODE_DEFAULTS, MODES_OFF };

/** The rows of the "Challenge modes" step, in their order. `blame` is no switch: always on in a SoulLink. */
export const MODE_IDS = ['lives', 'roulette', 'typeLottery', 'bossDeath', 'tightCaps', 'bomb', 'randomLink'];
/** The modes 3.1 adds (Lives is older): any of them on makes the run need 3.1. */
export const NEW_MODES = ['roulette', 'typeLottery', 'bossDeath', 'tightCaps', 'bomb', 'randomLink'];
/** The modes only a SoulLink has (a solo run has no partner to link with). */
export const SOULLINK_ONLY = ['randomLink'];

export const MODE_RULE_KEYS = Object.keys(MODE_DEFAULTS);
/** The first app version that knows the modes (run pack @6, `app:<slot>`.modes). */
export const MODES_MIN_VERSION = '3.1.0';
/** How much lower every level cap is with Tight caps. */
export const TIGHT_CAPS = 5;
export const BOMB_LIVES_MIN = 2;
export const BOMB_LIVES_MAX = 10;
/** A typed-in number of lives the bomb costs, kept within BOMB_LIVES_MIN–BOMB_LIVES_MAX. */
export const clampBombLives = (n) => Math.max(BOMB_LIVES_MIN, Math.min(BOMB_LIVES_MAX, Math.round(Number(n)) || MODE_DEFAULTS.bombLives));

const isSolo = (mode) => mode === 'nuzlocke';
const livesOn = (rules) => Number(rules?.lives) >= 1;

/** Is mode `id` on in `rules` for a run of `mode`? (Random link only in a SoulLink; nothing in Play together.) */
export function modeOn(rules, id, mode = 'soullink') {
  if (mode === 'together' || !rules) return false;
  if (id === 'lives') return livesOn(rules);
  if (SOULLINK_ONLY.includes(id) && isSolo(mode)) return false;
  return rules[id] === true;
}

/** The modes on, in the step's order ('lives' included) – what the "N on" chip counts and the board's badges show. */
export const activeModes = (rules, mode = 'soullink') => MODE_IDS.filter((id) => modeOn(rules, id, mode));

/** Does a run with these rules use any mode 3.1 adds (so it needs 3.1 on every computer)? */
export const usesNewModes = (rules, mode = 'soullink') => NEW_MODES.some((id) => modeOn(rules, id, mode));

/** What the bomb's explosion costs: 'lives' only while the Lives rule is on, else 'run'. */
export const bombBlastOf = (rules) => (rules?.bombBlast === 'lives' && livesOn(rules) ? 'lives' : 'run');

/** A level cap with Tight caps: TIGHT_CAPS lower (never below 1); unchanged while the mode is off or there is no cap. */
export function tightCap(cap, rules) {
  if (!rules?.tightCaps || !Number.isFinite(cap) || cap <= 0) return cap;
  return Math.max(1, cap - TIGHT_CAPS);
}

/**
 * The rules after the host changed `patch` in the modes step: Tight caps switches level caps on (it lowers them – off
 * they would show nothing), the bomb's lives option falls back to "run over" without lives, numbers stay in range.
 */
export function withModeRules(rules, patch = {}, mode = 'soullink') {
  const r = { ...rules, ...patch };
  // (a solo Nuzlocke's caps are 'warn' | 'strict' – off is false)
  if (patch.tightCaps === true && !r.levelCaps) r.levelCaps = isSolo(mode) ? 'warn' : true;
  if (r.bombBlast !== 'lives' && r.bombBlast !== 'run') r.bombBlast = 'run';
  if (r.bombBlast === 'lives' && !livesOn(r)) r.bombBlast = 'run';
  if (r.bombLives !== undefined) r.bombLives = clampBombLives(r.bombLives);
  return r;
}

// ---- seeded draws ------------------------------------------------------------------------------------------------

/** FNV-1a of a string: a 32-bit seed. */
export function seedHash(s) {
  let h = 0x811c9dc5;
  for (const c of String(s)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** A deterministic random function [0, 1) from a seed (mulberry32). */
export function rngOf(seed) {
  let a = seedHash(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Index 0…n-1 drawn from `seed` for the purpose `salt` (the same seed draws independently for each salt). */
export const drawIndex = (n, seed, salt = '') => (n > 0 ? Math.floor(rngOf(`${seed}:${salt}`)() * n) % n : -1);

/** A fresh seed: 64 random bits as text (crypto where there is one). */
export function newSeed() {
  const c = globalThis.crypto;
  if (c?.getRandomValues) return Array.from(c.getRandomValues(new Uint32Array(2)), (x) => x.toString(36)).join('');
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

// ---- the state from the run document ------------------------------------------------------------------------------

/** The doc keys of the host's draws. */
export const DRAW_KEYS = { roulette: 'draw:roulette', bomb: 'draw:bomb', types: 'draw:types' };
export const LINK_PREFIX = 'draw:link:';
/** Every key a draw is kept under (what the host signs). */
export const isDrawKey = (k) => typeof k === 'string' && (k === DRAW_KEYS.roulette || k === DRAW_KEYS.bomb || k === DRAW_KEYS.types || (k.startsWith(LINK_PREFIX) && k.length > LINK_PREFIX.length && k.length < 90));

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

/**
 * What the modes read from a run document: `entries` is { key: { v, t } } (RunDoc.entries, or the stored doc the
 * server hands to the overlays), `slots` the run's players, `mode` its mode.
 * → { mode, slots, rules, pairs, encs, party, live, draws: { roulette, bomb, types, links }, stamp(key), since, status }
 */
export function modeState(entries, { slots = ['p1'], mode = 'soullink' } = {}) {
  const e = entries && typeof entries === 'object' ? entries : {};
  const val = (k) => {
    const x = e[k];
    return x && typeof x === 'object' && x.v !== undefined ? x.v : null;
  };
  const pairs = {};
  const encs = {};
  const party = {};
  const live = {};
  const links = {};
  for (const k of Object.keys(e)) {
    if (k.startsWith('pair:')) {
      const v = obj(val(k));
      if (v) pairs[k.slice(5)] = v;
    } else if (k.startsWith('enc:')) {
      const v = obj(val(k));
      if (v) encs[k.slice(4)] = v;
    } else if (k.startsWith(LINK_PREFIX)) {
      const v = obj(val(k));
      if (v) links[k.slice(LINK_PREFIX.length)] = v;
    }
  }
  for (const s of slots) {
    const p = val(`party:${s}`);
    party[s] = Array.isArray(p) ? p.filter((a) => typeof a === 'string') : [];
    live[s] = obj(val(`live:${s}`));
  }
  const stamp = (k) => (Number.isFinite(e[k]?.t) ? e[k].t : 0);
  return {
    mode, slots, rules: rulesWithDefaults(val('rules'), mode), pairs, encs, party, live,
    draws: { roulette: obj(val(DRAW_KEYS.roulette)), bomb: obj(val(DRAW_KEYS.bomb)), types: obj(val(DRAW_KEYS.types)), links },
    stamp, since: val('run:resumed') ? stamp('run:resumed') : 0, status: obj(val('run:status')),
    bouts: Object.fromEntries(slots.map((s) => [s, Number(obj(val(`bout:${s}`))?.n) || 0])),
    wild: Object.fromEntries(slots.map((s) => [s, obj(val(`wild:${s}`))])),
  };
}

const deadArea = (st, area) => st.pairs[area]?.state === 'dead';
const caught = (st, area, slot) => st.encs[`${area}:${slot}`]?.outcome === 'caught';

/**
 * The linked groups every player has in the team right now, alive, in the first player's team order (a solo run:
 * the team's Pokémon). What the roulette and the bomb pick from – "only team members".
 */
export function linkedTeam(st) {
  const [first, ...rest] = st.slots;
  const out = [];
  for (const area of st.party[first] || []) {
    if (out.includes(area) || deadArea(st, area)) continue;
    if (!st.slots.every((s) => caught(st, area, s))) continue;
    if (rest.every((s) => (st.party[s] || []).includes(area))) out.push(area);
  }
  return out;
}

/** The fewest badges any player has (a game's best count – an older savestate doesn't take one back). */
export function fewestBadges(st) {
  let min = Infinity;
  for (const s of st.slots) {
    const l = st.live[s];
    const n = Math.max(Number(l?.badges) || 0, Number(l?.badgesBest) || 0);
    if (n < min) min = n;
  }
  return Number.isFinite(min) ? min : 0;
}

/** Is a standing death's record newer than "play on" (the deaths before it don't end the run again)? */
/**
 * The doc time of a death as it was first recorded: the death record's `deadT` once something rewrote the record
 * (Random link marking it done – linkWrites), else the entry's own time. A rewrite is no new death: "play on" and the
 * lives rule must not count it as one (it would end the run again).
 */
export function deathStamp(st, area) {
  const t = Number(st.pairs[area]?.deadT);
  return t > 0 ? t : st.stamp(`pair:${area}`);
}
const afterResume = (st, area) => deathStamp(st, area) > st.since;

// ---- Hardcore Roulette --------------------------------------------------------------------------------------------

/** The team is full: every player has six linked groups in the team (solo: six Pokémon). */
export const rouletteReady = (st) => linkedTeam(st).length >= 6;

/** The roulette's pick if it stands: { area, seq, … } (null while the mode is off or nothing was drawn). */
export const roulettePick = (st) => (modeOn(st.rules, 'roulette', st.mode) && st.draws.roulette?.area ? st.draws.roulette : null);

/**
 * Must the host spin now? → null | 'full' (the team just filled up – the first spin) | 'badge' (every player has the
 * next badge – with "spin again after every badge") | 'gone' (the pick isn't there any more without having ended the
 * run: it died before it was drawn – a death that crossed the draw in the sync – or before "play on").
 * Never while the run is over, and only with someone to pick.
 */
export function rouletteDue(st) {
  if (!modeOn(st.rules, 'roulette', st.mode) || st.status) return null;
  const cands = linkedTeam(st);
  if (!cands.length) return null;
  const pick = st.draws.roulette;
  if (!pick?.area) return rouletteReady(st) ? 'full' : null;
  if (deadArea(st, pick.area) && !rouletteVerdict(st)) return 'gone';
  if (st.rules.rouletteRespin !== false && fewestBadges(st) > (Number(pick.badges) || 0)) return 'badge';
  return null;
}

/**
 * The roulette's draw: one of the linked groups in every team (`cands`, linkedTeam), from `seed`. → the value for
 * `draw:roulette` (without the host's signature): { area, cands, seed, seq, badges, reason, at, by } – `cands` are the
 * wheel's segments (everybody's wheel shows the same ones, in this order), `badges` the fewest badges now (the next spin
 * comes with one more). null without candidates.
 */
export function drawRoulette(st, seed, { reason = 'full', at = Date.now(), by = null } = {}) {
  const cands = linkedTeam(st);
  if (!cands.length) return null;
  const area = cands[drawIndex(cands.length, seed, 'roulette')];
  return { area, cands, seed: String(seed), seq: (Number(st.draws.roulette?.seq) || 0) + 1, badges: fewestBadges(st), reason, at, ...(by ? { by } : {}) };
}

/**
 * Has the roulette ended the run? The first standing death (by its doc time) of a group that was the pick when it died
 * (its record's `roulette`), newer than "play on" → { reason: 'roulette', area, by } – else null. Off: null.
 */
export function rouletteVerdict(st) {
  if (!modeOn(st.rules, 'roulette', st.mode)) return null;
  return firstDeath(st, (p) => Number.isInteger(p.roulette) && p.roulette > 0, 'roulette');
}

function firstDeath(st, test, reason) {
  let best = null;
  for (const [area, p] of Object.entries(st.pairs)) {
    if (p.state !== 'dead' || !test(p) || !afterResume(st, area)) continue;
    const t = deathStamp(st, area);
    if (!best || t < best.t || (t === best.t && area < best.area)) best = { area, t, by: p.by || null };
  }
  return best ? { reason, area: best.area, by: best.by } : null;
}

/**
 * The roulette's pick is out of a player's team at the start of a battle (`slot`, its team's areas `partyAreas`): that
 * counts as its death – boxing it is allowed until the next battle starts. → the area, or null.
 */
export function boxedPick(st, slot, partyAreas) {
  const pick = roulettePick(st);
  if (!pick || st.status || deadArea(st, pick.area) || !caught(st, pick.area, slot)) return null;
  return (partyAreas || []).includes(pick.area) ? null : pick.area;
}

// ---- the bomb -----------------------------------------------------------------------------------------------------

/** The bomb's carrier if it stands: { area, seq, … } (null while the mode is off or it wasn't placed). */
export const bombCarrier = (st) => (modeOn(st.rules, 'bomb', st.mode) && st.draws.bomb?.area ? st.draws.bomb : null);

/** Did the bomb explode with the death in `pair` (it carried the bomb when it died)? */
const blew = (p) => Number.isInteger(p?.bomb) && p.bomb > 0;

/**
 * Must the host move the bomb? → null | 'place' (no bomb yet, its carrier died, or it exploded – a new one goes onto
 * a team member) | 'jump' (a battle ended since it last moved: `bout:<slot>` counts each player's battles).
 */
export function bombDue(st) {
  if (!modeOn(st.rules, 'bomb', st.mode) || st.status) return null;
  const cands = linkedTeam(st);
  if (!cands.length) return null;
  const b = st.draws.bomb;
  if (!b?.area) return 'place';
  if (deadArea(st, b.area)) return 'place';
  // (it exploded on a Pokémon whose group lives on – Random link took a partner's Pokémon instead)
  if (Object.values(st.pairs).some((p) => p.state === 'dead' && p.bomb === b.seq)) return 'place';
  const seen = obj(b.bouts) || {};
  if (st.slots.some((s) => (st.bouts[s] || 0) > (Number(seen[s]) || 0))) return 'jump';
  return null;
}

/**
 * The bomb's draw: placed on any team member ('place'), or jumping to another one ('jump' – it stays where it is
 * when there is no other). → the value for `draw:bomb`: { area, from, cands, seed, seq, bouts, kind, at } or null.
 */
export function drawBomb(st, seed, { kind = 'place', at = Date.now() } = {}) {
  const team = linkedTeam(st);
  const from = st.draws.bomb?.area || null;
  const cands = kind === 'jump' ? team.filter((a) => a !== from) : team;
  if (!cands.length) {
    if (kind !== 'jump' || !from) return null;
    // (nobody else to jump to: it stays – the battles are counted, so it doesn't try again at once)
    return { ...st.draws.bomb, bouts: { ...st.bouts }, kind: 'stay', at };
  }
  const area = cands[drawIndex(cands.length, seed, `bomb:${kind}`)];
  return { area, from, cands, seed: String(seed), seq: (Number(st.draws.bomb?.seq) || 0) + 1, bouts: { ...st.bouts }, kind, at };
}

/**
 * Has the bomb ended the run? With "run over": the first standing death that carried the bomb, newer than "play on"
 * → { reason: 'bomb', area, by }. With "costs lives" the lives rule ends it (bombCosts) – null here.
 */
export function bombVerdict(st) {
  if (!modeOn(st.rules, 'bomb', st.mode) || bombBlastOf(st.rules) !== 'run') return null;
  return firstDeath(st, blew, 'bomb');
}

/**
 * The lives each standing death costs (shared/lives.mjs deathsIn → livesLeft): one, or `bombLives` for the death that
 * set off the bomb with "costs lives". Returns the deaths with `cost`.
 */
export function withBombCosts(deaths, rules, pairs) {
  if (!rules?.bomb || bombBlastOf(rules) !== 'lives') return deaths;
  const n = clampBombLives(rules.bombLives);
  return deaths.map((d) => (d.area !== undefined && blew(pairs?.[d.area]) ? { ...d, cost: n } : d));
}

// ---- Boss sudden death --------------------------------------------------------------------------------------------

/**
 * The games whose boss battles souldew tells for sure (docs/TESTED_GAMES.md › "Challenge modes"): the battle's trainer
 * is read live (shared/live/raidhp.mjs bossTrainerId, the same reader the raids use, checked in the running games) and
 * the bosses come from the game itself – Red/Blue and Crystal by trainer class (checked against the ROMs' trainer data),
 * FireRed/LeafGreen and Emerald by the class of the trainer in the ROM's trainer table (a randomizer keeps the classes).
 * Elsewhere the mode isn't offered.
 */
export const BOSS_GAMES = ['red_us', 'blue_us', 'crystal_us', 'firered_us', 'leafgreen_us', 'emerald_us'];
/**
 * The same games by their library (catalog) id – what a run's manifest (`game.id`) and the new-run wizard know them
 * by: the English releases (the catalog's German ones have ids of their own, pokemon-…-de, and stay out).
 */
export const BOSS_CATALOG_GAMES = {
  'pokemon-red': 'red_us', 'pokemon-blue': 'blue_us', 'pokemon-crystal': 'crystal_us',
  'pokemon-firered': 'firered_us', 'pokemon-leafgreen': 'leafgreen_us', 'pokemon-emerald': 'emerald_us',
};
/**
 * Can a run of game `gameId` (a catalog id, or the live tables' id) have Boss sudden death? `hack`: the run plays a ROM
 * hack (a catalog hack, a patch or one the player marked) – its trainers aren't the game's, so no.
 */
export const bossModeAvailable = (gameId, { hack = false } = {}) => !hack && (BOSS_GAMES.includes(gameId) || Object.hasOwn(BOSS_CATALOG_GAMES, gameId ?? ''));

/** Has a boss battle ended the run? The first standing death in one (its record's `boss`), newer than "play on". */
export function bossVerdict(st) {
  if (!modeOn(st.rules, 'bossDeath', st.mode)) return null;
  return firstDeath(st, (p) => p.boss === true, 'boss');
}

// ---- what a death sets off ----------------------------------------------------------------------------------------

/**
 * What markDead writes into the record of a death in `area` (on top of the death): which pick or carrier it was, a
 * boss battle (`boss` – the battle the death came in), and – Random link – that the host still has to draw the
 * victims (`relink: 'pending'`). Fields the modes don't set are null, so a death recorded again after an undo doesn't
 * keep an old mark.
 */
export function deathMarks(st, area, { boss = false, slot = null } = {}) {
  const pick = roulettePick(st);
  const bomb = bombCarrier(st);
  const relink = modeOn(st.rules, 'randomLink', st.mode) && st.slots.length > 1 && st.slots.includes(slot) && caught(st, area, slot);
  return {
    roulette: pick?.area === area ? Number(pick.seq) || 1 : null,
    bomb: bomb?.area === area ? Number(bomb.seq) || 1 : null,
    boss: modeOn(st.rules, 'bossDeath', st.mode) && !!boss ? true : null,
    relink: relink ? 'pending' : null,
  };
}

/** The reasons a mode ends a run, in the order they win (the roulette over the bomb on the same Pokémon). */
export const MODE_REASONS = ['roulette', 'boss', 'bomb'];

/** Has a mode ended the run? → { reason, area, by } of the first that holds (MODE_REASONS order), or null. */
export function modeVerdict(st) {
  return rouletteVerdict(st) || bossVerdict(st) || bombVerdict(st);
}

// ---- Type lottery -------------------------------------------------------------------------------------------------

/** The 17/18 types a lottery can draw (the game's own: no Fairy before Gen 6 unless a hack added it). */
export const TYPES = ['normal', 'fire', 'water', 'grass', 'electric', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'];

// The encounter methods that need something a new player doesn't have (a rod, Surf, Rock Smash, Headbutt …): left
// out of "early" – what's left is grass and caves.
const LATE_METHOD = /surf|rod|fish|rock smash|headbutt|swarm|honey|radar|dark grass|shaking|bubbl|horde|ambush|sos|dexnav/i;

/**
 * The types a player can catch early in their game, from its encounter tables and types (the randomizer's data, or
 * the ROM's – server/lib/wildtypes.mjs): every type of a wild Pokémon met in grass or a cave at or below `cap` (the
 * first gym leader's strongest Pokémon). `encounters`: [{ area, slots: [[species, min, max]] }], `typesOf(species)`.
 * Without a cap – or when that leaves fewer than three types – every type in the tables counts (`fallback`: true):
 * "early" can't be told reliably then. → { types: [...], fallback }
 */
export function earlyTypes(encounters, typesOf, cap = null) {
  const all = new Set();
  const early = new Set();
  for (const set of encounters || []) {
    const late = LATE_METHOD.test(String(set?.area || ''));
    for (const s of set?.slots || []) {
      const [sp, min] = s;
      const ts = (typesOf(sp) || []).map((t) => String(t).toLowerCase()).filter((t) => TYPES.includes(t));
      for (const t of ts) {
        all.add(t);
        if (!late && Number.isFinite(cap) && cap > 0 && Number(min) <= cap) early.add(t);
      }
    }
  }
  const order = (s) => TYPES.filter((t) => s.has(t));
  if (early.size >= 3) return { types: order(early), fallback: false };
  return { types: order(all), fallback: true };
}

/**
 * Must the host draw the types now? Yes once the mode is on, nothing was drawn yet and every player's pool is known
 * (`wild:<slot>` – each app sends its own game's) – or, by the host's "Spin now", with whatever is known.
 */
export function typesDue(st) {
  if (!modeOn(st.rules, 'typeLottery', st.mode) || st.status || st.draws.types?.types) return false;
  return st.slots.every((s) => Array.isArray(st.wild[s]?.types) && st.wild[s].types.length);
}

/** The pool a lottery for `slots` draws from: the types all of them have early (none in common: any of them has). */
function poolFor(st, slots) {
  const lists = slots.map((s) => (Array.isArray(st.wild[s]?.types) ? st.wild[s].types.filter((t) => TYPES.includes(t)) : null)).filter(Boolean);
  if (!lists.length) return { types: TYPES.slice(0, 17), fallback: true };
  const common = TYPES.filter((t) => lists.every((l) => l.includes(t)));
  if (common.length) return { types: common, fallback: slots.some((s) => st.wild[s]?.fallback) };
  return { types: TYPES.filter((t) => lists.some((l) => l.includes(t))), fallback: true };
}

/**
 * The type lottery's draw: one type for all players, or (SoulLink, "each player their own") one each – from the
 * types their games have early (earlyTypes). → the value for `draw:types`: { types: { all } | { p1, p2 … }, pools,
 * fallback, seed, at }.
 */
export function drawTypes(st, seed, { at = Date.now() } = {}) {
  const each = !isSolo(st.mode) && st.slots.length > 1 && st.rules.typeLotteryEach === true;
  const types = {};
  const pools = {};
  let fallback = false;
  for (const id of each ? st.slots : ['all']) {
    const p = poolFor(st, id === 'all' ? st.slots : [id]);
    pools[id] = p.types;
    fallback ||= p.fallback;
    types[id] = p.types[drawIndex(p.types.length, seed, `types:${id}`)];
  }
  return { types, pools, fallback, seed: String(seed), at };
}

/** The type `slot` must catch (null while the lottery is off or not drawn yet). */
export function lotteryType(st, slot) {
  if (!modeOn(st.rules, 'typeLottery', st.mode)) return null;
  const t = st.draws.types?.types;
  return (t && (t[slot] || t.all)) || null;
}

/**
 * The team members of `slot` that don't have the drawn type (either type of a dual type counts): [{ area, species }].
 * They used up their area, but may not be in the team – the team bar and the board warn, the log says it once.
 * `typesOf(species)` gives a Pokémon's types in the run's game.
 */
export function offTypeTeam(st, slot, typesOf) {
  const type = lotteryType(st, slot);
  if (!type) return [];
  const out = [];
  for (const area of st.party[slot] || []) {
    const e = st.encs[`${area}:${slot}`];
    if (!e?.species || deadArea(st, area)) continue;
    const ts = (typesOf(e.species) || []).map((t) => String(t).toLowerCase());
    if (ts.length && !ts.includes(type)) out.push({ area, species: e.species });
  }
  return out;
}

// ---- Random link (SoulLink) ---------------------------------------------------------------------------------------

/** An encounter's identity across a move: the game's key, else when it was entered. */
export const encId = (e) => (e?.key ? `k:${e.key}` : Number.isFinite(e?.at) ? `t:${e.at}` : null);

/**
 * The host's draw for a death under Random link: `area`'s group died because `by`'s Pokémon fell. For every other
 * player who had a Pokémon there (B), a random other Pokémon of their team (X, in area ξ) dies instead – B and the
 * Pokémon X was linked with become a pair (B's encounter moves to ξ, X's to `area`: the dead group). A player with
 * nobody else in the team loses B, as without the mode. → the value for `draw:link:<area>`: { area, by, diedAt,
 * victims: { slot: { area: ξ, x, b, xEnc, bEnc } }, seed, at } – `x`/`b` the encounters' identities (encId), the copies
 * for a repair. null when the death isn't one to draw for.
 */
export function drawLink(st, area, seed, { at = Date.now() } = {}) {
  const p = st.pairs[area];
  if (!modeOn(st.rules, 'randomLink', st.mode) || p?.state !== 'dead' || p.relink !== 'pending') return null;
  const by = p.by;
  const victims = {};
  for (const s of st.slots) {
    if (s === by) continue;
    const b = st.encs[`${area}:${s}`];
    if (b?.outcome !== 'caught') continue;
    const cands = (st.party[s] || []).filter((x) => x !== area && !deadArea(st, x) && caught(st, x, s) && encId(st.encs[`${x}:${s}`]));
    if (!cands.length || !encId(b)) continue;
    const xi = cands[drawIndex(cands.length, seed, `link:${s}`)];
    const xEnc = st.encs[`${xi}:${s}`];
    victims[s] = { area: xi, x: encId(xEnc), b: encId(b), xEnc, bEnc: b };
  }
  return { area, by, diedAt: p.diedAt ?? null, victims, seed: String(seed), at };
}

/** Is the link draw `rec` the one of the death that stands in its area now? */
export const linkActive = (st, rec) => !!rec && st.pairs[rec.area]?.state === 'dead' && (st.pairs[rec.area].diedAt ?? null) === (rec.diedAt ?? null);

/** Is the link draw of area `a` newer than the one of area `b`? By their doc times – equal ones by the area, the same on every computer. */
function linkNewer(st, a, b) {
  const ta = st.stamp(`${LINK_PREFIX}${a}`);
  const tb = st.stamp(`${LINK_PREFIX}${b}`);
  return ta > tb || (ta === tb && a > b);
}

/**
 * The writes that make the doc match an active link draw (idempotent – the host repeats it after a sync that wrote
 * over a moved encounter): per victim the two encounters in their places (by identity: the newest copy wherever it is
 * now, the draw's copy when it is gone), and the death record marked done – with the pick or carrier among the moved
 * Pokémon (the roulette's pick dying here ends the run, the bomb on X explodes). {} when everything is in place.
 * A newer link draw that still stands wins (as for unlinkWrites): the places it filled and the Pokémon it moved again
 * are left alone – else the two draws would write over each other for ever (3.3.1: the host's app froze).
 */
export function linkWrites(st, rec) {
  if (!linkActive(st, rec)) return {};
  const taken = new Set(); // `${area}:${slot}` and `${slot}|${encId}` a newer standing draw claims
  for (const [a, other] of Object.entries(st.draws.links)) {
    if (a === rec.area || !linkActive(st, other) || !linkNewer(st, a, rec.area)) continue;
    for (const [s, v] of Object.entries(other.victims || {})) taken.add(`${a}:${s}`).add(`${v.area}:${s}`).add(`${s}|${v.x}`).add(`${s}|${v.b}`);
  }
  const out = {};
  const pick = roulettePick(st);
  const bomb = bombCarrier(st);
  let roulette = null;
  let blast = null;
  for (const [s, v] of Object.entries(rec.victims || {})) {
    const here = st.encs[`${rec.area}:${s}`];
    const there = st.encs[`${v.area}:${s}`];
    const find = (id, copy) => (encId(here) === id ? here : encId(there) === id ? there : copy);
    const x = find(v.x, v.xEnc);
    const b = find(v.b, v.bEnc);
    const put = (area, id, e) => {
      if (!taken.has(`${area}:${s}`) && !taken.has(`${s}|${id}`)) out[`enc:${area}:${s}`] = e;
    };
    if (encId(here) !== v.x) put(rec.area, v.x, x);
    if (encId(there) !== v.b) put(v.area, v.b, b);
    if (pick?.area === v.area) roulette = Number(pick.seq) || 1;
    if (bomb?.area === v.area) blast = Number(bomb.seq) || 1;
  }
  const p = st.pairs[rec.area];
  const marks = { relink: 'done', ...(roulette && !p.roulette ? { roulette } : {}), ...(blast && !p.bomb ? { bomb: blast } : {}) };
  // (`deadT`: the death keeps the time it was recorded at – this rewrite comes later, maybe after "play on")
  if (Object.entries(marks).some(([k, v]) => p[k] !== v)) out[`pair:${rec.area}`] = { ...p, ...marks, deadT: deathStamp(st, rec.area) };
  return out;
}

/**
 * Undoing a death that Random link answered: the writes that put the moved encounters back (B into the area, X into
 * ξ), or { refused: 'later' } when the group B joined has died since, or a later link draw that still stands moved one
 * of the same Pokémon again (undo that one first), or {} when there is nothing to put back.
 */
export function unlinkWrites(st, area) {
  const rec = st.draws.links[area];
  if (!linkActive(st, rec)) return {};
  const ids = new Set();
  for (const v of Object.values(rec.victims || {})) {
    ids.add(v.x).add(v.b);
    // (the group B joined has died since – B with it: putting B back would bring it back to life)
    if (deadArea(st, v.area)) return { refused: 'later' };
  }
  for (const [a, other] of Object.entries(st.draws.links)) {
    if (a === area || !linkActive(st, other) || !linkNewer(st, a, area)) continue;
    if (Object.values(other.victims || {}).some((v) => ids.has(v.x) || ids.has(v.b))) return { refused: 'later' };
  }
  const out = {};
  for (const [s, v] of Object.entries(rec.victims || {})) {
    const here = st.encs[`${area}:${s}`];
    const there = st.encs[`${v.area}:${s}`];
    const find = (id, copy) => (encId(here) === id ? here : encId(there) === id ? there : copy);
    out[`enc:${area}:${s}`] = find(v.b, v.bEnc);
    out[`enc:${v.area}:${s}`] = find(v.x, v.xEnc);
  }
  return out;
}

/** Is the death in `area` still waiting for the host's Random link draw (its partners' Pokémon aren't dead yet)? */
export const relinkPending = (st, area) => modeOn(st.rules, 'randomLink', st.mode) && st.pairs[area]?.state === 'dead' && st.pairs[area].relink === 'pending';

// ---- Blame account (SoulLink) -------------------------------------------------------------------------------------

/**
 * Whose Pokémon caused which deaths: per player the standing deaths their own Pokémon set off (a group's `by` – under
 * Random link the player whose Pokémon fell first), and the bonus Pokémon they lost. → { [slot]: { deaths, areas } },
 * plus `verdict`: the player(s) with the most (all tied → none) and, when a mode or the lives ended the run, whose death
 * it was (`ender`).
 */
export function blameOf(st, extras = {}) {
  const out = Object.fromEntries(st.slots.map((s) => [s, { deaths: 0, areas: [] }]));
  for (const [area, p] of Object.entries(st.pairs)) {
    if (p.state !== 'dead' || !out[p.by]) continue;
    out[p.by].deaths++;
    out[p.by].areas.push(area);
  }
  for (const [k, x] of Object.entries(extras || {})) {
    const s = k.split(':')[0];
    if (x?.dead && out[s]) out[s].deaths++;
  }
  const max = Math.max(0, ...st.slots.map((s) => out[s].deaths));
  const top = max > 0 ? st.slots.filter((s) => out[s].deaths === max) : [];
  const st0 = st.status;
  const ender = st0?.state === 'failed' && st0.area && st.pairs[st0.area]?.by && out[st.pairs[st0.area].by] ? st.pairs[st0.area].by : null;
  return { players: out, top: top.length && top.length < st.slots.length ? top : [], max, ender };
}

// ---- for the overlays and the stream API --------------------------------------------------------------------------

/**
 * The modes as a stream may show them: what is on, the roulette's pick and when it spins again, the bomb's carrier,
 * the drawn types, whether a boss battle is on the line, the pending Random link draws and the blame tally. Plain data
 * – no seeds (a seed says nothing a stream needs), no randomizer spoilers (a type lottery's result is the run's rule).
 */
export function modesView(st, { boss = {} } = {}) {
  const on = activeModes(st.rules, st.mode);
  const pick = roulettePick(st);
  const bomb = bombCarrier(st);
  const types = modeOn(st.rules, 'typeLottery', st.mode) && st.draws.types?.types ? st.draws.types : null;
  const blame = st.mode === 'soullink' && st.slots.length > 1 ? blameOf(st) : null;
  const status = st.status?.state === 'failed' && MODE_REASONS.includes(st.status.reason) ? st.status.reason : null;
  return {
    on,
    roulette: modeOn(st.rules, 'roulette', st.mode) ? {
      area: pick?.area || null, seq: pick ? Number(pick.seq) || 1 : 0, at: pick?.at ?? null, cands: pick?.cands || [],
      respin: st.rules.rouletteRespin !== false, nextBadge: pick && st.rules.rouletteRespin !== false ? (Number(pick.badges) || 0) + 1 : null,
      reason: pick?.reason || null, ready: rouletteReady(st),
    } : null,
    bomb: modeOn(st.rules, 'bomb', st.mode) ? {
      area: bomb?.area || null, from: bomb?.from || null, seq: bomb ? Number(bomb.seq) || 1 : 0, at: bomb?.at ?? null, kind: bomb?.kind || null,
      blast: bombBlastOf(st.rules), lives: bombBlastOf(st.rules) === 'lives' ? clampBombLives(st.rules.bombLives) : null,
    } : null,
    types: modeOn(st.rules, 'typeLottery', st.mode) ? { types: types?.types || null, pools: types?.pools || null, at: types?.at ?? null, each: !!st.rules.typeLotteryEach && st.mode !== 'nuzlocke' } : null,
    boss: modeOn(st.rules, 'bossDeath', st.mode) ? { onTheLine: Object.fromEntries(st.slots.map((s) => [s, !!boss[s]])) } : null,
    tightCaps: modeOn(st.rules, 'tightCaps', st.mode) ? TIGHT_CAPS : 0,
    links: modeOn(st.rules, 'randomLink', st.mode) ? Object.values(st.draws.links).filter((r) => linkActive(st, r))
      .map((r) => ({ area: r.area, by: r.by, at: r.at ?? null, victims: Object.fromEntries(Object.entries(r.victims || {}).map(([s, v]) => [s, { area: v.area }])) })) : [],
    pending: Object.keys(st.pairs).filter((a) => relinkPending(st, a)),
    blame: blame ? { players: Object.fromEntries(Object.entries(blame.players).map(([s, v]) => [s, v.deaths])), top: blame.top, ender: blame.ender } : null,
    ended: status,
  };
}
