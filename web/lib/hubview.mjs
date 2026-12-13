// The Community section's pure helpers (views/community/*): reactions, message grouping, times and durations, lobby
// facts, unread counts and who may write. No DOM, so test/hubview.test.mjs checks them.
import { t, currentLang } from './i18n.mjs';

export const REACTIONS = ['gg', 'f', 'heart', 'wow', 'laugh'];

/** Toggle one reaction of mine → the new { reactions, my_reactions } (optimistic – the server's answer replaces it). */
export function toggleReaction(reactions = {}, mine = [], r) {
  if (!REACTIONS.includes(r)) return { reactions: { ...reactions }, my_reactions: [...mine] };
  const on = mine.includes(r);
  const next = { ...reactions, [r]: Math.max(0, (Number(reactions[r]) || 0) + (on ? -1 : 1)) };
  return { reactions: next, my_reactions: on ? mine.filter((x) => x !== r) : [...mine, r] };
}

/** The reactions worth a pill: counted or mine, in the fixed order. */
export const shownReactions = (reactions = {}, mine = []) => REACTIONS.filter((r) => (Number(reactions[r]) || 0) > 0 || mine.includes(r));

/** 2472 → "41 h 12 min", 40 → "40 min". */
export function durationText(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  const h = Math.floor(m / 60);
  if (!h) return t('hub.min', '{m} min', { m });
  return m % 60 ? t('hub.hmin', '{h} h {m} min', { h, m: m % 60 }) : t('hub.h', '{h} h', { h });
}

