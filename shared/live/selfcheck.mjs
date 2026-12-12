// Runtime self-validation of what the live readers read: a value souldew shows has passed a check of its own, or it
// isn't shown – "right or not sure", never wrong. The live readers (shared/live/parse.mjs, location.mjs, gen67.mjs)
// call the checks here, and the play view keeps a SelfCheck per session that turns a feature "unsure" after a few
// failed reads in a row (with the reason in the diagnostics log and a hint in the play view: "not sure – please enter
// it by hand") instead of counting anything wrong.
//
// What is checked, and where:
// - Gen 1/2 team: every stat the game stored is recalculated from the species' base stats, the DVs and the stat
//   experience (pokered/pokecrystal CalcStat) – a memory table entry read at the wrong address (another language, a
//   hack that moved its RAM) gives numbers no Pokémon can have. Done by readGB with gbPartyCheck.
// - Gen 3–7 team: the data checksum of every slot (the readers turn a slot down that fails it: parse.mjs parsePk3,
//   pkMon, gen67.mjs pk6Mon) – partyVerdict turns the reader's answer into a pass or a failure.
// - Owner: the trainer id of the save data owns one of the team's Pokémon (ownerOk – Gen 3 badges, Gen 4 save data).
// - Place: the game's copy of the current map header must be one of the ROM's map headers (location.mjs reports it
//   through noteCheck).
// - Battle: the opponent's numbers must be ones a Pokémon can have (battleOk).
// All of it is a few comparisons per poll (the poll runs every 700 ms): test/selfcheck.test.mjs measures it.

/** Failed reads in a row before a feature counts as "unsure" (~4 s at 700 ms a poll). */
export const FAILS = 6;
/**
 * How long a run of failed reads that only say "not a team right now" (a struct being written, a count without its
 * Pokémon) must last before it counts: the games leave the team half-written for as long as the player takes – Red
 * counts the new Pokémon before the nickname screen and writes its data only after it (pokered _AddPartyMon), so the
 * whole naming screen reads that way. A misread that the checks can tell (stats no Pokémon has) counts after FAILS.
 */
export const SLOW_MS = 180000;
/** Good reads in a row before an unsure feature counts again. */
export const RECOVER = 4;

const u16be = (b, o) => (b[o] << 8) | b[o + 1];

// ---- Game Boy: stats recalculated -------------------------------------------------------------------------------

/** ceil(√n), capped at `cap` (255) – the stat experience bonus before its division by 4 (pokered CalcStat .statExpLoop). */
function statExpRoot(n, cap = 255) {
  if (n <= 0) return 0;
  let b = Math.ceil(Math.sqrt(n));
  while (b * b < n) b++;
  while (b > 1 && (b - 1) * (b - 1) >= n) b--;
  return Math.min(cap, b);
}

/**
 * A Game Boy stat (pokered/pokecrystal CalcStat): ⌊((base + DV) × 2 + ⌊ceil(√statExp) / 4⌋) × level / 100⌋ + 5 – HP adds
 * level + 10 instead of 5 –, never past 999.
 */
export function gbStat(base, dv, statExp, level, isHp = false, cap = 255) {
  const bonus = Math.floor(statExpRoot(statExp, cap) / 4);
  const v = Math.floor((((base + dv) * 2 + bonus) * level) / 100) + (isHp ? level + 10 : 5);
  return Math.min(999, v);
}

/**
 * Does a Game Boy party struct's stored stats fit its species? `d` = the party struct (pokered 44 bytes, pokecrystal
 * 48), `base` = the species' base stats in the game's order ([HP, Atk, Def, Spe, Special] in Gen 1, [HP, Atk, Def, Spe,
 * SpA, SpD] in Gen 2). The game stores the stats when they are recalculated (a level up, an evolution, a Pokémon taken
 * from the PC, a vitamin), and stat experience only grows after that – so every stored stat lies between the stat with no
 * stat experience and the stat with all of it now. → { ok: true } or { ok: false, stat, stored, lo, hi }.
 */
export function gbMonStatsOk(d, gen, base) {
  const dvAt = gen === 1 ? 0x1b : 0x15;
  const seAt = gen === 1 ? 0x11 : 0x0b;
  const stAt = gen === 1 ? 0x22 : 0x24;
  const level = gen === 1 ? d[0x21] : d[0x1f];
  const n = gen === 1 ? 5 : 6;
  if (!Array.isArray(base) || base.length < n || d.length < stAt + 2 * n) return { ok: true, skipped: true };
  const atk = d[dvAt] >> 4;
  const def = d[dvAt] & 15;
  const spe = d[dvAt + 1] >> 4;
  const spc = d[dvAt + 1] & 15;
  const dvs = [((atk & 1) << 3) | ((def & 1) << 2) | ((spe & 1) << 1) | (spc & 1), atk, def, spe, spc];
  for (let i = 0; i < n; i++) {
    const k = Math.min(i, 4); // (Gen 2: Special Attack and Special Defense share the Special DV and stat experience)
    const se = u16be(d, seAt + 2 * k);
    const stored = u16be(d, stAt + 2 * i);
    const lo = gbStat(base[i], dvs[k], 0, level, i === 0);
    // (the top end allows a bonus of 64 for the last few hundred points of stat experience – whether a game stops its
    // root at 255 or 256 there changes a stat by one at most, and a misread is off by far more)
    const hi = gbStat(base[i], dvs[k], se, level, i === 0, 256);
    if (stored < lo || stored > hi) return { ok: false, stat: i, stored, lo, hi };
  }
  return { ok: true };
}

