// A small fake of the Community Hub's /v1/hub/* (souldew-accounts docs/HUB.md), plugged into the fake accounts service
// (./fakeaccounts.mjs f.extra) – just enough for the app's tests: settings, runs, events, live, trophies, templates,
// lobbies and the challenge, each request kept in `hub.log`. Strict like the real one about unknown fields.
import { randomBytes } from 'node:crypto';

const rid = (p) => `${p}_${randomBytes(8).toString('base64url')}`;
const unknown = (body, allowed) => Object.keys(body || {}).some((k) => !allowed.includes(k));

export function attachFakeHub(fake) {
  const hub = {
    settings: new Map(), // user id → settings
    runs: [], events: [], live: new Map(), trophies: new Map(), templates: new Map(), lobbies: new Map(), log: [],
    challenge: null,
    /** 1b: what GET /moments, /pulse and /templates/week answer (raw, as the service would), and challenge progress sent */
    moments: [], pulse: { online: 0, live: 0 }, templateOfWeek: null, progress: [],
    /** the next answer of a path ({ status, code, extra? }) – once */
    fail: new Map(),
    /** §14 the pinboard: pins per user, uploads by id ({ owner, bytes, type }); mediaType overrides the answer's type */
    pins: new Map(), media: new Map(), mediaType: null, mediaRaw: null,
    /** GET /v1/hub/me's posting state ({ code, until? } or null) */
    posting: null,
  };
  const settingsOf = (uid) => {
    if (!hub.settings.has(uid)) hub.settings.set(uid, { age_band: null, rules_accepted: false, chronicle: 'off', feed: false, live_watch: 'off', wall: 'friends', public_profile: false });
    return hub.settings.get(uid);
  };
  hub.setup = (user, s = {}) => Object.assign(settingsOf(user.id), { age_band: '16_plus', rules_accepted: true, ...s });
  const meOf = (u) => ({ settings: settingsOf(u.id), discord_linked: true, posting: hub.posting, new_account_until: null, notices_unseen: 0, profile_url: settingsOf(u.id).public_profile ? `https://souldew.app/u/${u.handle}` : null });
  const tplView = (t, u, card) => ({ ...t, author: t.authorId ? card(fake.users.get(t.authorId)) : null, mine: t.owner === u.id, saved_by_me: false });

  fake.extra = async ({ req, res, path, q, body, u, json, err, card }) => {
    if (!path.startsWith('/v1/hub/')) return false;
    hub.log.push({ method: req.method, path, query: q, body, user: u.id });
    const f = hub.fail.get(`${req.method} ${path}`);
    if (f) {
      hub.fail.delete(`${req.method} ${path}`);
      err(f.status, f.code, f.extra);
      return true;
    }
    const s = settingsOf(u.id);
    let m;
    if (path === '/v1/hub/me' && req.method === 'GET') return json(200, meOf(u)) || true;
    if (path === '/v1/hub/me' && req.method === 'PUT') {
      if (unknown(body, ['age_band', 'accept_rules', 'chronicle', 'feed', 'live_watch', 'wall', 'public_profile'])) return err(400, 'unknown_field') || true;
      if (body.age_band === 'under_13') return err(403, 'age_refused') || true;
      if (body.age_band) s.age_band = body.age_band;
      if (body.accept_rules) s.rules_accepted = true;
      if (s.age_band === '13_15' && (body.chronicle === 'public' || body.wall === 'public' || body.public_profile === true)) return err(403, 'age_restricted') || true;
      for (const k of ['chronicle', 'feed', 'live_watch', 'wall', 'public_profile']) if (body[k] !== undefined) s[k] = body[k];
      return json(200, meOf(u)) || true;
    }
    if (!s.age_band || !s.rules_accepted) return err(403, 'hub_setup_required') || true;
    // §14 the pinboard (only the shapes the app needs; the real checks are the service's)
    if ((m = path.match(/^\/v1\/hub\/users\/([^/]+)\/pinboard$/)) && req.method === 'GET') {
      const own = m[1] === u.id;
      return json(200, { pins: hub.pins.get(m[1]) || [], visibility: 'friends', mine: own, max: 6, limits: {}, ...(own ? { media_allowed: true, media_block: null } : {}) }) || true;
    }
    if (path === '/v1/hub/pinboard/media' && req.method === 'POST') {
      const id = `pmd_${randomBytes(16).toString('base64url')}`;
      hub.media.set(id, { owner: u.id, bytes: body.bytes });
      return json(201, { media: { id, type: 'png', width: 4, height: 4, frames: 1, bytes: body.bytes.length } }) || true;
    }
    if ((m = path.match(/^\/v1\/hub\/media\/(pmd_[A-Za-z0-9_-]{22})$/)) && req.method === 'GET') {
      const md = hub.media.get(m[1]);
      if (!md) return err(404, 'not_found') || true;
      res.writeHead(200, { 'Content-Type': hub.mediaType || 'image/png', 'X-Content-Type-Options': 'nosniff' });
      res.end(hub.mediaRaw || md.bytes);
      return true;
    }
    if (path === '/v1/hub/pinboard' && req.method === 'POST') {
      if (unknown(body, ['kind', 'text', 'media_id', 'caption'])) return err(400, 'unknown_field') || true;
      const list = hub.pins.get(u.id) || [];
      const md = body.media_id ? hub.media.get(body.media_id) : null;
      const pin = { id: `pin_${randomBytes(16).toString('base64url')}`, kind: body.kind, text: body.text ?? body.caption ?? '', state: 'visible', position: list.length,
        media: md ? { id: body.media_id, type: 'png', width: 4, height: 4, frames: 1, bytes: md.bytes.length } : null, at: new Date().toISOString(), updated_at: new Date().toISOString() };
      hub.pins.set(u.id, [...list, pin]);
      return json(201, { pin }) || true;
    }
    if (path === '/v1/hub/me/trophies' && req.method === 'PUT') {
      if (s.chronicle === 'off') return err(409, 'chronicle_off') || true;
      hub.trophies.set(u.id, body.ids);
      return json(200, { ok: true }) || true;
    }
    if (path === '/v1/hub/runs' && req.method === 'POST') {
      if (unknown(body, ['client_key', 'name', 'game', 'game_id', 'system', 'mode', 'result', 'started_at', 'ended_at', 'duration_min', 'badges', 'deaths', 'partner_ids', 'partner_count', 'team', 'graveyard', 'rules', 'challenge_week'])) return err(400, 'unknown_field') || true;
      if (s.chronicle === 'off') return err(409, 'chronicle_off') || true;
      const seen = hub.runs.find((r) => r.owner === u.id && r.client_key === body.client_key);
      if (seen) return json(200, { run: { ...seen, owner: card(u) }, challenge: null }) || true;
      const run = { id: rid('r'), owner: u.id, ...body, reactions: {}, my_reactions: [], comments: 0 };
      hub.runs.push(run);
      return json(201, { run: { ...run, owner: card(u), mine: true }, challenge: body.challenge_week ? { submitted: true } : null }) || true;
    }
    if ((m = /^\/v1\/hub\/users\/([^/]+)\/runs$/.exec(path)) && req.method === 'GET') {
      const runs = hub.runs.filter((r) => r.owner === m[1] && (!q.mode || q.mode === 'all' || r.mode === q.mode));
      return json(200, { runs: runs.map((r) => ({ ...r, owner: card(fake.users.get(r.owner)) })), next_cursor: null, records: { runs: runs.length, wins: runs.filter((r) => r.result === 'won').length, longest_min: null, fewest_deaths_win: null, most_badges: null } }) || true;
    }
    if (path === '/v1/hub/events' && req.method === 'POST') {
      if ((body.kind === 'death' || body.kind === 'mode') && (s.chronicle !== 'public' || s.age_band !== '16_plus')) return err(409, 'moments_off') || true;
      if (body.kind === 'badge' && !s.feed && s.chronicle !== 'public') return err(409, 'feed_off') || true;
      hub.events.push({ by: u.id, ...body });
      return json(201, { ok: true }) || true;
    }
    if (path === '/v1/hub/live' && req.method === 'PUT') {
      if (s.live_watch === 'off') return err(409, 'live_off') || true;
      hub.live.set(u.id, { ...body, at: Date.now() });
      return json(200, { ok: true, every: hub.liveEvery ?? 20 }) || true;
    }
    if (path === '/v1/hub/live' && req.method === 'DELETE') {
      hub.live.delete(u.id);
      return json(200, { ok: true }) || true;
    }
    if (path === '/v1/hub/challenge' && req.method === 'GET') return json(200, { challenge: hub.challenge }) || true;
    if (path === '/v1/hub/challenge/progress' && req.method === 'PUT') {
      if (unknown(body, ['week', 'badges', 'deaths'])) return err(400, 'unknown_field') || true;
      if (s.chronicle === 'off') return err(409, 'chronicle_off') || true;
      hub.progress.push({ by: u.id, ...body });
      return json(200, { submitted: true }) || true;
    }
    // §2 Hall of Fame / Graveyard (1b: pages of 2 here, counts over all)
    if ((path === '/v1/hub/hof' || path === '/v1/hub/graveyard') && req.method === 'GET') {
      const won = path.endsWith('/hof');
      const all = hub.runs.filter((r) => (won ? r.result === 'won' : r.result === 'failed')).sort((a, b) => String(b.ended_at).localeCompare(String(a.ended_at)));
      const from = q.cursor ? Number(q.cursor.slice(1)) : 0;
      const page = all.slice(from, from + 2).map((r) => ({ ...r, owner: card(fake.users.get(r.owner)) }));
      const out = { runs: page, next_cursor: from + 2 < all.length ? `c${from + 2}` : null, counts: { week: all.length, all: all.length + 5 } };
      if (won) out.newest = q.cursor ? null : page[0] || null;
      return json(200, out) || true;
    }
    // §9 live (GET: friends, or 1b scope=community)
    if (path === '/v1/hub/live' && req.method === 'GET') {
      const list = [...hub.live.entries()].filter(([id]) => id !== u.id && (q.scope !== 'community' || settingsOf(id).live_watch === 'public'))
        .map(([id, l]) => ({ ...l, user: card(fake.users.get(id)), minutes: l.minutes, updated: new Date(l.at).toISOString(), viewers: 2, friend: q.scope !== 'community' }));
      return json(200, q.scope === 'community' ? { live: list, total: list.length + 10 } : { live: list }) || true;
    }
    // §13 the community at large (1b)
    if (path === '/v1/hub/moments' && req.method === 'GET') return json(200, { moments: hub.moments.map((x) => ({ ...x, user: x.userId ? card(fake.users.get(x.userId)) : null })), next_cursor: null }) || true;
    if (path === '/v1/hub/pulse' && req.method === 'GET') return json(200, { ...hub.pulse, at: new Date().toISOString() }) || true;
    if (path === '/v1/hub/templates/week' && req.method === 'GET') {
      const t = hub.templateOfWeek && hub.templates.get(hub.templateOfWeek);
      return json(200, { template: t ? tplView(t, u, card) : null, week: '2026-W49', used_by_week: t ? 3 : 0 }) || true;
    }
    // §7 templates
    if (path === '/v1/hub/templates' && req.method === 'GET') {
      const scope = q.scope || 'mine';
      const list = [...hub.templates.values()].filter((t) => (scope === 'mine' ? t.owner === u.id : t.visibility === 'public' && t.owner !== u.id));
      return json(200, { templates: list.map((t) => tplView(t, u, card)) }) || true;
    }
    if (path === '/v1/hub/templates' && req.method === 'POST') {
      if (unknown(body, ['client_key', 'name', 'description', 'game', 'game_id', 'mode', 'keys', 'modes', 'visibility', 'app_version'])) return err(400, 'unknown_field') || true;
      const seen = body.client_key && [...hub.templates.values()].find((t) => t.owner === u.id && t.client_key === body.client_key);
      if (seen) return json(200, { template: tplView(seen, u, card) }) || true;
      const t = { id: rid('t'), owner: u.id, authorId: u.id, client_key: body.client_key || null, name: body.name, description: body.description || '', game: body.game || '', game_id: body.game_id || null,
        mode: body.mode, keys: body.keys, modes: body.modes || [], version: 1, app_version: body.app_version, visibility: body.visibility || 'private', state: 'visible', saved_from: null,
        stats: { started: 0, finished: 0, won: 0, saves: 0 }, at: new Date().toISOString(), updated_at: new Date().toISOString() };
      hub.templates.set(t.id, t);
      return json(201, { template: tplView(t, u, card) }) || true;
    }
    if ((m = /^\/v1\/hub\/templates\/([^/]+)(?:\/([a-z-]+))?$/.exec(path))) {
      const t = hub.templates.get(m[1]);
      if (!t || (t.owner !== u.id && t.visibility === 'private')) return err(404, 'not_found') || true;
      if (!m[2] && req.method === 'GET') return json(200, { template: tplView(t, u, card) }) || true;
      if (!m[2] && req.method === 'PATCH') {
        if (t.owner !== u.id) return err(404, 'not_found') || true;
        const rules = (body.keys && JSON.stringify(body.keys) !== JSON.stringify(t.keys)) || (body.modes && JSON.stringify(body.modes) !== JSON.stringify(t.modes));
        Object.assign(t, body, { version: t.version + (rules ? 1 : 0), updated_at: new Date().toISOString() });
        return json(200, { template: tplView(t, u, card) }) || true;
      }
      if (!m[2] && req.method === 'DELETE') {
        hub.templates.delete(t.id);
        return json(200, { ok: true }) || true;
      }
      if (m[2] === 'save' || m[2] === 'duplicate') {
        const c = { ...t, id: rid('t'), owner: u.id, client_key: null, visibility: 'private', name: body?.name || t.name, saved_from: m[2] === 'save' ? { id: t.id, author: card(fake.users.get(t.authorId)), version: t.version, current_version: t.version, updated: false } : null };
        hub.templates.set(c.id, c);
        return json(201, { template: tplView(c, u, card) }) || true;
      }
      if (m[2] === 'update-copy') {
        const src = t.saved_from && hub.templates.get(t.saved_from.id);
        if (src) Object.assign(t, { keys: src.keys, modes: src.modes, version: src.version, saved_from: { ...t.saved_from, version: src.version, current_version: src.version, updated: false } });
        return json(200, { template: tplView(t, u, card) }) || true;
      }
      if (m[2] === 'use') {
        t.stats.started++;
        return json(200, { template: tplView(t, u, card) }) || true;
      }
    }
    // §6 lobbies (create, read, join)
    if (path === '/v1/hub/lobbies' && req.method === 'POST') {
      const l = { id: rid('l'), source: 'app', host: card(u), host_name: u.display_name, ...body, taken: 1, members: [card(u)], state: 'open', discord_url: null, reliability: null, at: new Date().toISOString(), rules: { template: null, changed: false, keys: body.rules?.keys || {}, modes: body.rules?.modes || [] } };
      hub.lobbies.set(l.id, l);
      return json(201, { lobby: { ...l, mine: true, joined: true } }) || true;
    }
    if ((m = /^\/v1\/hub\/lobbies\/([^/]+)$/.exec(path)) && req.method === 'GET') {
      const l = hub.lobbies.get(m[1]);
      return l ? json(200, { lobby: l }) || true : err(404, 'not_found') || true;
    }
    if (path === '/v1/hub/notices' && req.method === 'GET') return json(200, { notices: hub.notices || [], unseen: (hub.notices || []).filter((n) => !n.seen).length }) || true;
    if ((m = /^\/v1\/hub\/lobbies\/([^/]+)\/join$/.exec(path)) && req.method === 'POST') {
      const l = hub.lobbies.get(m[1]);
      if (!l) return err(404, 'not_found') || true;
      l.taken++;
      return json(200, { lobby: l, prefill: { game: l.game, game_id: l.game_id, mode: l.mode, seats: l.seats, rules: l.rules, host: l.host } }) || true;
    }
    return err(404, 'not_found') || true;
  };
  return hub;
}
