// Which file on this computer plays each seat of a link session (docs/MULTIPLAYER.md › "Saves, ROMs and the tracker").
// ROMs never travel: every seat's game must be here, byte-identical (SHA-1) to the one that seat's player plays.
//   1. the run's own build for that slot (randomized / patched runs build every player's game from its seat's seed –
//      a randomized seat played with the pair's other title is built from a copy of that title: seatBase),
//   2. any other build of the run with that SHA-1 (a plain run where both play the same file: my own copy),
//   3. a file the player picked for it earlier ("Pick your copy of FireRed", remembered per SHA-1 in the run folder),
//   4. a library ROM with the partner's CRC32 (plain runs only – the CRC comes with the partner's SHA-1), confirmed by
//      its SHA-1; one inside a zip is unpacked into the run folder first.
// Nothing here trusts a path from a page: the server resolves every seat itself and only by SHA-1.
import { existsSync, statSync, readFileSync, mkdirSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { createHash } from 'node:crypto';
import { needsIdenticalRom, baseRomsFor, pairRandoOk, builtGameOf } from '../../shared/restart.mjs';
import { pairMate } from '../../shared/pair-titles.mjs';
import { writeFileAtomic } from './fsutil.mjs';

const PICKS = 'link-roms.json';
const shaCache = new Map();

/** SHA-1 of a file (hex), cached by path + size + mtime – a DS game is hundreds of MB. null when it's not there. */
export function sha1OfFile(p, { fs = { existsSync, statSync, readFileSync } } = {}) {
  if (!p || !fs.existsSync(p)) return null;
  const st = fs.statSync(p);
  const k = `${p}\0${st.size}\0${st.mtimeMs}`;
  if (!shaCache.has(k)) {
    if (shaCache.size > 200) shaCache.delete(shaCache.keys().next().value);
    shaCache.set(k, createHash('sha1').update(fs.readFileSync(p)).digest('hex'));
  }
  return shaCache.get(k);
}

/** A run build's SHA-1 as the build recorded it (no hashing a DS game of hundreds of MB while a game streams), else
 *  hashed. */
function buildSha1(manifest, slot, path, opts) {
  const rec = manifest?.outputs?.[slot]?.sha1;
  if (okSha(rec) && path && (opts.fs?.existsSync || existsSync)(path)) return rec.toLowerCase();
  return sha1OfFile(path, opts);
}

/**
 * What this computer says about its own seat `slot`: the file, its SHA-1 and – for a plain run, where the file is the
 * library ROM as it is – its CRC32 (lets partners find their copy of it in their library without hashing everything).
 * A randomized original also says what the seat is built from (`base`: { game, crc } – the catalog id and its base
 * ROM's CRC32): a partner who plays the pair's other title builds this seat from their own copy of that release.
 */
export function ownSeat(manifest, slot, runFile, opts = {}) {
  const name = manifest?.outputs?.[slot]?.rom;
  const path = typeof name === 'string' ? runFile(manifest.id, name) : null;
  const sha1 = path ? buildSha1(manifest, slot, path, opts) : null;
  if (!sha1) return { path: null, sha1: null, crc: null, base: null };
  const crc = !needsIdenticalRom(manifest) && manifest.base?.crc ? String(manifest.base.crc).toUpperCase() : null;
  return { path, sha1, crc, base: seatBaseOf(manifest, slot) };
}

/** What a randomized original's seat is built from: { game, crc } (ownSeat), else null. */
export function seatBaseOf(manifest, slot) {
  if (!pairRandoOk(manifest)) return null;
  const game = builtGameOf(manifest, slot);
  const crc = String(manifest.outputs?.[slot]?.baseCrc || manifest.base?.crc || '').toUpperCase();
  return game ? { game, crc: /^[0-9A-F]{8}$/.test(crc) ? crc : null } : null;
}

/**
 * Does this computer play its own world off the host's base ROM (a randomized own-world run joined with another
 * release or the pair's other title – build.mjs `hostBase`)? Then a partner's souldew that doesn't announce what its
 * seat is built from (before this version) would build this computer's seat from the host's game – the link can't work.
 */
export function offHostBase(manifest) {
  const h = manifest?.hostBase;
  if (!h || !pairRandoOk(manifest)) return false;
  const crc = String(manifest.base?.crc || '').toUpperCase();
  return (manifest.game?.id || null) !== (h.game || null) || crc !== String(h.crc || '').toUpperCase();
}

/**
 * A partner's announced `base` ({ game, crc }) as far as this run takes it: the run's own title or the other title of
 * its pair (a randomized original only), a CRC32 of 8 hex digits or none (a 3DS game) – else null (the run's own base).
 * `rootOf` maps a catalog id to its main game.
 */
export function cleanSeatBase(manifest, base, rootOf = (id) => id) {
  if (!pairRandoOk(manifest) || !base || typeof base !== 'object') return null;
  const game = typeof base.game === 'string' && /^[a-z0-9-]{1,64}$/.test(base.game) ? base.game : null;
  const crc = typeof base.crc === 'string' && /^[0-9a-f]{8}$/i.test(base.crc) ? base.crc.toUpperCase() : null;
  const own = manifest.game?.id ? rootOf(manifest.game.id) : null;
  if (!game || !own) return null;
  const root = rootOf(game);
  if (root !== own && pairMate(own) !== root) return null;
  return { game, crc };
}

/** The files picked for partners' games in this run: { sha1: { path } }. */
export function loadPicks(dir, { fs = { readFileSync } } = {}) {
  try {
    const j = JSON.parse(fs.readFileSync(join(dir, PICKS), 'utf8'));
    return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  } catch {
    return {};
  }
}
export function savePick(dir, sha1, path) {
  const picks = loadPicks(dir);
  picks[sha1] = { path, at: new Date().toISOString() };
  mkdirSync(dir, { recursive: true });
  writeFileAtomic(join(dir, PICKS), JSON.stringify(picks, null, 2));
}

const okSha = (s) => typeof s === 'string' && /^[0-9a-f]{40}$/i.test(s);

/**
 * The file for seat `slot` whose SHA-1 is `sha1`, or null. `deps`: { runFile(runId, name), dir (the run folder),
 * libraryRoms: [{ id, file, container, crc, system }], extract(rom) → path (a zipped ROM unpacked), fs }.
 * Returns { path, how: 'build' | 'same' | 'picked' | 'library' }.
 */
export function resolveSeat(manifest, slot, sha1, crc, deps) {
  if (!okSha(sha1)) return null;
  const want = sha1.toLowerCase();
  const { runFile, dir, libraryRoms = [], extract = null } = deps;
  const opts = deps.fs ? { fs: deps.fs } : {};
  const outs = manifest?.outputs || {};
  const own = outs[slot]?.rom ? runFile(manifest.id, outs[slot].rom) : null;
  if (own && buildSha1(manifest, slot, own, opts) === want) return { path: own, how: 'build' };
  for (const [s, o] of Object.entries(outs)) {
    if (s === slot || typeof o?.rom !== 'string') continue;
    const p = runFile(manifest.id, o.rom);
    if (p && buildSha1(manifest, s, p, opts) === want) return { path: p, how: 'same' };
  }
  const pick = dir ? loadPicks(dir, opts)[want] : null;
  if (pick?.path && sha1OfFile(pick.path, opts) === want) return { path: pick.path, how: 'picked' };
  const c = typeof crc === 'string' && /^[0-9a-f]{8}$/i.test(crc) ? crc.toUpperCase() : null;
  if (c) {
    for (const r of libraryRoms) {
      if (String(r.crc || '').toUpperCase() !== c) continue;
      const p = r.container ? (extract ? extract(r) : null) : r.file;
      if (p && sha1OfFile(p, opts) === want) {
        if (dir) savePick(dir, want, p);
        return { path: p, how: 'library' };
      }
    }
  }
  return null;
}

/**
 * A library ROM the player picked for a partner's seat: its file (a zipped one unpacked into the run folder) when its
 * SHA-1 is the partner's, else null. Remembered for the next sessions.
 */
export function pickSeat(rom, sha1, { dir, extract, fs } = {}) {
  if (!rom || !okSha(sha1)) return null;
  const p = rom.container ? extract?.(rom) : rom.file;
  if (!p || sha1OfFile(p, fs ? { fs } : {}) !== sha1.toLowerCase()) return null;
  if (dir) savePick(dir, sha1.toLowerCase(), p);
  return p;
}

/** Where a zipped library ROM is unpacked for a link session: in the run folder, named after its file inside the zip and
 *  its CRC32 (two zips with a same-named entry of different games don't share one file). */
export function extractTarget(dir, rom) {
  const ext = extname(rom.entry || rom.name || '') || `.${rom.system || 'rom'}`;
  const safe = basename(String(rom.entry || rom.name || 'game')).replace(/[^\w.-]+/g, '_').slice(0, 60);
  const crc = /^[0-9a-f]{8}$/i.test(String(rom.crc || '')) ? `-${String(rom.crc).toUpperCase()}` : '';
  return join(dir, `link-${safe.replace(/\.[^.]+$/, '')}${crc}${ext}`);
}

/**
 * The library ROM a partner's seat is built from: with `seatBase` (cleanSeatBase – the partner plays the pair's other
 * title, or says which release their seat is built from) a copy of exactly that release (a 3DS game: that title), else
 * the run's own base ROM. null when there's none.
 */
export function seatRomFor(manifest, roms = [], seatBase = null, rootOf = (id) => id) {
  const own = manifest.game?.id ? rootOf(manifest.game.id) : null;
  if (seatBase && (rootOf(seatBase.game) !== own || seatBase.crc)) {
    const plain = (r) => !r.hackId && !r.customHack;
    if (seatBase.crc) return roms.find((r) => plain(r) && String(r.crc || '').toUpperCase() === seatBase.crc) || null;
    return roms.find((r) => plain(r) && r.system === manifest.game?.system && r.gameId && rootOf(r.gameId) === rootOf(seatBase.game)) || null;
  }
  const fits = baseRomsFor(manifest, roms);
  return fits.find((r) => manifest.game?.id && r.gameId === manifest.game.id) || fits[0] || null;
}

/**
 * The build request that makes partner `slot`'s game on this computer (a randomized or patched run joined before
 * every player's game was built here, or a partner who plays the pair's other title): the run's own settings and
 * seeds, only that slot – from that partner's edition (`seatBase`, cleanSeatBase) when given. Throws (.code) when the
 * base ROM or the patch isn't in the library. `titleOf(gameId)`: a catalog title (the file's name).
 */
export function partnerBuildRequest(manifest, slot, { roms = [], patches = [] } = {}, { seatBase = null, rootOf = (id) => id, titleOf = () => null } = {}) {
  const rom = seatRomFor(manifest, roms, seatBase, rootOf);
  if (!rom) throw Object.assign(new Error('The game of this run is not in your library'), { code: 'no-rom' });
  const other = !!(seatBase && rootOf(seatBase.game) !== rootOf(manifest.game?.id || ''));
  let patch = null;
  if (manifest.patch) {
    patch = patches.find((p) => manifest.patch.sha1 && p.sha1 === manifest.patch.sha1)
      || patches.find((p) => manifest.patch.hackId && p.hackId === manifest.patch.hackId && !manifest.patch.sha1);
    if (!patch) throw Object.assign(new Error('The ROM hack of this run is not in your library'), { code: 'no-patch' });
  }
  const r = manifest.randomizer || {};
  return {
    runId: manifest.id, romId: rom.id, patchId: patch?.id || null, values: r.values || {}, randomize: r.enabled !== false,
    seeds: r.seeds || {}, sharedSeed: !!r.sharedSeed, players: manifest.players, name: manifest.name, mode: manifest.mode,
    buildFor: [slot], expectedOutputs: manifest.expectedOutputs || null, gameId: other ? rootOf(seatBase.game) : manifest.game?.id || null,
    hackId: manifest.game?.hackId || null, hackName: manifest.game?.hackName || undefined, partnerSeat: true,
    ...(other && titleOf(rootOf(seatBase.game)) ? { gameTitle: titleOf(rootOf(seatBase.game)) } : {}),
  };
}
