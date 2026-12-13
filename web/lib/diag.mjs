// Diagnostics: a small in-memory log of what the live tracker and the turbo mixer decided, so a player can save
// it (Help › "Save diagnostics") and send it along with a bug report. Nothing leaves the computer on its own, and
// no ROM, save or invite data goes in – only readings like species, levels, song keys and the mixer's choices.

const MAX = 4000; // entries kept per kind
const logs = new Map();
const t0 = Date.now();

/** Records one entry of `kind` ('battle', 'music', …). Cheap enough to call on every poll. */
export function diag(kind, data) {
  let l = logs.get(kind);
  if (!l) logs.set(kind, (l = []));
  l.push({ t: Date.now() - t0, ...data });
  if (l.length > MAX) l.splice(0, l.length - MAX);
}

/** The entries of one kind recorded so far (a copy), oldest first. */
export function diagEntries(kind) {
  return [...(logs.get(kind) || [])];
}

/** Everything recorded so far, oldest first per kind, plus `extra` (app version, game …). */
export function diagDump(extra = {}) {
  return { format: 'souldew/diagnostics@1', startedAt: new Date(t0).toISOString(), savedAt: new Date().toISOString(), ...extra, logs: Object.fromEntries(logs) };
}

/**
 * Why DS, GBA and Game Boy games may run in the browser player without the fast player ever being tried (ticket #84:
 * fast-forward stuck at ~1.2× on a DS game, 4× and more as soon as a link session – which always takes the fast part –
 * had run): `tools` as /api/diagnostics/players gives it (native.tools). Notes for the top of the diagnostics file.
 */
export function fastPlayerNotes(tools) {
  if (!tools) return [];
  if (tools.setting === false) return ['fast player: switched off (Settings › Play › Player › “Fast player for DS, GBA and Game Boy”) – DS, GBA and Game Boy games run in the slower browser player'];
  if (tools.missing === 'host') return [`fast player: its program is missing from this install – DS, GBA and Game Boy games run in the slower browser player${tools.engine ? ' (the link host is there, so link sessions are fast)' : ''}; an antivirus may have removed it. Fix: reinstall souldew and allow it in the antivirus`];
  const gone = Object.entries(tools.cores || {}).filter(([, ok]) => !ok).map(([sys]) => sys);
  return gone.length ? [`fast player: the emulator for ${gone.join(', ')} is missing from this install – those games run in the slower browser player; an antivirus may have removed it. Fix: reinstall souldew and allow it in the antivirus`] : [];
}
