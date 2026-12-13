// The new-run wizard, opened from the Community Hub with something to start from: a lobby just joined (its game, seats
// and the host's exact rules), a rule template ("Use this template") or the weekly challenge ("Start this challenge":
// its game, and the twists souldew has rules for – the rest is listed as honour rules). The wizard (web/views/
// soullink.mjs NewRun) picks the prefill up by its key from the address (`prefill=`), applies the rules with
// shared/ruletemplates.mjs applyTemplate and says what it skipped. Kept in memory only: a reload starts a plain wizard.
import { MODE_RE, KEY_RE } from '/shared/ruletemplates.mjs';
import { cleanText } from '/shared/social.mjs';

const GAME_ID_RE = /^[a-z0-9-]{1,48}$/;
const text = (v, max) => cleanText(v, max);

/**
 * The weekly challenge's twists souldew has a rule for (the Discord bot's twist ids, src/features/challenge.js):
 * mode → the rule values. A twist missing here (or for the run's mode) is an honour rule.
 */
export const CHALLENGE_TWISTS = {
  noItems: { nuzlocke: { noBattleItems: true } },
  levelCaps: { nuzlocke: { levelCaps: 'strict' }, soullink: { levelCaps: true } },
  setMode: { nuzlocke: { setMode: true } },
  noDupes: { nuzlocke: { dupes: 'off' }, soullink: { dupes: 'off' } },
};
/** Twists the wizard sets outside the rules: the randomizer. */
const WIZARD_TWISTS = { randomized: { randomize: true } };

function cleanKeys(k) {
  const out = {};
  if (!k || typeof k !== 'object' || Array.isArray(k)) return out;
  for (const [key, v] of Object.entries(k).slice(0, 60)) {
    if (!KEY_RE.test(key)) continue;
    if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 32)) out[key] = v;
  }
  return out;
}
const cleanModes = (m) => (Array.isArray(m) ? m.filter((x) => typeof x === 'string' && MODE_RE.test(x)).slice(0, 12) : []);

/**
 * Anything the hub hands over → the wizard's prefill: { source, mode, gameId, game, seats, keys, modes, template,
 * changed, host, honour: [{ name, text }], randomize, challengeWeek, lobbyId }.
 * source: 'lobby' (POST /v1/hub/lobbies/:id/join's `prefill`), 'template' (a Template), 'challenge' (a Challenge).
 */
export function cleanPrefill(p) {
  const src = p && typeof p === 'object' ? p : {};
  if (src.challenge || src.source === 'challenge') return fromChallenge(src.challenge || src, src.mode);
  if (src.template || src.source === 'template') return fromTemplate(src.template || src, src.mode);
  return fromLobby(src);
}

const pickMode = (m) => (m === 'nuzlocke' || m === 'together' ? m : 'soullink');
const templateRef = (t) => (t && typeof t === 'object' && t.id ? { id: text(String(t.id), 64), name: text(t.name, 40), version: Number.isInteger(t.version) ? t.version : null } : null);

function fromLobby(p) {
  const r = p.rules && typeof p.rules === 'object' ? p.rules : {};
  return {
    source: 'lobby', mode: pickMode(p.mode), gameId: GAME_ID_RE.test(p.game_id || '') ? p.game_id : null, game: text(p.game, 60),
    seats: Number.isInteger(p.seats) ? Math.max(2, Math.min(4, p.seats)) : null,
    keys: cleanKeys(r.keys), modes: cleanModes(r.modes), template: templateRef(r.template), changed: r.changed === true,
    host: p.host && typeof p.host === 'object' ? { id: text(String(p.host.id || ''), 64), name: text(p.host.name, 40) } : null,
    honour: [], randomize: null, challengeWeek: null, lobbyId: text(String(p.lobby_id || p.lobbyId || ''), 64) || null,
    appVersion: null,
  };
}

function fromTemplate(t, mode) {
  const m = mode === 'nuzlocke' || mode === 'soullink' ? mode : t.mode === 'nuzlocke' ? 'nuzlocke' : 'soullink';
  return {
    source: 'template', mode: m, gameId: GAME_ID_RE.test(t.game_id || '') ? t.game_id : null, game: text(t.game, 60), seats: null,
    keys: cleanKeys(t.keys), modes: cleanModes(t.modes), template: templateRef({ id: t.id, name: t.name, version: t.version }), changed: false,
    host: null, honour: [], randomize: null, challengeWeek: null, lobbyId: null,
    appVersion: typeof t.app_version === 'string' && /^\d+\.\d+\.\d+$/.test(t.app_version) ? t.app_version : null,
  };
}

/** The weekly challenge → its game, the twists that are rules here, and the honour rules for the rest. */
export function fromChallenge(c, mode = 'nuzlocke') {
  const m = mode === 'soullink' ? 'soullink' : 'nuzlocke';
  const keys = {};
  const honour = [];
  let randomize = null;
  for (const tw of Array.isArray(c?.twists) ? c.twists.slice(0, 12) : []) {
    const id = typeof tw?.id === 'string' ? tw.id : '';
    const rule = CHALLENGE_TWISTS[id]?.[m];
    if (rule) Object.assign(keys, rule);
    else if (WIZARD_TWISTS[id]) randomize = true;
    else honour.push({ name: text(tw?.name, 60), text: text(String(tw?.text || '').replace(/\*\*/g, ''), 300) });
  }
  return {
    source: 'challenge', mode: m, gameId: GAME_ID_RE.test(c?.game_id || '') ? c.game_id : null, game: text(c?.game, 60), seats: null,
    keys, modes: [], template: null, changed: false, host: null, honour, randomize,
    challengeWeek: /^\d{4}-W\d{2}$/.test(c?.week || '') ? c.week : null, lobbyId: null, appVersion: null,
  };
}

let pending = null; // { key, prefill }
let counter = 0;

/** The wizard's route and address for a prefill (no game known: the wizard asks for one). */
export function wizardAddress(prefill, key) {
  if (prefill.mode === 'together') return { route: 'soullink', params: { together: '' } };
  return { route: prefill.mode === 'nuzlocke' ? 'nuzlocke' : 'soullink', params: { new: prefill.gameId || '', prefill: key } };
}

/**
 * Open the new-run wizard filled with `prefill` (see cleanPrefill). navigate: the app's (useApp().navigate) – without
 * it the address changes directly. → the cleaned prefill.
 */
export function openWizardWithPrefill(prefill, navigate = null) {
  const p = cleanPrefill(prefill);
  const key = `h${Date.now().toString(36)}${(counter++).toString(36)}`;
  pending = { key, prefill: p };
  const { route, params } = wizardAddress(p, key);
  if (navigate) navigate(route, params);
  else if (typeof location !== 'undefined') {
    const q = new URLSearchParams(params).toString();
    location.hash = `#/${route}${q ? `?${q}` : ''}`;
  }
  return p;
}

/** The prefill for the wizard's `prefill=` key (it stays until another one is opened – the wizard may mount twice). */
export const prefillFor = (key) => (key && pending?.key === key ? pending.prefill : null);
