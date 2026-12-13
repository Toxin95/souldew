// "Enjoying souldew? A star on GitHub helps" (web/views/starask.mjs): one quiet question, at most once per install, never
// to someone who just installed the app. Owner, 05.12.26: about 10,000 players a week, 66 stars – most players simply
// don't know a star helps others find souldew.
//
// Who gets it – only after real use, from what the app keeps anyway:
//   · souldew was opened on at least MIN_DAYS different days (counted here, in config.json: starAsk.days), and
//   · at least one run has a catch (status.runs[].summary.caught – the run's own doc, nothing new is recorded).
// Once means once: shown → starAsk.done, whatever the answer (Star, Maybe later, ×, Esc, the backdrop). It is never shown
// again by itself; Help keeps a quiet "Star souldew on GitHub" button instead. Nothing about the click is sent anywhere.
//
// When it may show – a calm moment, never on top of something: not on the launch of the welcome tour, the "What's new"
// cards, the joke license window, an update card or "Updated" toast, or any other dialog; not during a game (full or in
// the corner), a link session or with partners online; only on the library screen after a few quiet seconds.
//
// Plain logic, no DOM: test/starask.test.mjs. The server (server/app.mjs) stores the state through cleanStarAsk.

export const STAR_ASK = {
  /** Different days souldew was opened on before it may ask (the day of the install counts as the first). */
  MIN_DAYS: 3,
  /** Catches in a run (any run, any mode) – the player has really played with souldew. */
  MIN_CAUGHT: 1,
  /** On the library screen this long without anything else happening (ms) … */
  QUIET_MS: 4000,
  /** … and not earlier than this after the start-up animation ended (ms): update checks and other notes come first. */
  AFTER_BOOT_MS: 15000,
};

/** The page's event that opens the dialog by hand (for trying it out; it never marks anything). */
export const STAR_ASK_EVENT = 'souldew:starask';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The stored state ({ days, lastDay, done } in config.json) cleaned up – junk becomes a fresh start, `done` stays done. */
export function cleanStarAsk(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    days: Number.isInteger(r.days) && r.days >= 0 ? Math.min(r.days, 100000) : 0,
    lastDay: typeof r.lastDay === 'string' && DAY_RE.test(r.lastDay) ? r.lastDay : null,
    done: r.done === true,
  };
}

/** The local calendar day of `now` as YYYY-MM-DD (a player's "day" is their own, not UTC's). */
export function localDay(now = Date.now()) {
  const d = new Date(now);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * This launch's day counted: a day later than the last one counted adds one. The same day again adds nothing, and a
 * clock that went backwards adds nothing either (until it passes the last day counted) – days can't be inflated.
 */
export function countStarDay(raw, now = Date.now()) {
  const s = cleanStarAsk(raw);
  const today = localDay(now);
  if (s.lastDay && today <= s.lastDay) return s;
  return { ...s, days: s.days + 1, lastDay: today };
}

/** Has the player caught something in any run? (status.runs[].summary.caught) */
export function hasCatch(runs) {
  return Array.isArray(runs) && runs.some((r) => Number(r?.summary?.caught) >= STAR_ASK.MIN_CAUGHT);
}

/** May this install be asked at all? Onboarded, not asked before, opened on MIN_DAYS days, a catch in a run. */
export function starAskDue({ state, runs, onboarded = false } = {}) {
  const s = cleanStarAsk(state);
  return !!onboarded && !s.done && s.days >= STAR_ASK.MIN_DAYS && hasCatch(runs);
}

/**
 * Was this launch quiet enough? Not the launch of the welcome tour (`tour`: not onboarded when the app started), not one
 * with the "What's new" cards, the joke license window, the "Updated" toast or any other dialog that came up.
 */
export function quietLaunch({ tour = false, whatsNew = false, nag = false, updated = false, otherDialog = false } = {}) {
  return !tour && !whatsNew && !nag && !updated && !otherDialog;
}

/**
 * May the question open right now? A due install on a quiet launch, on the library screen, after the start-up animation,
 * with no game running, no link session (a trade/battle in progress or partners online), no update card and no dialog.
 */
export function mayAskStar({ due = false, quiet = false, route = '', boot = false, onboarding = false, playing = false, linkActive = false, updateCard = false, dialogOpen = false } = {}) {
  return !!due && !!quiet && route === 'library' && !boot && !onboarding && !playing && !linkActive && !updateCard && !dialogOpen;
}

/** Is an update card in the sidebar (or one being installed)? (the shape of electron/updater.mjs' state) */
export function updateCardShown(u) {
  if (!u) return false;
  if (u.checkError?.code === 'BAD_SIGNATURE') return true;
  return !!u.update && ['available', 'downloading', 'installing', 'ready', 'manual', 'error'].includes(u.phase);
}

/** Is a link session going on? A trade or battle that isn't idle, or partners online right now. */
export function linkSessionActive({ linkPlay = null, partnerOnline = false } = {}) {
  return !!partnerOnline || !!(linkPlay && !['idle', 'ended'].includes(linkPlay.phase));
}

/** What the page posts once the dialog was shown – whatever the answer, it never asks again by itself. */
export const starAskDonePatch = (state) => ({ starAsk: { ...cleanStarAsk(state), done: true } });
