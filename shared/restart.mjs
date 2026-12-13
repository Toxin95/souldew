// "Start over": the build request for a fresh run with the same game, hack, randomizer options,
// seed mode, rules, mode and players as an old one – only the seeds are new. Pure, so it is testable;
// web/lib/restart.mjs gathers the inputs and sends it to POST /api/runs/build.
import { randomSeed } from './randomizer-options.mjs';
import { slotsOf, runMode, defaultRunName } from './slots.mjs';
import { pairMate } from './pair-titles.mjs';

/** "Lou & Noa" → "Lou & Noa #2" if that name is taken ("… #2" counts up from its base name). */
export function numberedName(base, runs) {
  const esc = base.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&');
  const re = new RegExp('^' + esc + '(?: #(\\d+))?$');
  const taken = (runs || []).map((r) => r.name?.match(re)).filter(Boolean).map((m) => Number(m[1]) || 1);
  return taken.length ? `${base} #${Math.max(...taken) + 1}` : base;
}

/**
 * The library ROMs a run (manifest or invite pack) is built from: those with its base ROM's CRC32. A 3DS game has no
 * CRC32 (the files are 1–4 GB, never read whole – its `base.crc` is null): the same game by its catalog id, else by its
 * game code – never just any 3DS file (every one of them has the CRC null).
 * With `rootOf` (joining a run) a plain run also takes another release of the game and then the other title of its
 * pair (shared/pair-titles.mjs) – in that order, the exact release first. A randomized original where every player
 * has their own world (ownWorldJoin) takes the same: that player's game is built from their own copy with the host's
 * randomizer settings and their seat's seed. "Same world for everyone" needs the exact release.
 */
export function baseRomsFor(m, roms, rootOf = null) {
  const crc = String(m?.base?.crc || '').toUpperCase();
  const plainJoin = !!(rootOf && m?.game?.id && !needsIdenticalRom(m));
  const randomJoin = !!(rootOf && m?.game?.id && ownWorldJoin(m));
  const host = plainJoin || randomJoin ? rootOf(m.game.id) : null;
  const mate = host ? pairMate(host) : null;
  // (not a hack: neither recognised by its checksum nor marked in the library – r.hackId / r.customHack)
  const unpatched = (r) => !r.hackId && !r.customHack && r.gameId;
  const ofMate = (exclude) => (mate ? (roms || []).filter((r) => !exclude.includes(r) && unpatched(r) && rootOf(r.gameId) === mate) : []);
  if (crc) {
    const exact = (roms || []).filter((r) => String(r.crc || '').toUpperCase() === crc);
    // Everybody plays their own game, so a plain run (no randomizer, no patch) works with any release of it: Rev 0 or
    // Rev 1, another region or language – and with the other title of a pair (HeartGold for a SoulSilver run). So does
    // a randomized run where every player has their own world (built from that player's own copy, the host's settings
    // and their seat's seed). "Same world for everyone" and patched runs need byte-identical ROMs. rootOf maps a
    // library ROM's catalog id to its main game (variants → their base).
    if (!plainJoin && !randomJoin) return exact;
    const same = (roms || []).filter((r) => !exact.includes(r) && unpatched(r) && rootOf(r.gameId) === host);
    return [...exact, ...same, ...ofMate([...exact, ...same])];
  }
  if (m?.game?.system !== '3ds') return [];
  const id = m.game.id;
  const code = String(m.game.code || '').toUpperCase();
  const fits = (roms || []).filter((r) => r.system === '3ds' && (id ? r.gameId === id : !!code && String(r.code || '').toUpperCase() === code));
  if (!mate) return fits;
  return [...fits, ...ofMate(fits).filter((r) => r.system === '3ds')];
}

/**
 * Randomized or patched runs: every player must build the same bytes, so only the exact base release fits. That
 * includes a ROM hack played from an already-patched ROM – no patch file, only the catalog hack (game.hackId) or the
 * name of a hack the catalog doesn't know (game.hackName, library "This is a ROM hack…").
 * (A randomized original may still be joined with the pair's other title – pairRandoOk.)
 */
