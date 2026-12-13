// The game clock setting in words (shared/clock.mjs) – kept apart from web/lib/clock.mjs so the rule editors
// (views/nuzrules.mjs) can show it without the run's machinery.
import { t, currentLang } from './i18n.mjs';
import { clockMinutes, clockParts } from '/shared/clock.mjs';

/** The offset in words: "Computer time", "2 days 3 h ahead", "5 h behind". */
export function clockLabel(v) {
  const m = clockMinutes(v);
  if (!m) return t('clock.computer', 'Computer time');
  const { days, hours, minutes } = clockParts(m);
  const d = Math.abs(days);
  const h = Math.abs(hours);
  const parts = [d && t('clock.days', '{n} day|{n} days', { n: d, count: d }), h && t('clock.hours', '{n} h', { n: h }),
    !d && !h && t('clock.minutes', '{n} min', { n: Math.abs(minutes) })].filter(Boolean);
  const amount = parts.length > 1 ? t('clock.both', '{a} {b}', { a: parts[0], b: parts[1] }) : parts[0];
  return m > 0 ? t('clock.ahead', '{amount} ahead', { amount }) : t('clock.behind', '{amount} behind', { amount });
}

/** What the game's clock shows with offset `v`, now: "Tue, Dec 1, 14:05" in the player's language. */
export function clockPreview(v, now = Date.now(), lang = currentLang()) {
  try {
    return new Intl.DateTimeFormat(lang, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(now + clockMinutes(v) * 60000));
  } catch {
    return new Date(now + clockMinutes(v) * 60000).toLocaleString();
  }
}
