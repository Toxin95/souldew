// "My templates" (docs/HUB.md §7): rule templates that work signed in and signed out. Signed out they are kept in one
// file on this computer (hub-templates.json in the data folder – rule values and names only, nothing about the player).
// Signed in the account is where they live: the local ones go up once (each with a client_key, so a second upload is a
// no-op on the service) and are then removed here; the account's list is kept as a copy for when the service can't be
// reached – shown read-only, and a template made offline waits here until the next sync.
//
// Routes (index.mjs): /api/account/hub/templates[...] – the service's paths, signed in or not.
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { httpError, writeFileAtomic } from '../fsutil.mjs';
import { cleanTemplate, templateBody } from './hub-clean.mjs';
import { hubPath } from './hub.mjs';
import { cleanText, oneOf, id as cleanId } from '../../../shared/social.mjs';

const ID = '[A-Za-z0-9_-]{3,64}';
export const LOCAL_MAX = 100;
const SCOPES = ['mine', 'saved', 'popular', 'new', 'friends'];

/** The client_key of a local template for an account: stable, and different per account. */
export const clientKey = (localId, accountId) => createHash('sha256').update(`${localId}:${accountId}`).digest('base64url').slice(0, 32);

const offline = (e) => e?.code === 'acctOffline';
const notFound = () => httpError(404, 'Template not found', 'acct', { code: 'not_found' });

/**
 * file: where the local templates are kept; call(path, opts): an authorized call of the service (throws the page's
 * error); signedIn(): is anybody signed in; accountId(): who; service: the base URL (avatars); now; appVersion: this
 * app's version – a new template is marked with it, and every answer carries it (the page applies templates by it).
 */