/** A time zone offset in minutes east of UTC → "UTC+1", "UTC−5:30", "UTC". */
export function tzLabel(off) {
  const o = Math.round(Number(off) || 0);
  if (!o) return 'UTC';
  const h = Math.trunc(Math.abs(o) / 60);
  const m = Math.abs(o) % 60;
  return `UTC${o > 0 ? '+' : '−'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

/** This computer's offset (minutes east of UTC). */
export const localOffset = () => -new Date().getTimezoneOffset();

/** A language by its own name ("de" → "Deutsch") – lobby languages are shown as players write them. */
const NATIVE = { en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano', pt: 'Português', nl: 'Nederlands', pl: 'Polski', sv: 'Svenska', da: 'Dansk', no: 'Norsk', fi: 'Suomi', cs: 'Čeština', tr: 'Türkçe', ja: '日本語', ko: '한국어', zh: '中文', ru: 'Русский' };
export const langName = (code) => NATIVE[code] || String(code || '').toUpperCase();
export const LOBBY_LANGS = ['en', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'pl'];

/** Same calendar day? */
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Today", "Yesterday" or the date, for a message day divider. */
export function dayLabel(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '';
  if (sameDay(d, now)) return t('hub.today', 'Today');
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (sameDay(d, y)) return t('hub.yesterday', 'Yesterday');
  return d.toLocaleDateString(currentLang(), { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/** "18:09" in the player's way of writing times. */
export function clockText(iso) {
  const d = new Date(iso);
  return Number.isNaN(+d) ? '' : d.toLocaleTimeString(currentLang(), { hour: '2-digit', minute: '2-digit' });
}

/** Who wrote a message, as one key (the app user's id, else the Discord name). */
export const authorKey = (m) => m?.author?.user?.id || (m?.author?.kind === 'discord' ? `discord:${m.author.name}` : '');
/** The name a message's author shows with. */
export const authorName = (m) => m?.author?.user?.name || m?.author?.user?.display_name || m?.author?.name || '';

/**
 * Messages (oldest first) → rows to draw: { day } dividers when the day changes, and messages with `cont` when the same
 * author wrote again within 5 minutes (no repeated name/avatar). Tombstones and held ones never merge.
 */
export function messageRows(messages = [], now = new Date()) {
  const out = [];
  let prev = null;
  let day = '';
  for (const m of messages) {
    const d = dayLabel(m.at, now);
    if (d && d !== day) { out.push({ day: d, key: `day-${d}-${m.id}` }); day = d; prev = null; }
    const plain = (x) => x && x.state !== 'removed' && x.state !== 'hidden' && x.state !== 'held' && !x.reply_to;
    const cont = !!(prev && plain(prev) && plain(m) && authorKey(prev) === authorKey(m) && new Date(m.at) - new Date(prev.at) < 5 * 60000);
    out.push({ msg: m, cont, key: m.id });
    prev = m;
  }
  return out;
}

/** The core channels in their fixed order (anything else the server lists comes after, by name). */
const ORDER = ['general', 'help', 'runs-showcase', 'showcase', 'lfg'];
export function sortChannels(list = []) {
  const rank = (c) => { const i = ORDER.indexOf(c.key); return i < 0 ? ORDER.length : i; };
  return [...list].sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name)));
}

/** Channels with something new (lfg has no chat to read). */
export const unreadChannels = (list = []) => list.filter((c) => c.kind !== 'lfg' && Number(c.unread) > 0).length;

/**
 * May I write in a channel? → null (yes) or the reason: 'setup' | 'discord' | 'banned' (banned on the souldew Discord
 * server) | 'muted' | 'bridge' (the Discord link is down: read-only) | 'lfg' (no chat here).
 */
export function writeBlock({ channel, bridge, posting } = {}) {
  if (channel?.kind === 'lfg') return 'lfg';
  if (bridge === 'down') return 'bridge';
  const code = posting?.code;
  if (code === 'hub_setup_required') return 'setup';
  if (code === 'discord_banned') return 'banned';
  if (code === 'hub_muted') return 'muted';
  if (code === 'discord_required') return 'discord';
  return null;
}

/** Seats of a lobby → { taken, free } (the host counts). */
export function seatsOf(l) {
  const seats = Math.max(2, Math.min(4, Number(l?.seats) || 2));
  const taken = Math.max(1, Math.min(seats, Number(l?.taken) || 1));
  return { seats, taken, free: seats - taken };
}

/** "9 of 11 finished" – or null for a new host. */
export function reliabilityText(rel) {
  if (!rel || !(rel.total > 0)) return null;
  return t('hub.lb.rel', '{n} of {of} finished', { n: rel.finished, of: rel.total });
}

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = () => ({ sun: t('hub.d.sun', 'Sun'), mon: t('hub.d.mon', 'Mon'), tue: t('hub.d.tue', 'Tue'), wed: t('hub.d.wed', 'Wed'), thu: t('hub.d.thu', 'Thu'), fri: t('hub.d.fri', 'Fri'), sat: t('hub.d.sat', 'Sat') });
export const dayName = (i) => DAY_NAMES()[DAY_KEYS[i]] || '';

/** When a lobby plays, in one line: "Tonight 19:00 · then Tue & Thu" / "Sat 15:00" / the host's own words. */
export function whenText(l, now = new Date()) {
  const parts = [];
  const start = l?.start_at ? new Date(l.start_at) : null;
  if (start && !Number.isNaN(+start)) {
    const time = start.toLocaleTimeString(currentLang(), { hour: '2-digit', minute: '2-digit' });
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (sameDay(start, now)) parts.push(start.getHours() >= 17 ? t('hub.lb.tonightAt', 'Tonight {time}', { time }) : t('hub.lb.todayAt', 'Today {time}', { time }));
    else if (sameDay(start, tomorrow)) parts.push(t('hub.lb.tomorrowAt', 'Tomorrow {time}', { time }));
    else parts.push(`${start.toLocaleDateString(currentLang(), { weekday: 'short', day: 'numeric', month: 'short' })} ${time}`);
  }
  const days = (l?.repeat_days || []).filter((d) => d >= 0 && d <= 6);
  if (days.length) {
    const list = days.map(dayName).join(' & ');
    parts.push(parts.length ? t('hub.lb.then', 'then {days}', { days: list }) : list);
  }
  if (l?.schedule_text) parts.push(l.schedule_text);
  return parts.join(' · ') || t('hub.lb.anytime', 'Whenever fits');
}

/** Does a lobby start "tonight" (from now until 4 am)? For the quick search's "when". */
export function isTonight(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(+d)) return false;
  const end = new Date(now);
  end.setHours(28, 0, 0, 0);
  return d >= new Date(now.getTime() - 3 * 3600000) && d <= end;
}

/** Time left until `iso`: "4 d 6 h", "5 h 20 min", "a few minutes" – or '' when it's over. */
export function endsIn(iso, now = Date.now()) {
  const ms = Date.parse(iso) - now;
  if (!(ms > 0)) return '';
  const min = Math.floor(ms / 60000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  if (d) return t('hub.dh', '{d} d {h} h', { d, h });
  if (h) return t('hub.hmin', '{h} h {m} min', { h, m: min % 60 });
  return min > 5 ? t('hub.min', '{m} min', { m: min }) : t('hub.fewMin', 'a few minutes');
}

/** A mode's name. */
export const modeName = (m) => ({ soullink: t('nav.soullink', 'SoulLink'), nuzlocke: t('nav.nuzlocke', 'Nuzlocke'), together: t('hub.mode.together', 'Play together'), any: t('hub.mode.any', 'SoulLink or Nuzlocke') }[m] || '');

/** Under 16: nothing may be public. */
export const canShare = (ageBand, visibility) => visibility !== 'public' || ageBand === '16_plus';

/** The hub's setup step: 'age' (no band yet), 'rules', or null (ready). */
export function setupStep(settings) {
  if (!settings?.age_band) return 'age';
  if (!settings.rules_accepted) return 'rules';
  return null;
}

// ---- "under 13" (S13 of the legal pre-check) ---------------------------------------------------------------------
// Picking "Under 13" keeps the hub closed and stores nothing at the service. So the age question doesn't simply come
// back with another answer a moment later, this computer remembers – only the time of that answer, in localStorage,
// nothing sent – and for 24 hours shows the friendly "not yet" page instead of the question.
export const UNDER13_KEY = 'sl-hub-under13';
export const UNDER13_LOCK_MS = 24 * 3600_000;
const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

/** Until when the age question stays closed after "Under 13" (ms since epoch), or null: no lock (or it ran out). */
export function under13Until(storage = store(), now = Date.now()) {
  let at;
  try { at = Number(storage?.getItem(UNDER13_KEY)); } catch { return null; }
  // a time in the future (a clock set back, an edited value) counts from now – never longer than the lock itself
  if (!Number.isFinite(at) || at <= 0) return null;
  const until = Math.min(at, now) + UNDER13_LOCK_MS;
  if (until <= now) {
    try { storage?.removeItem(UNDER13_KEY); } catch { /* nothing to tidy then */ }
    return null;
  }
  return until;
}

/** "Under 13" was picked: remember the time on this computer (the only thing stored). */
export function lockUnder13(storage = store(), now = Date.now()) {
  try { storage?.setItem(UNDER13_KEY, String(now)); } catch { /* private mode, full: the page still says no */ }
}

// ---- lobbies and 13–15 (S10) -------------------------------------------------------------------------------------

/**
 * Whether a lobby is posted to the souldew Discord: true / false as the service says (`discord_mirror` – lobbies of
 * hosts under 16 aren't), null when the service doesn't say (an older service): then nothing is claimed either way.
 */
export const lobbyOnDiscord = (l) => (l?.discord_mirror === true || l?.discord_mirror === false ? l.discord_mirror : null);

/**
 * The safety note before a 13- to 15-year-old joins a lobby (or answers one on Discord), or null: not that age band,
 * one's own lobby, already in it, or nothing left to join.
 * → { discord: the lobby lives on Discord (answering opens a thread there), notOnDiscord: the service says it isn't posted }
 */
export function youngJoinNote(ageBand, l) {
  if (ageBand !== '13_15' || !l || l.mine || l.joined) return null;
  if (l.source !== 'discord' && l.state !== 'open') return null;
  return { discord: l.source === 'discord', notOnDiscord: l.source !== 'discord' && lobbyOnDiscord(l) === false };
}

/** Help outside souldew (Germany; § 24a(2) no. 4 JuSchG as good practice) – shown in the report dialog. */
export const HELP_LINKS = [
  { id: 'nummergegenkummer', name: 'Nummer gegen Kummer 116 111', url: 'https://www.nummergegenkummer.de/' },
  { id: 'juuuport', name: 'JUUUPORT', url: 'https://www.juuuport.de/' },
  { id: 'jugendschutz', name: 'jugendschutz.net', url: 'https://www.jugendschutz.net/' },
  { id: 'beschwerdestelle', name: 'Internet-Beschwerdestelle', url: 'https://www.internet-beschwerdestelle.de/' },
];

/** The hub rules page in the player's language (the German one for German, English otherwise). */
export const rulesUrl = (lang = currentLang()) => (lang === 'de' ? 'https://souldew.app/de/hub-rules.html' : 'https://souldew.app/hub-rules.html');
/** The hub terms of use (Z3) in the player's language. */
export const termsUrl = (lang = currentLang()) => (lang === 'de' ? 'https://souldew.app/de/nutzungsbedingungen.html' : 'https://souldew.app/terms.html');
/** The pages the hub must link (§ 5 DDG, DSA Art. 11, 12, 16 – Z12): imprint, privacy, terms, rules, report content. */
export function legalLinks(lang = currentLang()) {
  const de = lang === 'de';
  return {
    imprint: 'https://souldew.app/impressum.html',
    privacy: de ? 'https://souldew.app/datenschutz.html#hub' : 'https://souldew.app/privacy.html#hub',
    terms: termsUrl(lang),
    rules: rulesUrl(lang),
    notice: `${rulesUrl(lang)}#notice`,
  };
}

