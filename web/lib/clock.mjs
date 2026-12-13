// The game clock setting in the app (shared/clock.mjs): where a game's offset comes from and how it reads.
//   a run's game        the run's rules (`clock`) – in a SoulLink / Play together the host's call, read-only for the others
//   a game on its own   this computer's preference for that game (localStorage, by the game's key)
// The play view starts the game with it (player pages: ?clock=<minutes>) and offers it in the play menu
// (web/views/clockmenu.mjs); a change applies the next time the game starts – the menu can reopen it right away, where
// the player is ("where you left off").
import { clockMinutes, hasClock } from '/shared/clock.mjs';
import { familyOfGame } from '/shared/savefile.mjs';
import { isNuzlocke } from '/shared/slots.mjs';
import { gameById, hackById } from './data.mjs';
import { rules as runRules, allowedRulesPatch, logRulesChange } from './run.mjs';
import { canEditRules } from '/shared/hostrules.mjs';
import { writeHostRules } from './hostrules.mjs';
import { api } from './api.mjs';

const GAME_KEY = (key) => `sl-clock-${key}`;

/** A game played on its own: this computer's setting for it (0: the computer's time). */
export function gameClock(key) {
  try {
    return clockMinutes(JSON.parse(localStorage.getItem(GAME_KEY(key)) ?? '0'));
  } catch {
    return 0;
  }
}
export function setGameClock(key, v) {
  try {
    if (clockMinutes(v)) localStorage.setItem(GAME_KEY(key), JSON.stringify(clockMinutes(v)));
    else localStorage.removeItem(GAME_KEY(key));
  } catch {
    // private mode: this session only
  }
}

/** The play target's own key for its setting (a link session's page plays the run game of `soloKey`). */
const keyOf = (target) => target.soloKey || target.key;

/** The offset the target's game runs on now: the run's rule, or this computer's setting for the game. */
export function targetClock(target, { doc = null, manifest = null } = {}) {
  if (target?.runId) return doc && manifest ? clockMinutes(runRules(doc, manifest).clock) : 0;
  return target ? gameClock(keyOf(target)) : 0;
}

/** May this computer change it? A game on its own and a solo run: yes; another run: only the host's computer. */
export const canSetClock = (target, manifest) => !target?.runId || (!!manifest && canEditRules(manifest));

/**
 * Store a new setting `v` for the target's game: this computer's for a game on its own; the run's rule otherwise – as
 * the board changes a rule (a solo run in its doc, a SoulLink signed by the host's computer – only there), logged for
 * everyone (lib/run.mjs logRulesChange). Throws when this computer may not (another player's, the host's server busy).
 */
export async function saveClock(target, { doc = null, manifest = null, me = null } = {}, v) {
  const m = clockMinutes(v);
  if (!target?.runId) return setGameClock(keyOf(target), m);
  if (!doc || !manifest || !allowedRulesPatch({ clock: m }, manifest)) throw Object.assign(new Error('notHost'), { code: 'notHost' });
  const before = runRules(doc, manifest);
  if (clockMinutes(before.clock) === m) return undefined;
  const next = { ...(doc.get('rules') || {}), clock: m };
  delete next.discordWebhook;
  if (isNuzlocke(manifest)) {
    doc.set('rules', next);
    api.post(`/api/runs/${manifest.id}/meta`, { rules: next }).catch(() => {});
  } else {
    await writeHostRules(doc, manifest, next, me); // (signed by this computer's server – every other app checks it)
  }
  logRulesChange(doc, manifest, me, before, runRules(doc, manifest));
  return undefined;
}

/**
 * Has the target's game a clock to move (shared/clock.mjs hasClock)? The catalog game – or a ROM hack's base game – tells
 * the GBA and Game Boy games apart; a game souldew doesn't know: only a DS game (they all have the clock).
 */
export function targetHasClock(target, manifest = null) {
  if (!target) return false;
  const game = gameById(target.gameId);
  const hackId = target.hackId || (target.runId ? manifest?.game?.hackId : null);
  const family = familyOfGame(target.gameId) || familyOfGame(game?.variantOf) || familyOfGame(hackById(hackId)?.baseGameId);
  return hasClock(target.system, family);
}

export { clockLabel, clockPreview } from './clocktext.mjs';