export function needsIdenticalRom(m) {
  return !!(m?.randomizer?.enabled || m?.patch || m?.game?.hackId || m?.game?.hackName);
}

/** A ROM hack or patch file: only the very same patched game fits – never another edition, randomized or not. */
export function isHackRun(m) {
  return !!(m?.patch || m?.game?.hackId || m?.game?.hackName);
}

/**
 * A randomized original (no patch, no ROM hack). Every seat is built from a base ROM, the run's randomizer settings and
 * its seed (`randomizer.seeds[slot]`, stored in every player's run) – so it can always be rebuilt from exactly that
 * release. With every player in their own world (ownWorldJoin), a player may join with another release or the pair's
 * other title.
 */
export function pairRandoOk(m) {
  return !!(m?.randomizer?.enabled && !isHackRun(m));
}

/**
 * A randomized original where every player has their own world (not "Same world for everyone"): a player may join it
 * with another release of the game or the pair's other title – their game is their own copy with the run's settings
 * and their seat's seed (rebuildable from exactly that release: linkroms.mjs seatBaseOf).
 */
export function ownWorldJoin(m) {
  return pairRandoOk(m) && !sharedSeedOf(m);
}

/**
 * Joining with the other title of the run's pair (SoulSilver for the host's HeartGold): { host, yours, randomized } as
 * catalog ids of the main games, else null – the same title (any release) or a patched / ROM hack run is no pair join.
 * randomized: the run is randomized – the joining player gets the host's settings in a world of their own.
 */
export function pairJoin(m, rom, rootOf) {
  if (!rom?.gameId || rom.hackId || rom.customHack || !m?.game?.id || isHackRun(m) || (m.randomizer?.enabled && !ownWorldJoin(m))) return null;
  const host = rootOf(m.game.id);
  const yours = rootOf(rom.gameId);
  return yours !== host && pairMate(host) === yours ? { host, yours, randomized: !!m.randomizer?.enabled } : null;
}

/**
 * The catalog id a joining player's run is built for: their own title on a pair join (live tracking, cover, trophies
 * and the file name are then those of the game they play), else the host's, as before.
 */
export function joinGameId(m, rom, rootOf) {
  return pairJoin(m, rom, rootOf)?.yours || m?.game?.id || null;
}

/**
 * Does a run give every player the same randomized world (one seed for all)? The flag the run was built with; a run
 * without the flag (built before it existed) by its seeds: one seed for every player is the same world.
 */
export function sharedSeedOf(m) {
  const r = m?.randomizer;
  if (!r) return false;
  if (typeof r.sharedSeed === 'boolean') return r.sharedSeed;
  const seeds = Object.values(r.seeds && typeof r.seeds === 'object' ? r.seeds : {}).filter((x) => x != null).map(String);
  return seeds.length > 0 && seeds.every((x) => x === seeds[0]);
}

/**
 * The game a slot's file in this run was built from (the catalog id): a partner's seat built here from the pair's
 * other title says so in its output (`outputs[slot].gameId`), every other one is the run's game.
 */
export function builtGameOf(m, slot) {
  return m?.outputs?.[slot]?.gameId || m?.game?.id || null;
}