/** The tabs of the Community section, in order. */
export const TABS = ['home', 'feed', 'channels', 'players', 'templates', 'hof'];
/** The tabs the bar shows (hub-v2): the feed folded into Home – its tab stays reachable ("All moments") and lights Home. */
export const SHOWN_TABS = ['home', 'players', 'channels', 'templates', 'hof'];
export const shownTab = (tab) => (SHOWN_TABS.includes(tab) ? tab : 'home');
/** A route's tab (unknown → home). */
export const tabOf = (p) => (TABS.includes(p) ? p : 'home');

/** A route parameter that may carry JSON (the prefill FindPartner hands over) → the object, or null. */
export function jsonParam(v) {
  if (v && typeof v === 'object') return v;
  if (typeof v !== 'string' || !v.startsWith('{')) return null;
  try {
    const o = JSON.parse(v);
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch {
    return null;
  }
}

/** Sort the graveyard and Hall of Fame cards: newest first, then by GG / F. */
export function byNewest(runs = []) {
  return [...runs].sort((a, b) => String(b.ended_at || b.at || '').localeCompare(String(a.ended_at || a.at || '')));
}

/** The leaderboard row of a result. */
export function resultText(r) {
  if (r.result === 'won') return t('hub.ch.won', 'Won');
  if (r.result === 'wiped') return t('hub.ch.wiped', 'Wiped');
  return t('hub.ch.going', 'Still going');
}
