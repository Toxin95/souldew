// The Community Hub's local routes (docs/HUB.md on the accounts service): /api/account/hub/<path> for /v1/hub/<path> –
// the same paths and shapes, every answer rebuilt by ./hub-clean.mjs and every body checked there before it goes out.
// Signed out nothing is asked (acctSignedOut); no connection → acctOffline (index.mjs serviceError). The rule
// templates also work signed out (kept on this computer): ./hub-templates.mjs. What the app posts by itself (runs,
// badges, the live run, trophies – each only when the player switched it on) is ./hub-auto.mjs.
import {
  cleanHubMe, cleanRun, cleanRunList, cleanComments, cleanComment, cleanFeedItem, cleanChannels, cleanMessages, cleanThreads, cleanMessage,
  cleanLobby, cleanPrefill, cleanChallenge, cleanLive, cleanNotices, cleanReactions, cleanBoard, cleanMoments, cleanPulse, REACTIONS, REACTION_KINDS, RUN_MODES,
  hubMeBody, trophiesBody, runBody, eventBody, liveBody, commentBody, messageBody, lobbyBody, progressBody,
  cleanPinboard, cleanPin, pinBody, PIN_ID,
} from './hub-clean.mjs';
import { cleanCard } from './clean.mjs';
import { httpError } from '../fsutil.mjs';
import { API } from './contract.mjs';
import { oneOf, cleanText, int } from '../../../shared/social.mjs';

const ID = '[A-Za-z0-9_-]{3,64}';
const KEY = '[a-z0-9_-]{1,32}';
const ME_TTL = 60000;

const seg = (v) => encodeURIComponent(v);
/** `/v1/hub/<path>` with the query params that are set (empty ones left out). */
export function hubPath(path, params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])).toString();
  return `${API.hub}${path}${q ? `?${q}` : ''}`;
}
const scope = (v) => oneOf(v, ['week', 'friends', 'all'], 'week');
const mode = (v) => oneOf(v, RUN_MODES, null);
const gid = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,48}$/.test(v) ? v : null);
const cur = (v) => (typeof v === 'string' && v.length <= 200 && /^[A-Za-z0-9_.:=-]+$/.test(v) ? v : null);
const idq = (v) => (typeof v === 'string' && new RegExp(`^${ID}$`).test(v) ? v : null);

/**
 * The hub's settings for this account (GET /v1/hub/me), shared with the automatic posting: { get(force), set(me),
 * clear() }. A failure keeps the last known one (offline: nothing new gets posted anyway).
 */
export function createHubMe({ call, now = Date.now, service = null }) {
  let me = null;
  let at = 0;
  let loading = null;
  return {
    async get(force = false) {
      if (!force && me && now() - at < ME_TTL) return me;
      loading ||= call(hubPath('/me')).then((r) => {
        me = cleanHubMe(r, service);
        at = now();
        return me;
      }).finally(() => { loading = null; });
      return loading;
    },
    set(v) {
      me = v;
      at = now();
    },
    peek: () => me,
    clear() {
      me = null;
      at = 0;
    },
  };
}

/**
 * Register the routes. route(method, path, handler) – index.mjs's (under /api/account); signedIn() throws when signed
 * out; call(path, opts) – an authorized call (throws the page's error); readJson(req); service: the base URL (avatars);
 * hubMe: createHubMe(); auto: the automatic posting (its live upload stops when live watching goes off).
 */
