// One-click "Start over": build a new run from an old one (same settings, rules, mode and players, new seeds).
import { api } from './api.mjs';
import { gameById, hackById, gameTitle } from './data.mjs';
import { restartRequest } from '/shared/restart.mjs';
import { slotsOf } from '/shared/slots.mjs';

/**
 * Which player of run `m` is on this computer, when it is known – only a slot the run has: the run folder's record for
 * this computer (server/lib/runme.mjs, `m.me` from the server – ticket #58), else what the app stored via setMe, else
 * the only player of a solo run. null: not known (a run folder copied from another computer) – ask, don't guess.
 */
export function knownSlotIn(m) {
  const slots = slotsOf(m);
  if (slots.includes(m?.me?.slot)) return m.me.slot;
  try {
    const s = JSON.parse(globalThis.localStorage?.getItem(`sl-me-${m.id}`) ?? 'null');
    if (slots.includes(s)) return s;
  } catch { /* private mode, garbage */ }
  return slots.length === 1 ? slots[0] : null;
}

/**
 * The player to offer first when it isn't known: the one another computer played this run as (the run folder came
 * from there), else the host p1 – an imported invite the first player after them.
 */
export function likelySlotIn(m) {
  const slots = slotsOf(m);
  const other = (m?.me?.others || []).find((o) => slots.includes(o.slot))?.slot;
  return other || (m?.imported && slots.length > 1 ? 'p2' : 'p1');
}

/**
 * Which player of run `m` is on this computer (knownSlotIn) – without a known choice the likely one (lists of runs,
 * trophies: the open run asks instead, web/app.mjs).
 */
export const mySlotIn = (m) => knownSlotIn(m) || likelySlotIn(m);

/**
 * Restart `oldManifest` (full manifest or just { id }) as a new run and build its games.
 * opts.rules: the old run's live doc rules (else they are read from its saved doc / manifest).
 * opts.introSave: this computer's player starts from the intro save kept for the game (if there is one).
 * Resolves to { manifest, pack, mySlot, log }: the new full manifest, its invite pack
 * (what the other players import) and the slot this computer plays – the others keep theirs.
 * The caller should setRunId / setMe(mySlot, manifest.id) / reloadStatus afterwards.
 */
export async function restartRun(oldManifest, opts = {}) {
  const old = await api.get(`/api/runs/${oldManifest.id}`);
  const [library, status, doc] = await Promise.all([
    api.get('/api/library'),
    opts.runs ? null : api.get('/api/status').catch(() => null),
    opts.rules !== undefined ? null : api.get(`/api/runs/${old.id}/doc`).catch(() => null),
  ]);
  const mySlot = mySlotIn(old);
  const hack = old.game?.hackId ? hackById(old.game.hackId) : null;
  const game = old.game?.id ? gameById(old.game.id) : null;
  const body = restartRequest(old, {
    library,
    runs: opts.runs || status?.runs || [],
    // doc entries are { v, t, by }; a rules change from the partner may not be in the manifest yet
    rules: opts.rules !== undefined ? opts.rules : doc?.rules?.v ?? undefined,
    mySlot,
    gameTitle: hack?.name || (game ? gameTitle(game) : null),
  });
  // "Start from my intro save" (server/lib/introsave.mjs): only this computer's player, only their own save
  const res = await api.post('/api/runs/build', opts.introSave ? { ...body, introSave: true, introSlot: mySlot } : body);
  // The Discord webhook is local (not part of the rules): carry this computer's over to the new run.
  try {
    const { webhook } = await api.get(`/api/runs/${old.id}/discord`);
    if (webhook) await api.put(`/api/runs/${res.manifest.id}/discord`, { webhook });
  } catch {
    // no webhook / old run gone – nothing to carry over
  }
  const manifest = await api.get(`/api/runs/${res.manifest.id}`);
  return { manifest, pack: manifest.pack, mySlot, log: res.log };
}
