// Since 3.3.1 the daily usage count is on unless switched off, so this question no longer comes up by itself (usageAskDue
// is false while status.config.usageCount is true); it stays for the manual event and older stored answers.
//
// "Help count how many people use souldew?" (web/views/usageask.mjs): the one-time question for the anonymous daily usage
// statistics (server/lib/usage.mjs). Since 3.2.0 that count is an opt-in (§ 25(1) TDDDG: it keeps a list of dates on the
// computer), off by default – almost nobody found the switch in Settings, so the team's numbers broke off. Owner,
// 06.12.26: most players should be counted. So every install is asked once, plainly, with "Yes" as the obvious answer.
//
// Consent stays real (otherwise it isn't consent and the count would be as unlawful as a silent default):
//   · "Yes" and "No" are both buttons in the dialog's footer, both readable and clickable; "Yes" is the highlighted one.
//   · Closing it (×, Esc, the backdrop) is no answer – never a "yes". It asks again after DISMISS_GAP_DAYS, at most
//     MAX_DISMISSALS times in all; after that it stays quiet (and the count stays off).
//   · An answer is final: never asked again. Settings › Online keeps the switch; using it counts as the answer too.
//
// When it may show – a calm moment: onboarded (also right after the welcome tour), on the library screen, after the
// start-up animation, not during a game or a link session, not over another dialog, update card or "What's new".
//
// Plain logic, no DOM: test/usageask.test.mjs. The server (server/app.mjs) stores the state through cleanUsageAsk.

export const USAGE_ASK = {
  /** A closed (not answered) question comes back after this many days … */
  DISMISS_GAP_DAYS: 7,
  /** … and only this often in all: after MAX_DISMISSALS closings it never asks by itself again. */
  MAX_DISMISSALS: 2,
  /** On the library screen this long without anything else happening (ms) … */
  QUIET_MS: 2500,
  /** … and not earlier than this after the start-up animation ended (ms). */
  AFTER_BOOT_MS: 6000,
};

/** The page's event that opens the dialog by hand (for trying it out; it never marks anything). */
export const USAGE_ASK_EVENT = 'souldew:usageask';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** The stored state ({ answer, dismissed, lastDismiss } in config.json) cleaned up. An answer stays an answer. */
export function cleanUsageAsk(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    answer: r.answer === 'yes' || r.answer === 'no' ? r.answer : null,
    dismissed: Number.isInteger(r.dismissed) && r.dismissed >= 0 ? Math.min(r.dismissed, 99) : 0,
    lastDismiss: typeof r.lastDismiss === 'string' && DAY_RE.test(r.lastDismiss) ? r.lastDismiss : null,
  };
}

/** The local calendar day of `now` as YYYY-MM-DD. */
export function localDay(now = Date.now()) {
  const d = new Date(now);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const dayNumber = (day) => Math.floor(Date.parse(`${day}T12:00:00Z`) / 86400000);

/**
 * May this install be asked at all? Onboarded, the count not already on, no answer yet, not closed too often, and a
 * closed question only after the gap.
 */
export function usageAskDue({ state, usageCount = false, onboarded = false, now = Date.now() } = {}) {
  if (!onboarded || usageCount === true) return false;
  const s = cleanUsageAsk(state);
  if (s.answer) return false;
  if (s.dismissed >= USAGE_ASK.MAX_DISMISSALS) return false;
  if (s.dismissed > 0 && s.lastDismiss && dayNumber(localDay(now)) - dayNumber(s.lastDismiss) < USAGE_ASK.DISMISS_GAP_DAYS) return false;
  return true;
}

/** May the question open right now? Due, on the library screen, nothing else going on. */
export function mayAskUsage({ due = false, route = '', boot = false, onboarding = false, playing = false, linkActive = false, updateCard = false, dialogOpen = false, whatsNew = false } = {}) {
  return !!due && route === 'library' && !boot && !onboarding && !playing && !linkActive && !updateCard && !dialogOpen && !whatsNew;
}

/** What the page posts for an answer: the switch itself and the answer, so it never asks again. */
export function usageAnswerPatch(state, yes) {
  return { usageCount: yes === true, usageAsk: { ...cleanUsageAsk(state), answer: yes === true ? 'yes' : 'no' } };
}

/** What the page posts when the question was closed without an answer (×, Esc, backdrop). */
export function usageDismissPatch(state, now = Date.now()) {
  const s = cleanUsageAsk(state);
  return { usageAsk: { ...s, dismissed: s.dismissed + 1, lastDismiss: localDay(now) } };
}