export function hubRoutes({ route, signedIn, call, readJson, service, hubMe, auto = null }) {
  const H = (method, path, fn) => route(method, `/hub${path}`, async (req, m, url) => {
    signedIn();
    return fn(req, m, url);
  });
  const q = (url, k) => url?.searchParams?.get(k) || '';

  // §1 settings
  H('GET', '/me', async () => hubMe.get(true));
  H('PUT', '/me', async (req) => {
    const me = cleanHubMe(await call(hubPath('/me'), { method: 'PUT', json: hubMeBody(await readJson(req)) }), service);
    hubMe.set(me);
    auto?.settingsChanged(me);
    return me;
  });
  H('PUT', '/me/trophies', async (req) => {
    await call(hubPath('/me/trophies'), { method: 'PUT', json: trophiesBody(await readJson(req)) });
    return { ok: true };
  });

  // §2 runs, records, Hall of Fame, Graveyard
  H('POST', '/runs', async (req) => {
    const r = await call(hubPath('/runs'), { method: 'POST', json: runBody(await readJson(req)) });
    return { run: cleanRun(r.run, service), challenge: r.challenge ? { submitted: r.challenge.submitted === true, reason: cleanText(r.challenge.reason, 40) || null } : null };
  });
  H('GET', `/runs/(${ID})`, async (req, m) => {
    const r = await call(hubPath(`/runs/${seg(m[1])}`));
    const run = cleanRun(r?.run || r, service);
    if (!run) throw httpError(404, 'Not found', 'acct', { code: 'not_found' });
    return run;
  });
  H('DELETE', `/runs/(${ID})`, async (req, m) => {
    await call(hubPath(`/runs/${seg(m[1])}`), { method: 'DELETE' });
    return { ok: true };
  });
  H('GET', `/users/(${ID})/runs`, async (req, m, url) => cleanRunList(await call(hubPath(`/users/${seg(m[1])}/runs`, { mode: oneOf(q(url, 'mode'), ['all', 'soullink', 'nuzlocke'], 'all'), cursor: cur(q(url, 'cursor')) })), service));
  // 30 a page (cursor), with the counts over all of them (week / all time) – an older service sends neither (counts null)
  const board = (url) => ({ scope: scope(q(url, 'scope')), game_id: gid(q(url, 'game_id')), mode: mode(q(url, 'mode')), cursor: cur(q(url, 'cursor')) });
  H('GET', '/hof', async (req, m, url) => cleanBoard(await call(hubPath('/hof', board(url))), service, true));
  H('GET', '/graveyard', async (req, m, url) => cleanBoard(await call(hubPath('/graveyard', board(url))), service));

  // §3 reactions and comments
  const reaction = (method) => async (req, m) => {
    const r = await call(hubPath(`/reactions/${m[1]}/${seg(m[2])}/${m[3]}`), { method });
    return { reactions: cleanReactions(r.reactions), my_reactions: (Array.isArray(r.my_reactions) ? r.my_reactions : []).filter((x) => REACTIONS.includes(x)) };
  };
  const reactionPath = `/reactions/(${REACTION_KINDS.join('|')})/(${ID})/(${REACTIONS.join('|')})`;
  H('PUT', reactionPath, reaction('PUT'));
  H('DELETE', reactionPath, reaction('DELETE'));
  H('GET', `/users/(${ID})/wall`, async (req, m, url) => cleanComments(await call(hubPath(`/users/${seg(m[1])}/wall`, { cursor: cur(q(url, 'cursor')) })), service));
  H('POST', `/users/(${ID})/wall`, async (req, m) => ({ comment: cleanComment((await call(hubPath(`/users/${seg(m[1])}/wall`), { method: 'POST', json: commentBody(await readJson(req)) })).comment, service) }));
  H('GET', `/runs/(${ID})/comments`, async (req, m, url) => cleanComments(await call(hubPath(`/runs/${seg(m[1])}/comments`, { cursor: cur(q(url, 'cursor')) })), service));
  H('POST', `/runs/(${ID})/comments`, async (req, m) => ({ comment: cleanComment((await call(hubPath(`/runs/${seg(m[1])}/comments`), { method: 'POST', json: commentBody(await readJson(req)) })).comment, service) }));
  H('DELETE', `/comments/(${ID})`, async (req, m) => {
    await call(hubPath(`/comments/${seg(m[1])}`), { method: 'DELETE' });
    return { ok: true };
  });

  // §14 the profile pinboard (pictures: index.mjs pinUpload / pinMedia – raw bytes, not JSON)
  const PIN = PIN_ID.source.slice(1, -1);
  H('GET', `/users/(${ID})/pinboard`, async (req, m) => cleanPinboard(await call(hubPath(`/users/${seg(m[1])}/pinboard`))));
  H('POST', '/pinboard', async (req) => ({ pin: cleanPin((await call(hubPath('/pinboard'), { method: 'POST', json: pinBody(await readJson(req)) })).pin) }));
  H('PUT', '/pinboard/order', async (req) => {
    const b = await readJson(req);
    const ids = Array.isArray(b.ids) ? b.ids : null;
    if (!ids || ids.length > 20 || ids.some((x) => !PIN_ID.test(x || ''))) throw httpError(400, 'Invalid ids', 'acct', { code: 'invalid_field', field: 'ids' });
    const r = await call(hubPath('/pinboard/order'), { method: 'PUT', json: { ids } });
    return { pins: (Array.isArray(r.pins) ? r.pins.slice(0, 20) : []).map(cleanPin).filter(Boolean) };
  });
  H('PATCH', `/pinboard/(${PIN})`, async (req, m) => ({ pin: cleanPin((await call(hubPath(`/pinboard/${seg(m[1])}`), { method: 'PATCH', json: pinBody(await readJson(req), { partial: true }) })).pin) }));
  H('DELETE', `/pinboard/(${PIN})`, async (req, m) => {
    await call(hubPath(`/pinboard/${seg(m[1])}`), { method: 'DELETE' });
    return { ok: true };
  });

  // §4 feed
  H('GET', '/feed', async (req, m, url) => {
    const r = await call(hubPath('/feed', { cursor: cur(q(url, 'cursor')) }));
    return { items: (Array.isArray(r.items) ? r.items.slice(0, 100) : []).map((x) => cleanFeedItem(x, service)).filter(Boolean), next_cursor: cur(r.next_cursor) };
  });
  H('POST', '/events', async (req) => {
    await call(hubPath('/events'), { method: 'POST', json: eventBody(await readJson(req)) });
    return { ok: true };
  });

  // §5 channels
  H('GET', '/channels', async () => cleanChannels(await call(hubPath('/channels'))));
  H('GET', `/channels/(${KEY})/messages`, async (req, m, url) => cleanMessages(await call(hubPath(`/channels/${seg(m[1])}/messages`, { before: idq(q(url, 'before')), thread: idq(q(url, 'thread')) })), service));
  H('GET', `/channels/(${KEY})/threads`, async (req, m, url) => cleanThreads(await call(hubPath(`/channels/${seg(m[1])}/threads`, { cursor: cur(q(url, 'cursor')) }))));
  H('POST', `/channels/(${KEY})/messages`, async (req, m) => ({ message: cleanMessage((await call(hubPath(`/channels/${seg(m[1])}/messages`), { method: 'POST', json: messageBody(await readJson(req)) })).message, service) }));
  H('POST', `/channels/(${KEY})/read`, async (req, m) => {
    const b = await readJson(req);
    const last = idq(b.last_id);
    if (!last) throw httpError(400, 'Invalid last_id', 'acct', { code: 'invalid_field', field: 'last_id' });
    await call(hubPath(`/channels/${seg(m[1])}/read`), { method: 'POST', json: { last_id: last } });
    return { ok: true };
  });
  H('PATCH', `/messages/(${ID})`, async (req, m) => {
    const { body } = messageBody(await readJson(req));
    return { message: cleanMessage((await call(hubPath(`/messages/${seg(m[1])}`), { method: 'PATCH', json: { body } })).message, service) };
  });
  H('DELETE', `/messages/(${ID})`, async (req, m) => {
    await call(hubPath(`/messages/${seg(m[1])}`), { method: 'DELETE' });
    return { ok: true };
  });

  // §6 lobbies
  const lobbyOf = (r) => ({ lobby: cleanLobby(r.lobby, service) });
  H('GET', '/lobbies', async (req, m, url) => {
    const r = await call(hubPath('/lobbies', {
      game_id: gid(q(url, 'game_id')), game: cleanText(q(url, 'game'), 60), mode: mode(q(url, 'mode')), lang: /^[a-z]{2}$/.test(q(url, 'lang')) ? q(url, 'lang') : null,
      when: oneOf(q(url, 'when'), ['tonight', 'week', 'any'], null), style: oneOf(q(url, 'style'), ['chill', 'hardcore', 'any'], null),
    }));
    return { lobbies: (Array.isArray(r.lobbies) ? r.lobbies.slice(0, 50) : []).map((x) => cleanLobby(x, service)).filter(Boolean), other_langs: int(r.other_langs, 0, 1e6) ?? 0 };
  });
  H('GET', `/lobbies/(${ID})`, async (req, m) => lobbyOf(await call(hubPath(`/lobbies/${seg(m[1])}`))));
  H('POST', '/lobbies', async (req) => lobbyOf(await call(hubPath('/lobbies'), { method: 'POST', json: lobbyBody(await readJson(req)) })));
  H('PATCH', `/lobbies/(${ID})`, async (req, m) => lobbyOf(await call(hubPath(`/lobbies/${seg(m[1])}`), { method: 'PATCH', json: lobbyBody(await readJson(req), true) })));
  H('POST', `/lobbies/(${ID})/(close|leave)`, async (req, m) => lobbyOf(await call(hubPath(`/lobbies/${seg(m[1])}/${m[2]}`), { method: 'POST' })));
  H('POST', `/lobbies/(${ID})/join`, async (req, m) => {
    const r = await call(hubPath(`/lobbies/${seg(m[1])}/join`), { method: 'POST' });
    return { lobby: cleanLobby(r.lobby, service), prefill: r.prefill ? { ...cleanPrefill(r.prefill, service), lobby_id: m[1] } : null };
  });
  H('DELETE', `/lobbies/(${ID})/members/(${ID})`, async (req, m) => lobbyOf(await call(hubPath(`/lobbies/${seg(m[1])}/members/${seg(m[2])}`), { method: 'DELETE' })));

  // §8 weekly challenge
  H('GET', '/challenge', async () => ({ challenge: cleanChallenge((await call(hubPath('/challenge'))).challenge, service) }));
  H('PUT', '/challenge/progress', async (req) => {
    const r = await call(hubPath('/challenge/progress'), { method: 'PUT', json: progressBody(await readJson(req)) });
    return { submitted: r?.submitted === true, final: r?.final === true, reason: cleanText(r?.reason, 40) || null };
  });

  // §9 live watching (the own upload is the automatic posting's – PUT/DELETE here only for completeness)
  // scope=friends (default) or community (1b: everyone with live watching public; total = how many in all)
  H('GET', '/live', async (req, m, url) => {
    const sc = oneOf(q(url, 'scope'), ['friends', 'community'], 'friends');
    const r = await call(hubPath('/live', { scope: sc === 'community' ? sc : null }));
    const live = (Array.isArray(r.live) ? r.live.slice(0, 100) : []).map((x) => cleanLive(x, service)).filter(Boolean);
    return sc === 'community' ? { live, total: Math.max(int(r.total, 0, 1e6) ?? live.length, live.length) } : { live };
  });
  H('GET', `/live/(${ID})`, async (req, m) => ({ live: cleanLive((await call(hubPath(`/live/${seg(m[1])}`))).live, service, true) }));
  H('PUT', '/live', async (req) => {
    const r = await call(hubPath('/live'), { method: 'PUT', json: liveBody(await readJson(req)) });
    return { ok: true, every: int(r.every, 5, 600) ?? 20 };
  });
  H('DELETE', '/live', async () => {
    await call(hubPath('/live'), { method: 'DELETE' });
    return { ok: true };
  });

  // §13 the community at large (1b): Right now, the pulse
  H('GET', '/moments', async (req, m, url) => cleanMoments(await call(hubPath('/moments', { cursor: cur(q(url, 'cursor')) })), service));
  H('GET', '/pulse', async () => cleanPulse(await call(hubPath('/pulse'))));

  // §10 mutes and notices
  H('GET', '/mutes', async () => {
    const r = await call(hubPath('/mutes'));
    return { users: (Array.isArray(r.users) ? r.users.slice(0, 500) : []).map((u) => cleanCard(u, service)).filter(Boolean) };
  });
  H('PUT', `/mutes/(${ID})`, async (req, m) => {
    await call(hubPath(`/mutes/${seg(m[1])}`), { method: 'PUT' });
    return { ok: true };
  });
  H('DELETE', `/mutes/(${ID})`, async (req, m) => {
    await call(hubPath(`/mutes/${seg(m[1])}`), { method: 'DELETE' });
    return { ok: true };
  });
  H('GET', '/notices', async () => cleanNotices(await call(hubPath('/notices'))));
  H('POST', '/notices/seen', async () => {
    await call(hubPath('/notices/seen'), { method: 'POST' });
    return { ok: true };
  });
}

