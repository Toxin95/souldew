// The Community Hub's calls (docs/HUB.md on the accounts service). The page never talks to the service: the local
// server proxies every /v1/hub/<path> as /api/account/hub/<path> and cleans the answer (server/lib/accounts/hub*.mjs).
// Errors come back like the rest of the account API (lib/account.mjs): code 'acct' with the service's own code in
// vars.code, 'acctOffline' without a connection, 'acctSignedOut' signed out.
import { useState, useEffect, useRef, useCallback } from '/vendor/htm-preact.mjs';
import { api } from './api.mjs';
import { t } from './i18n.mjs';

const BASE = '/api/account/hub';

/** hub('GET', '/channels') → the answer's JSON; a path with a query string as is. */
export function hub(method, path, body) {
  const url = `${BASE}${path.startsWith('/') ? path : `/${path}`}`;
  const m = String(method).toUpperCase();
  if (m === 'GET') return api.get(url);
  if (m === 'POST') return api.post(url, body ?? {});
  if (m === 'PUT') return api.put(url, body ?? {});
  if (m === 'PATCH') return api.patch(url, body ?? {});
  if (m === 'DELETE') return api.del(url, body);
  throw new Error(`hub: unknown method ${method}`);
}

/** '/lobbies' + { game_id: 'x', when: 'tonight', lang: '' } → '/lobbies?game_id=x&when=tonight' (empty values left out). */
export function withQuery(path, params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false).map(([k, v]) => [k, String(v)])).toString();
  return q ? `${path}?${q}` : path;
}

/** The hub's own code of an error ('hub_setup_required', 'discord_required' …), the local server's otherwise. */
export const hubCode = (e) => e?.vars?.code || e?.code || null;

/** What kind of trouble an error is – the views pick their state by it. */
export function hubTrouble(e) {
  const c = hubCode(e);
  if (!e) return null;
  if (c === 'acctOffline' || e.status === 0 || e instanceof TypeError) return 'offline';
  if (c === 'acctSignedOut' || e.status === 401) return 'signedOut';
  if (c === 'hub_setup_required') return 'setup';
  if (c === 'age_refused') return 'age';
  if (c === 'not_found' || e.status === 404 || c === 'not_live') return 'gone';
  return 'error';
}

/** An error in the player's words (the hub's codes; the account service's go through lib/errors.mjs as e.message). */
export function hubErrorText(e) {
  const c = hubCode(e);
  const reason = e?.vars?.reason;
  const wait = e?.vars?.retryAfter;
  const texts = {
    hub_setup_required: t('hub.err.setup', 'Set up the community first – it takes a few seconds.'),
    age_refused: t('hub.err.age', 'The community is for players aged 13 and up.'),
    terms_outdated: t('hub.err.termsOutdated', 'The terms of use just changed. Please read the new version and accept it again.'),
    age_restricted: t('hub.err.ageRestricted', 'Under 16, this can only be shared with friends.'),
    hub_muted: wait ? t('hub.err.mutedFor', 'A moderator paused your writing for a while – try again in {n} min.', { n: Math.max(1, Math.ceil(wait / 60)) }) : t('hub.err.muted', 'A moderator paused your writing for a while.'),
    // banned on the souldew Discord server: the ban applies in the hub (no end, so no "try again in …")
    discord_banned: t('hub.err.banned', 'Your Discord account is banned from the souldew Discord server, so you can’t post in the community until the ban is lifted. To appeal, write to support@souldew.app.'),
    discord_required: t('hub.err.discord', 'Link your Discord account to post here – the channels are shared with the souldew Discord.'),
    text_rejected: /links? unlock/i.test(reason || '') ? t('hub.err.links', 'Links unlock after your first 7 days.') : t('hub.err.text', 'That text isn’t allowed here – some words, links and contact details are filtered.'),
    not_a_chat: t('hub.err.notChat', 'This channel is for lobbies – open one under Find players.'),
    lobby_full: t('hub.err.lobbyFull', 'That lobby just filled up.'),
    lobby_closed: t('hub.err.lobbyClosed', 'That lobby is closed.'),
    own_lobby: t('hub.err.ownLobby', 'That’s your own lobby.'),
    discord_lobby: t('hub.lb.discordNote', 'This lobby was posted on the souldew Discord – answer there.'),
    not_live: t('hub.err.notLive', 'That run isn’t live any more.'),
    chronicle_off: t('hub.err.chronicleOff', 'Turn on your run chronicle first.'),
    rate_limited: wait ? t('hub.err.rateIn', 'Slow down a little – try again in {n} s.', { n: wait }) : t('hub.err.rate', 'Slow down a little – try again in a moment.'),
    limit_reached: t('hub.err.limit', 'You reached the limit for this – try again later.'),
  };
  if (texts[c]) return texts[c];
  if (hubTrouble(e) === 'offline') return t('hub.err.offline', 'Can’t reach the souldew community right now. Check your internet connection.');
  return e?.message || t('hub.err.other', 'Something went wrong – try again in a moment.');
}

/** Whether the page is on screen (hidden: no polling). */
const pageVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

/**
 * Load a hub path, again every `every` ms while the page is visible (0: once), never while hidden. → { data, error,
 * loading, reload, setData }. `enabled` false: nothing is asked. `key` changes start a new load (filters).
 */
export function useHub(path, { every = 0, enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: !!(enabled && path) });
  const seq = useRef(0);
  const load = useCallback(async (quiet = false) => {
    if (!enabled || !path) return;
    const my = ++seq.current;
    if (!quiet) setState((s) => ({ ...s, loading: true }));
    try {
      const data = await hub('GET', path);
      if (my === seq.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (my === seq.current) setState((s) => ({ data: quiet ? s.data : null, error, loading: false }));
    }
  }, [path, enabled]);
  useEffect(() => {
    if (!enabled || !path) { setState({ data: null, error: null, loading: false }); return undefined; }
    load();
    if (!every) return undefined;
    const id = setInterval(() => { if (pageVisible()) load(true); }, every);
    const onVis = () => { if (pageVisible()) load(true); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); seq.current++; };
  }, [path, enabled, every]);
  const setData = useCallback((fn) => setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn })), []);
  return { ...state, reload: () => load(true), setData };
}

/**
 * The Community entry's badge in the sidebar: unread channels + unseen notices. Signed in only, once a minute while
 * the page is visible; a hub that isn't set up yet counts nothing.
 */
export function useHubBadge(signedIn) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!signedIn) { setN(0); return undefined; }
    let alive = true;
    const read = async () => {
      if (!pageVisible()) return;
      try {
        const me = await hub('GET', '/me');
        if (!me?.settings?.rules_accepted || !me?.settings?.age_band) { if (alive) setN(0); return; }
        const ch = await hub('GET', '/channels').catch(() => null);
        if (alive) setN(badgeCount(me, ch));
      } catch {
        // offline or signed out meanwhile: keep the last count
      }
    };
    read();
    const id = setInterval(read, 60000);
    const refresh = () => read();
    addEventListener('hub-badge', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { alive = false; clearInterval(id); removeEventListener('hub-badge', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [signedIn]);
  return n;
}

/** Ask the sidebar badge to count again (a channel was read, notices seen). */
export const refreshHubBadge = () => { try { dispatchEvent(new Event('hub-badge')); } catch { /* no window (tests) */ } };

/** Unread channels (channels with something new, not messages) + unseen notices. */
export function badgeCount(me, channels) {
  const unread = (channels?.channels || []).filter((c) => c.kind !== 'lfg' && c.unread > 0).length;
  return unread + Math.max(0, Number(me?.notices_unseen) || 0);
}