/**
 * The team's verdict: `mons` = [{ d, species, isEgg }], `baseOf(species, gen)` → base stats or null (unknown: not
 * checked). A wrong address reads every Pokémon wrong, a Pokémon the game itself stored oddly (traded through the Time
 * Capsule, edited) only one: the team fails when more than half of the Pokémon checked fail – one alone when it is the
 * only one. → { ok, checked, failed, first? } (`first`: the first failure, for the diagnostics).
 */
export function gbPartyCheck(mons, gen, baseOf) {
  let checked = 0;
  let failed = 0;
  let first = null;
  if (typeof baseOf !== 'function') return { ok: true, checked, failed };
  for (const m of mons) {
    if (m.isEgg) continue;
    const base = baseOf(m.species, gen);
    if (!base) continue;
    const r = gbMonStatsOk(m.d, gen, base);
    if (r.skipped) continue;
    checked++;
    if (!r.ok) {
      failed++;
      first ||= { species: m.species, ...r };
    }
  }
  return { ok: !(failed > 0 && failed * 2 > checked), checked, failed, ...(first ? { first } : {}) };
}

/**
 * Base stats in the Game Boy games' order from the app's own data (shared/data/pokeapi.json: `baseStats` HP, Atk, Def,
 * SpA, SpD, Spe; `baseStatsGen` the values of older generations; `gen1Special` Gen 1's Special) → (species, gen) =>
 * array | null. For a game whose ROM couldn't be read (an external emulator): the retail games share their base stats in
 * every language.
 */
export function gbBaseFromApi(P) {
  if (!P?.baseStats) return null;
  const cache = new Map();
  return (species, gen) => {
    if (!(species >= 1 && species <= (gen === 1 ? 151 : 251))) return null;
    const key = gen * 1000 + species;
    if (cache.has(key)) return cache.get(key);
    const past = P.baseStatsGen?.[species];
    const k = past ? Object.keys(past).map(Number).sort((a, b) => a - b).find((x) => x >= gen) : undefined;
    const s = k !== undefined ? past[k] : P.baseStats[species];
    let out = null;
    if (Array.isArray(s) && s.length >= 6) {
      const [hp, atk, def, spa, spd, spe] = s;
      if (gen === 1) {
        const spc = P.gen1Special?.[species];
        out = Number.isInteger(spc) ? [hp, atk, def, spe, spc] : null;
      } else out = [hp, atk, def, spe, spa, spd];
    }
    cache.set(key, out);
    return out;
  };
}

/**
 * Base stats read from the ROM itself (shared/live/romtypes.mjs gbTypes `stats`: { species: [...] } in the game's own
 * order) → (species, gen) => array | null – a hack that changed a Pokémon's base stats is checked against its own.
 */
export function gbBaseFromRom(stats) {
  if (!stats || typeof stats !== 'object') return null;
  return (species) => (Array.isArray(stats[species]) ? stats[species] : null);
}

// ---- Gen 3–7: the readers' checksums -------------------------------------------------------------------------------

/**
 * A reader's answer (readLiveParty) as a check: { ok: true } for a team (its slots passed their checksums), { ok: false,
 * why, strong } for a read that failed (`strong`: the checks say the place holds no team at all – a stats mismatch –,
 * not only that it is being written), null when there is nothing to judge (no memory yet, the title screen).
 */
export function partyVerdict(res, check = null) {
  if (check?.party && check.party.ok === false) return { ok: false, why: check.party.why || 'party', strong: true };
  if (!res) return null;
  if (res.party) return { ok: true };
  if (res.invalid) return { ok: false, why: res.why || 'layout', strong: false };
  if (res.torn) return { ok: false, why: 'checksum', strong: false };
  return null;
}

// ---- owner and battle ----------------------------------------------------------------------------------------------

/** Does the save data's trainer (`otId`: the 32-bit id as hex, or a number) own one of the team's Pokémon? */
export function ownerOk(party, otId) {
  if (otId === null || otId === undefined || !party?.length) return false;
  const id = typeof otId === 'number' ? (otId >>> 0).toString(16) : String(otId).toLowerCase();
  return party.some((m) => String(m?.key || '').split('-')[2] === id || (Number.isInteger(m?.otId) && (m.otId >>> 0).toString(16) === id));
}

