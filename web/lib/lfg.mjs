// "Find a SoulLink partner" (views/findpartner.mjs): what the Community's "Open a lobby" form starts with. Pure, so
// test/findpartner.test.mjs checks it.

const LANG_NAMES = { en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano' };
/** The languages a lobby can name (web/lib/hubview.mjs LOBBY_LANGS) – the app's own five are all among them. */
const LOBBY_LANG = /^(en|de|fr|es|it|pt|nl|pl)$/;

/** "English, UTC+1" – the app's language and this computer's time zone, as a starting point the player can change. */
export function langAndZone(lang = 'en', offsetMin = new Date().getTimezoneOffset()) {
  const off = -offsetMin;
  const h = Math.trunc(Math.abs(off) / 60);
  const m = Math.abs(off) % 60;
  const zone = off === 0 ? 'UTC' : `UTC${off > 0 ? '+' : '−'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
  return `${LANG_NAMES[lang] || LANG_NAMES.en}, ${zone}`;
}

/**
 * The prefill of Community › Find players › "Open a lobby" from where "Find a partner" was opened:
 * { game, game_id, mode, seats (players: partners wanted + you, 2–4), lang, rules (≤ 300 characters) } – only what is
 * known; the form fills in the rest and shows everything before the lobby is opened.
 */
export function lobbyPrefill({ game = '', gameId = null, partners = 1, mode = 'soullink', rules = '', lang = 'en' } = {}) {
  const n = Math.min(3, Math.max(1, Math.trunc(Number(partners)) || 1));
  const out = { mode: mode === 'nuzlocke' ? 'nuzlocke' : 'soullink', seats: n + 1 };
  const name = String(game || '').trim().slice(0, 60);
  if (name) out.game = name;
  if (typeof gameId === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(gameId)) out.game_id = gameId;
  if (LOBBY_LANG.test(lang)) out.lang = lang;
  const r = String(rules || '').trim().slice(0, 300);
  if (r) out.rules = r;
  return out;
}