/** The old run's base name without a "#n" suffix. */
export const baseName = (name) => String(name || '').replace(/\s+#\d+$/, '').trim();

/**
 * Body for POST /api/runs/build that restarts `old` (a full run manifest) – its shiny rate too.
 * library: { roms, patches } from /api/library · runs: existing runs (for the "#n" name) ·
 * rules: the old run's current rules (doc `rules`; falls back to manifest.rules) ·
 * mySlot: which player of the old run is on this computer – slots (all 1–4 of them) stay as they were.
 * Throws (with .code) if the game or patch isn't in the library anymore.
 */
export function restartRequest(old, { library, runs, rules, mySlot = 'p1', gameTitle, seed = randomSeed } = {}) {
  const roms = library?.roms || [];
  const patches = library?.patches || [];
  const fits = baseRomsFor(old, roms);
  const rom = fits.find((r) => old.game?.id && r.gameId === old.game.id) || fits[0];
  if (!rom) throw Object.assign(new Error('The game of this run is not in your library anymore'), { code: 'no-rom' });
  let patch = null;
  if (old.patch) {
    patch = patches.find((p) => old.patch.sha1 && p.sha1 === old.patch.sha1)
      || patches.find((p) => old.patch.hackId && p.hackId === old.patch.hackId && (!p.expectedCrc || p.expectedCrc === rom.crc) && (!old.patch.sha1 || !p.sha1));
    if (!patch) throw Object.assign(new Error('The ROM hack of this run is not in your library anymore'), { code: 'no-patch' });
  }
  const randomizer = old.randomizer || {};
  // (the run's own seed model – a run from before the flag existed keeps the one its seeds show)
  const shared = sharedSeedOf(old);
  const mode = runMode(old);
  const slots = slotsOf(old);
  const s1 = seed();
  const seeds = Object.fromEntries(slots.map((s, i) => [s, shared || i === 0 ? s1 : seed()]));
  const players = Object.fromEntries(slots.map((s) => [s, { name: old.players?.[s]?.name || s.toUpperCase() }]));
  // (a partner's game built here from the pair's other title isn't rebuilt from ours – their own new game comes with
  // their join, and a link builds it again when needed)
  const built = Object.keys(old.outputs || {}).filter((s) => slots.includes(s) && builtGameOf(old, s) === (old.game?.id || null));
  const hackId = old.game?.hackId || old.patch?.hackId || null;
  return {
    romId: rom.id,
    patchId: patch?.id || null,
    values: randomizer.values || {},
    randomize: randomizer.enabled !== false,
    mode,
    seeds,
    sharedSeed: shared,
    players,
    // the slots this computer built before (normally all), at least my own
    buildFor: [...new Set([...built, slots.includes(mySlot) ? mySlot : slots[0]])].sort(),
    gameId: old.game?.id || null,
    gameTitle: gameTitle || old.patch?.name || old.game?.title || null,
    hackId,
    name: numberedName(baseName(old.name) || defaultRunName(players, mode), runs),
    rules: rules ?? old.rules ?? null,
    ...(old.shiny ? { shiny: old.shiny } : {}),
    // whoever starts the new attempt creates it – the host of the new run, who signs its rules (shared/hostrules.mjs)
    ...(mode === 'soullink' ? { host: slots.includes(mySlot) ? mySlot : slots[0] } : {}),
  };
}

// ---- several players pressing "New attempt" ------------------------------------------------------------------
// When a run ends, every player gets the "run is over" notice with a "New attempt" button. Each new run has its own
// room and secret (server/lib/build.mjs), so two players who both build one never meet again – the sync looks
// broken. The old run's document carries `run:restart` (key and its final shape { id, name, by, at, pack } are what
// 2.3.0 reads – keep them): before building, the one who restarts writes a claim { by, at, building, claim } there,
// and everyone else waits for that invite instead of building their own. Clicks at the same moment: the document's
// last-writer-wins merge picks the same claim on every computer, the others step back (and set their build aside).
// 2.3.0 ignores a claim (no id / pack) and keeps reading the final entry as before.

/** The old run's document key that announces its new attempt. */
export const RESTART_KEY = 'run:restart';
/** A claim nobody finished within this time (app closed or crashed mid-build) no longer blocks the others. */
export const CLAIM_TTL = 10 * 60000;
/** After claiming, wait this long before building: a claim made at the same moment elsewhere arrives meanwhile. */
export const CLAIM_SETTLE = 1500;

const isEntry = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const newClaim = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36);