/** The highest National Dex number of each generation's games. */
const MAX_SPECIES = [0, 151, 251, 386, 493, 649, 721, 809];

/**
 * A battle read as one a Pokémon can be in: the opponent's species a real one (or a ROM hack's own), level 1–100,
 * maximum HP above 0 and at most 999 (Gen 1–7), HP at most its maximum. `fight` = readLiveBattle(). → { ok, why? }.
 */
export function battleOk(fight, gen = 0) {
  const e = fight?.enemy;
  if (!e) return { ok: true, none: true };
  if (!(e.level >= 1 && e.level <= 100)) return { ok: false, why: 'level' };
  if (!(e.maxHp > 0 && e.maxHp <= 999)) return { ok: false, why: 'maxHp' };
  if (!(e.hp >= 0 && e.hp <= e.maxHp)) return { ok: false, why: 'hp' };
  // (a hack's own Pokémon are numbered past FAKEMON – parse.mjs – and pass; a number between is none)
  const max = MAX_SPECIES[gen] || 1025;
  if (Number.isInteger(e.species) && e.species > max && e.species < 20000) return { ok: false, why: 'species' };
  return { ok: true };
}

// ---- reporting from the readers ------------------------------------------------------------------------------------

/** A reader's check result for this poll, kept in the live state (`state.check`) for the play view's SelfCheck. */
export function noteCheck(state, feature, ok, why = null, detail = null) {
  if (!state) return;
  const c = (state.check ||= {});
  c[feature] = ok ? { ok: true } : { ok: false, why, ...(detail ? { detail } : {}) };
}

/** The checks the readers left this poll – handed over once (state.check is emptied). */
export function takeChecks(state) {
  const c = state?.check || null;
  if (state) state.check = null;
  return c;
}

// ---- the session's verdict -----------------------------------------------------------------------------------------

/**
 * A session's self-check: one counter per feature. see(feature, verdict, now) with a verdict { ok, why, strong } (or
 * null: nothing to judge). A feature is "unsure" after FAILS `strong` failures in a row (a team whose stats no Pokémon
 * can have – counted from the start), or after FAILS failures of any kind in a row that went on for SLOW_MS (counted
 * once the feature passed in this session – before that, a failed read is the game not having a team yet); it counts
 * again after RECOVER good reads in a row.
 * status() says 'wait' for a feature that has only failed so far (not "unsure" – the game may not have a team yet),
 * with why its reads fail: it said 'ok' before, and a team that was never read looked like one that was (ticket #97).
 */
export class SelfCheck {
  constructor({ fails = FAILS, recover = RECOVER, slowMs = SLOW_MS } = {}) {
    this.fails = fails;
    this.recover = recover;
    this.slowMs = slowMs;
    this.f = {}; // feature → { bad: failures in a row, good: passes in a row, armed, unsure, why, why0 (before a pass) }
    this.last = '';
  }

  _of(feature) {
    return (this.f[feature] ||= { bad: 0, strong: 0, since: 0, good: 0, armed: false, unsure: false, why: null, why0: null });
  }

  /** One read's verdict for a feature (`now`: the read's time, ms). */
  see(feature, v, now = Date.now()) {
    if (!v) return;
    const s = this._of(feature);
    if (v.ok) {
      Object.assign(s, { armed: true, bad: 0, strong: 0, since: 0, why0: null });
      s.good++;
      if (s.unsure && s.good >= this.recover) Object.assign(s, { unsure: false, why: null });
      return;
    }
    if (!s.armed) s.why0 ||= v.why || 'check'; // (the first reason: one that changes every poll would flood the log)
    if (!s.armed && !v.strong) return;
    s.good = 0;
    if (!s.bad) s.since = now;
    s.bad++;
    if (v.strong) s.strong++;
    const sure = s.strong >= this.fails || (s.bad >= this.fails && now - s.since >= this.slowMs);
    if (sure && !s.unsure) Object.assign(s, { unsure: true, why: v.why || 'check' });
  }

  /** Can this feature's value be used (not unsure)? */
  usable(feature) {
    return !this.f[feature]?.unsure;
  }

  /** { feature: 'ok' | 'wait' | 'unsure' } for every feature seen, and why each unsure or waiting one is. */
  status() {
    const status = {};
    const why = {};
    for (const [k, s] of Object.entries(this.f)) {
      status[k] = s.unsure ? 'unsure' : s.armed ? 'ok' : 'wait';
      if (s.unsure) why[k] = s.why;
      else if (!s.armed && s.why0) why[k] = s.why0;
    }
    return { status, why };
  }

  /** The status, and whether it changed since the last call (for the diagnostics log). */
  changed() {
    const st = this.status();
    const sig = JSON.stringify(st);
    const ch = sig !== this.last;
    this.last = sig;
    return { ...st, changed: ch };
  }

  /** Back to the start (a resync, another game). */
  reset() {
    this.f = {};
    this.last = '';
  }
}
