// Which player of a run plays on this computer – kept in the run folder too (ticket #58: a run folder copied to a new
// computer lost its progress; the choice lived only in the page's storage, a fresh install guessed p1 / p2 and showed
// another player's save). runs/<id>/me.json = { installs: { [install id]: { slot, at } } }: one entry per installation,
// so two computers that share a run folder (a cloud folder, a copy back and forth) never take each other's choice. A
// copy on a new computer has no entry of its own: the page asks "Which player are you?" – with the player the other
// computer played as offered first.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { DATA_DIR, DEV } from './paths.mjs';
import { runDir, readManifest } from './build.mjs';
import { writeFileAtomic, httpError } from './fsutil.mjs';
import { slotsOf } from '../../shared/slots.mjs';

/** This installation's id: made once, kept in the data folder (a whole data folder moved along keeps it – and its choices). */
export const INSTALL_ID_FILE = join(DATA_DIR, DEV ? 'runs/.install-id' : 'install-id.txt');
const ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
let cached = null;
export function installId({ file = INSTALL_ID_FILE, random = randomBytes } = {}) {
  if (cached?.file === file) return cached.id;
  let id = null;
  try {
    const kept = readFileSync(file, 'utf8').trim();
    if (ID_RE.test(kept)) id = kept;
  } catch {
    // none yet
  }
  if (!id) {
    id = random(12).toString('base64url');
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `${id}\n`);
    } catch {
      // (a read-only folder: this session's id only – the page's own storage still remembers the choice)
    }
  }
  cached = { file, id };
  return id;
}

const meFile = (runId) => join(runDir(runId), 'me.json');

function readInstalls(runId) {
  try {
    const j = JSON.parse(readFileSync(meFile(runId), 'utf8'));
    return j && typeof j.installs === 'object' && j.installs ? j.installs : {};
  } catch {
    return {};
  }
}

/**
 * This computer's player of run `m` from its folder: { slot (or null), others: [{ slot, at }] } – others: the players
 * other installations recorded (newest first; a copied folder brings the old computer's), only slots the run has.
 */
export function myRunSlot(m, { install = installId() } = {}) {
  const slots = slotsOf(m);
  const all = readInstalls(m.id);
  const mine = all[install]?.slot;
  const others = Object.entries(all).filter(([k, v]) => k !== install && slots.includes(v?.slot))
    .map(([, v]) => ({ slot: v.slot, at: Number(v.at) || 0 })).sort((a, b) => b.at - a.at);
  return { slot: slots.includes(mine) ? mine : null, others };
}

/** Remember that `slot` plays run `runId` on this computer. → myRunSlot(). Throws for a slot the run doesn't have. */
export function setMyRunSlot(runId, slot, { install = installId(), now = Date.now() } = {}) {
  const m = readManifest(runId);
  if (!m) throw httpError(404, 'Run not found', 'runNotFound');
  if (!slotsOf(m).includes(slot)) throw httpError(400, 'This run has no such player', 'badSlot');
  const all = readInstalls(runId);
  if (all[install]?.slot !== slot) {
    all[install] = { slot, at: now };
    if (existsSync(runDir(runId))) writeFileAtomic(meFile(runId), JSON.stringify({ installs: all }, null, 2));
  }
  return myRunSlot(m, { install });
}