/**
 * What "New attempt" should do in a run whose document holds `entry` (its `run:restart` value), for player `me`:
 *   { action: 'build' }                    nobody else restarted it – build the new run
 *   { action: 'join', offer }              another player's new run is ready – join it (offer = their entry)
 *   { action: 'open', id, name, by }       already joined that new run on this computer – open it
 *   { action: 'wait', by, byName, at }     another player is building it right now – their invite comes soon
 * runs: the runs on this computer ({ id }) · now: for the claim's age.
 */
export function restartPlan(entry, { me, runs = [], now = Date.now() } = {}) {
  if (!isEntry(entry)) return { action: 'build' };
  const built = typeof entry.id === 'string' && entry.id && isEntry(entry.pack);
  // our own finished new attempt: open it again rather than building yet another one (unless it was deleted here)
  if (entry.by === me) return built && (runs || []).some((r) => r?.id === entry.id) ? { action: 'open', id: entry.id, name: entry.name || '', by: entry.by } : { action: 'build' };
  if (built) {
    return (runs || []).some((r) => r?.id === entry.id) ? { action: 'open', id: entry.id, name: entry.name || '', by: entry.by } : { action: 'join', offer: entry };
  }
  const at = Number(entry.at);
  if (entry.building && Number.isFinite(at) && now - at < CLAIM_TTL) return { action: 'wait', by: entry.by, byName: entry.byName || null, at };
  return { action: 'build' };
}

/**
 * "New attempt" for a SoulLink with several players – claim, build, announce:
 *   doc      the old run's live document (null: not open / solo – then nothing is claimed or announced)
 *   entry    its saved `run:restart` value when there is no live document
 *   me       this computer's slot in the old run · byName: its player name (for the others' "X is building …")
 *   runs     the runs on this computer
 *   build()  builds the new run → { manifest, pack, … } (web/lib/restart.mjs restartRun)
 *   discard(id)  removes a new run that lost a race against another player's
 *   settle / wait(ms)  see CLAIM_SETTLE (tests pass shorter times)
 * → { started: <build result> } – or { plan } (restartPlan: join / open / wait) when another player's new attempt
 *   is the one to play; `discarded` names our own build that was set aside for it.
 */
export async function newAttempt({ doc = null, entry = null, me, byName = null, runs = [], build, discard = async () => {}, settle = CLAIM_SETTLE, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const read = () => (doc ? doc.get(RESTART_KEY) : entry) ?? null;
  const first = restartPlan(read(), { me, runs });
  if (first.action !== 'build') return { plan: first };
  if (!doc) return { started: await build() };
  const prev = read();
  const claim = newClaim();
  // another player's entry now wins over our claim → what to do instead (null: ours still stands)
  const lostTo = () => {
    const cur = read();
    if (!isEntry(cur) || cur.claim === claim) return null;
    const p = restartPlan(cur, { me, runs });
    return p.action === 'build' ? null : p;
  };
  doc.set(RESTART_KEY, { by: me, ...(byName ? { byName } : {}), at: Date.now(), building: true, claim });
  if (settle > 0) await wait(settle);
  const early = lostTo();
  if (early) return { plan: early };
  let res;
  try {
    res = await build();
  } catch (e) {
    // the build failed: our claim must not keep the others waiting (an earlier invite of ours stays)
    if (isEntry(read()) && read().claim === claim) doc.set(RESTART_KEY, isEntry(prev) && prev.id && prev.pack ? prev : null);
    throw e;
  }
  const late = lostTo();
  if (late) {
    await Promise.resolve(discard(res.manifest?.id)).catch(() => {});
    return { plan: late, discarded: res.manifest?.id || null };
  }
  doc.set(RESTART_KEY, { id: res.manifest.id, name: res.manifest.name, by: me, ...(byName ? { byName } : {}), at: Date.now(), pack: res.pack, claim });
  return { started: res };
}