export function createTemplates({ file, call, signedIn, accountId, service = null, now = Date.now, appVersion = '0.0.0' }) {
  let state = null;
  let syncing = null;

  function load() {
    if (state) return state;
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'));
      state = {
        local: (Array.isArray(raw?.local) ? raw.local : []).map((x) => fromStore(x)).filter(Boolean).slice(0, LOCAL_MAX),
        copies: raw?.copies && typeof raw.copies === 'object' ? Object.fromEntries(Object.entries(raw.copies).filter(([k]) => cleanId(k)).map(([k, v]) => [k, (Array.isArray(v) ? v : []).map((x) => cleanTemplate(x, service)).filter(Boolean).slice(0, LOCAL_MAX)])) : {},
      };
    } catch {
      state = { local: [], copies: {} };
    }
    return state;
  }
  function save() {
    mkdirSync(dirname(file), { recursive: true });
    writeFileAtomic(file, JSON.stringify(state, null, 1));
  }
  /** A local template as stored → the page's Template (local: true), or null. */
  function fromStore(x) {
    const t = cleanTemplate({ ...x, mine: true, author: null }, service);
    if (!t || !/^l-[a-f0-9]{12}$/.test(t.id)) return null;
    return { ...t, visibility: 'private', saved_from: null, state: 'visible', local: true };
  }

  const stamp = () => new Date(now()).toISOString();
  function newLocal(body) {
    const s = load();
    if (s.local.length >= LOCAL_MAX) throw httpError(409, 'Too many templates', 'acct', { code: 'limit_reached' });
    let tid;
    do tid = `l-${randomBytes(6).toString('hex')}`; while (s.local.some((x) => x.id === tid));
    const t = fromStore({ ...body, id: tid, version: 1, at: stamp(), updated_at: stamp() });
    s.local.unshift(t);
    save();
    return t;
  }
  const localOf = (tid) => load().local.find((x) => x.id === tid) || null;

  /** Upload the local templates to the account (once – the client_key makes a second upload a no-op). */
  function syncUp() {
    if (!signedIn()) return Promise.resolve();
    const s = load();
    if (!s.local.length) return Promise.resolve();
    syncing ||= (async () => {
      const acc = accountId();
      for (const t of [...s.local]) {
        const body = templateBody({ client_key: clientKey(t.id, acc), name: t.name, description: t.description, game: t.game, game_id: t.game_id, mode: t.mode, keys: t.keys, modes: t.modes, visibility: 'private', app_version: t.app_version });
        try {
          await call(hubPath('/templates'), { method: 'POST', json: body });
        } catch (e) {
          if (offline(e) || e?.status === 401) break; // later
          // refused for good (a name the filter won't take, the account's limit): it stays here, nothing lost
          if (e?.vars?.code === 'limit_reached' || e?.status === 429) break;
          continue;
        }
        s.local = s.local.filter((x) => x.id !== t.id);
        save();
      }
    })().finally(() => { syncing = null; });
    return syncing;
  }

  function keepCopy(list) {
    const acc = accountId();
    if (!acc) return;
    load().copies = { [acc]: list.slice(0, LOCAL_MAX) }; // only the account signed in now
    save();
  }

  async function list(scope, f = {}) {
    if (!signedIn()) {
      if (scope !== 'mine') throw httpError(401, 'Signed out', 'acctSignedOut');
      return { templates: filtered(load().local, f), local: true, offline: false };
    }
    await syncUp().catch(() => {});
    try {
      const r = await call(hubPath('/templates', { scope, ...f }));
      const templates = (Array.isArray(r.templates) ? r.templates.slice(0, 50) : []).map((x) => cleanTemplate(x, service)).filter(Boolean);
      if (scope === 'mine' && !f.q && !f.game_id && !f.mode) keepCopy(templates);
      // a template made while offline is still waiting here: shown with the rest
      return { templates: scope === 'mine' ? [...filtered(load().local, f), ...templates] : templates, local: false, offline: false };
    } catch (e) {
      if (!offline(e) || scope !== 'mine') throw e;
      return { templates: filtered([...load().local, ...(load().copies[accountId()] || [])], f), local: false, offline: true };
    }
  }

  async function get(tid) {
    const l = localOf(tid);
    if (l) return { template: l };
    if (!signedIn()) throw notFound();
    try {
      const r = await call(hubPath(`/templates/${encodeURIComponent(tid)}`));
      const t = cleanTemplate(r.template, service);
      if (!t) throw notFound();
      return { template: t };
    } catch (e) {
      const kept = offline(e) && (load().copies[accountId()] || []).find((x) => x.id === tid);
      if (kept) return { template: kept, offline: true };
      throw e;
    }
  }

  async function create(b) {
    const body = templateBody({ ...b, app_version: appVersion });
    if (!signedIn()) return { template: newLocal({ ...body, visibility: 'private' }) };
    try {
      const r = await call(hubPath('/templates'), { method: 'POST', json: body });
      return { template: cleanTemplate(r.template, service) };
    } catch (e) {
      // offline: kept here and uploaded with the next sync (private – sharing needs the service)
      if (offline(e)) return { template: newLocal({ ...body, visibility: 'private' }), offline: true };
      throw e;
    }
  }

  async function patch(tid, b) {
    const l = localOf(tid);
    if (l) {
      const body = templateBody(b, true);
      if (body.visibility && body.visibility !== 'private') throw httpError(401, 'Signed out', 'acctSignedOut'); // sharing needs the account
      const rulesChanged = (body.keys && JSON.stringify(body.keys) !== JSON.stringify(l.keys)) || (body.modes && JSON.stringify(body.modes) !== JSON.stringify(l.modes));
      const next = fromStore({ ...l, ...body, version: l.version + (rulesChanged ? 1 : 0), updated_at: stamp() });
      const s = load();
      s.local = s.local.map((x) => (x.id === tid ? next : x));
      save();
      return { template: next };
    }
    if (!signedIn()) throw notFound();
    return { template: cleanTemplate((await call(hubPath(`/templates/${encodeURIComponent(tid)}`), { method: 'PATCH', json: templateBody(b, true) })).template, service) };
  }

  async function remove(tid) {
    if (localOf(tid)) {
      const s = load();
      s.local = s.local.filter((x) => x.id !== tid);
      save();
      return { ok: true };
    }
    if (!signedIn()) throw notFound();
    await call(hubPath(`/templates/${encodeURIComponent(tid)}`), { method: 'DELETE' });
    const s = load();
    const acc = accountId();
    if (s.copies[acc]) {
      s.copies[acc] = s.copies[acc].filter((x) => x.id !== tid);
      save();
    }
    return { ok: true };
  }

  async function action(tid, what, b) {
    const l = localOf(tid);
    if (l) {
      if (what === 'duplicate') {
        const name = cleanText(b?.name, 40) || l.name;
        return { template: newLocal({ name, description: l.description, game: l.game, game_id: l.game_id, mode: l.mode, keys: l.keys, modes: l.modes, app_version: l.app_version }) };
      }
      if (what === 'use') return { template: l };
      throw httpError(400, 'Not for a local template', 'acct', { code: 'invalid_field', field: 'id' });
    }
    if (!signedIn()) throw what === 'use' ? notFound() : httpError(401, 'Signed out', 'acctSignedOut');
    const json = what === 'duplicate' ? (cleanText(b?.name, 40) ? { name: cleanText(b.name, 40) } : {}) : undefined;
    const r = await call(hubPath(`/templates/${encodeURIComponent(tid)}/${what}`), { method: 'POST', ...(json ? { json } : {}) });
    return { template: cleanTemplate(r.template, service) };
  }

  /** The template of the week (§7, 1b) – null signed out, offline or before anyone used one this week (the page shows the most popular then). */
  async function ofWeek() {
    const none = { template: null, week: null, used_by_week: 0 };
    if (!signedIn()) return none;
    try {
      const r = await call(hubPath('/templates/week'));
      return { template: cleanTemplate(r?.template, service), week: typeof r?.week === 'string' && /^\d{4}-W\d{2}$/.test(r.week) ? r.week : null, used_by_week: Number.isInteger(r?.used_by_week) && r.used_by_week >= 0 ? r.used_by_week : 0 };
    } catch (e) {
      if (offline(e) || e?.status === 404) return { ...none, offline: offline(e) };
      throw e;
    }
  }

  return {
    syncUp, list, get, create, patch, remove, action, ofWeek,
    /** index.mjs: the routes (signed in or not). */
    routes(route, readJson) {
      const withVersion = (p) => p.then((r) => ({ ...r, app_version: appVersion }));
      route('GET', '/hub/templates', (req, m, url) => {
        const p = url?.searchParams;
        const f = {
          q: cleanText(p?.get('q') || '', 40) || undefined,
          game_id: /^[a-z0-9-]{1,48}$/.test(p?.get('game_id') || '') ? p.get('game_id') : undefined,
          mode: oneOf(p?.get('mode'), ['soullink', 'nuzlocke', 'any'], undefined),
        };
        return withVersion(list(oneOf(p?.get('scope'), SCOPES, 'mine'), f));
      });
      route('GET', '/hub/templates/week', () => withVersion(ofWeek())); // before /:id ("week" looks like an id)
      route('GET', `/hub/templates/(${ID})`, (req, m) => withVersion(get(m[1])));
      route('POST', '/hub/templates', async (req) => create(await readJson(req)));
      route('PATCH', `/hub/templates/(${ID})`, async (req, m) => patch(m[1], await readJson(req)));
      route('DELETE', `/hub/templates/(${ID})`, (req, m) => remove(m[1]));
      route('POST', `/hub/templates/(${ID})/(duplicate|save|update-copy|use)`, async (req, m) => withVersion(action(m[1], m[2], await readJson(req))));
    },
  };
}

/** The templates kept here, filtered like the service filters its lists (q: name or description; game; mode). */
function filtered(list, { q, game_id: g, mode: m } = {}) {
  const s = (q || '').toLowerCase();
  return list.filter((t) => (!s || t.name.toLowerCase().includes(s) || t.description.toLowerCase().includes(s)) && (!g || !t.game_id || t.game_id === g) && (!m || t.mode === 'any' || t.mode === m));
}
