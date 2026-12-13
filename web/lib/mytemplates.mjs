// "My templates" (Community Hub › rule templates, docs/HUB.md §7): a run's rules saved under a name. The page only
// talks to the local server (/api/account/hub/templates – server/lib/accounts/hub-templates.mjs), which keeps them on
// this computer while signed out and syncs them with the souldew account while signed in (the local ones go up once,
// then the account is where they live; offline, the last copy is shown read-only). Pure rules: shared/ruletemplates.mjs.
import { useState, useEffect } from '/vendor/htm-preact.mjs';
import { api } from './api.mjs';

const BASE = '/api/account/hub/templates';
const ID_RE = /^[A-Za-z0-9_-]{3,64}$/;
const path = (id, rest = '') => {
  if (!ID_RE.test(String(id || ''))) throw Object.assign(new Error('Template not found'), { code: 'tplNotFound', status: 404 });
  return `${BASE}/${encodeURIComponent(id)}${rest}`;
};

const subs = new Set();
let version = 0;
/** Something changed (saved, renamed, deleted, copied, synced): every list on the page loads again. */
export function templatesChanged() {
  version++;
  subs.forEach((fn) => fn(version));
}
const changing = (p) => p.then((r) => {
  templatesChanged();
  return r;
});

/**
 * The own templates and the saved copies → { templates, local, offline, synced }. local: kept on this computer (signed
 * out); offline: the account's, as last seen (can't be changed now); scope: 'mine' (default – own + copies) | 'saved'.
 */
export const listMyTemplates = ({ scope = 'mine' } = {}) => api.get(`${BASE}?scope=${encodeURIComponent(scope)}`);

/** Other people's templates (signed in): scope 'popular' | 'new' | 'friends', q, game_id, mode → { templates }. */
export function browseTemplates({ scope = 'popular', q = '', gameId = '', mode = '' } = {}) {
  const p = new URLSearchParams({ scope });
  if (q) p.set('q', q);
  if (gameId) p.set('game_id', gameId);
  if (mode) p.set('mode', mode);
  return api.get(`${BASE}?${p}`);
}

/** One template → { template }. */
export const getTemplate = (id) => api.get(path(id));

/**
 * A new template from a draft (shared/ruletemplates.mjs templateFromRules: name, description, game, game_id, mode,
 * keys, modes, app_version; visibility – private unless said) → { template }.
 */
export const saveTemplate = (draft) => changing(api.post(BASE, draft));

/** Rename, describe, change the rules or who sees it → { template } (rules changed: a new version). */
export const updateTemplate = (id, patch) => changing(api.patch(path(id), patch));

export const deleteTemplate = (id) => changing(api.del(path(id)));

/** A copy of one of the own templates under a new name → { template }. */
export const duplicateTemplate = (id, name) => changing(api.post(path(id, '/duplicate'), name ? { name } : {}));

/** Keep someone else's template as an own copy (with credit to its author) → { template }. */
export const saveCopy = (shared) => changing(api.post(path(shared?.id ?? shared, '/save')));

/** The author changed it: take their new version into the own copy → { template }. */
export const updateCopy = (id) => changing(api.post(path(id, '/update-copy')));

/** Counted as used (a run started with it) – the template itself comes back → { template }. */
export const useTemplate = (id) => api.post(path(id, '/use'));

/**
 * The own templates for a screen, kept up to date: { data, error, loading, reload }. enabled false: nothing loaded.
 */
export function useMyTemplates({ scope = 'mine', enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: enabled });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    subs.add(fn);
    return () => subs.delete(fn);
  }, []);
  useEffect(() => {
    if (!enabled) return undefined;
    let off = false;
    setState((s) => ({ ...s, loading: true }));
    listMyTemplates({ scope }).then((data) => !off && setState({ data, error: null, loading: false }))
      .catch((error) => !off && setState((s) => ({ data: s.data, error, loading: false })));
    return () => { off = true; };
  }, [scope, enabled, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}
