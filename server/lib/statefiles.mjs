// Save states of the built-in players on disk: <dir>/<key>-<slot>.state, plus a small JPEG (.jpg) and an info file
// (.json: party, core …) per state. Slots 1–8 are the player's, 99 is "where you left off", 96–98 keep older copies of 99.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const AUTO_SLOT = 99;
export const BACKUP_SLOTS = [98, 97, 96]; // newest first
export const BACKUP_EVERY = 10 * 60 * 1000;
export const STATE_EXT = ['state', 'jpg', 'json'];
/**
 * Cores whose states no player of this version loads any more – the fast player's Game Boy core before 3.0 (Gambatte;
 * since then SameBoy, docs/MULTIPLAYER.md › "Seamless"). Their states stay: a player who goes back to 2.x still has them.
 * The browser emulator's Game Boy core until 3.0.1 was Gambatte too (mGBA since 3.0.2); its states carry no core id, so
 * they are told by their bytes (gambatteState).
 */
export const RETIRED_CORES = new Set(['gambatte-native']);

const RASTATE = Buffer.from('RASTATE');
const WRAM_LABEL = Buffer.from('wram\0');
/**
 * Is this a state of the browser emulator's Gambatte? RetroArch's container ("RASTATE", a "MEM " chunk: 16 bytes), then
 * Gambatte's own format: version 0, 1 and its tagged sections – the work RAM's among them.
 */
export function gambatteState(bytes) {
  if (!bytes || bytes.length < 64 || !bytes.subarray(0, 7).equals(RASTATE)) return false;
  return bytes[16] === 0 && bytes[17] === 1 && bytes.indexOf(WRAM_LABEL, 18) > 0;
}
/** Where states of a retired core go when the automatic slots would replace them – kept, not listed. */
export const KEPT_DIR = 'previous-emulator';

export const statePath = (dir, key, slot, ext) => join(dir, `${key}-${slot}.${ext}`);
export const mtimeOf = (p) => {
  try {
    return Math.round(statSync(p).mtimeMs);
  } catch {
    return 0;
  }
};

/** The core a state was made with (its info file), or null. */
export function coreOf(dir, key, slot) {
  try {
    const c = JSON.parse(readFileSync(statePath(dir, key, slot, 'json'), 'utf8'))?.core;
    return typeof c === 'string' ? c : null;
  } catch {
    return null;
  }
}
function retired(dir, key, slot) {
  const p = statePath(dir, key, slot, 'state');
  if (!existsSync(p)) return false;
  const core = coreOf(dir, key, slot);
  if (RETIRED_CORES.has(core)) return true;
  if (core) return false;
  // (the start is enough: Gambatte's work RAM follows the cartridge RAM and video RAM – at ~50 KB; a DS state is MBs)
  let fd = null;
  try {
    fd = openSync(p, 'r');
    const head = Buffer.alloc(128 * 1024);
    return gambatteState(head.subarray(0, readSync(fd, head, 0, head.length, 0)));
  } catch {
    return false;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

/** A retired core's state out of the automatic slots into KEPT_DIR (name: key, slot and its time – nothing is replaced). */
function keep(dir, key, slot) {
  const at = mtimeOf(statePath(dir, key, slot, 'state'));
  mkdirSync(join(dir, KEPT_DIR), { recursive: true });
  for (const ext of STATE_EXT) {
    const from = statePath(dir, key, slot, ext);
    if (existsSync(from)) renameSync(from, join(dir, KEPT_DIR, `${key}-${slot}-${at}.${ext}`));
  }
}

/**
 * Before "where you left off" is replaced it becomes a backup – if the newest backup is ≥ 10 min older. A state of a
 * retired core (the Game Boy player before 3.0) is never lost on the way: in slot 99 it always becomes a backup – the
 * first game after the update would replace it within minutes otherwise – and a backup of one that would fall off the
 * end (slot 96) is kept in KEPT_DIR.
 */
export function rotateAutoState(dir, key) {
  const auto = mtimeOf(statePath(dir, key, AUTO_SLOT, 'state'));
  if (!auto) return;
  if (!retired(dir, key, AUTO_SLOT) && auto - mtimeOf(statePath(dir, key, BACKUP_SLOTS[0], 'state')) < BACKUP_EVERY) return;
  const move = (from, to) => {
    for (const ext of STATE_EXT) {
      if (existsSync(statePath(dir, key, from, ext))) renameSync(statePath(dir, key, from, ext), statePath(dir, key, to, ext)); // keeps the mtime
      else rmSync(statePath(dir, key, to, ext), { force: true });
    }
  };
  const last = BACKUP_SLOTS.at(-1);
  if (retired(dir, key, last)) keep(dir, key, last);
  for (let i = BACKUP_SLOTS.length - 1; i > 0; i--) move(BACKUP_SLOTS[i - 1], BACKUP_SLOTS[i]);
  move(AUTO_SLOT, BACKUP_SLOTS[0]);
}
