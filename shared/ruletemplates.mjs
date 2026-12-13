// Rule templates (Community Hub, docs/HUB.md §7 on the accounts service): a run's rules saved under a name – kept on
// this computer when signed out, synced when signed in, shared with friends or everyone, loaded into the new-run wizard,
// a lobby or a weekly challenge. Pure: the page (web/lib/mytemplates.mjs), the local server (server/lib/accounts/hub.mjs)
// and the tests use the same rules.
//
// A template carries `keys` (the rule values, shared/rules.mjs names – the 3.1 challenge modes included: they are rules,
// `roulette`, `bomb`, `bombBlast` …, shared/modes.mjs) and `modes` (a list for twists that aren't rules – none in this
// app version; a template from a newer app may name some). Applying one never half-applies: a key or mode this app
// doesn't know, or a template made with a newer app, asks for an update instead (`needsUpdate`). What doesn't fit the
// game or the run's mode is skipped and said (`skipped`) – never silently.
import { SOULLINK_RULE_KEYS } from './hostrules.mjs';
import { CHEAT_GROUPS } from './rules.mjs';
import { LIVES_MIN, LIVES_MAX } from './lives.mjs';
import { CLOCK_MAX } from './clock.mjs';
import { MODE_RULE_KEYS, SOULLINK_ONLY, BOMB_LIVES_MIN, BOMB_LIVES_MAX } from './modes.mjs';

/** The solo Nuzlocke's rules (the wizard's NuzlockeRules + lives, balls and type help – not the tool settings). */
export const NUZLOCKE_RULE_KEYS = ['autoDeath', 'blackout', 'deathless', 'dupes', 'missedDupes', 'shinyClause', 'gifts', 'statics', 'typeClause',
  'nicknames', 'cheats', 'cheatSet', 'levelCaps', 'hardCap', 'noBattleItems', 'setMode', 'centerLimit', 'lives', 'livesPool', 'typeHelp', 'startAtBalls',
  // the challenge modes a solo run can have (Random link needs a partner)
  ...MODE_RULE_KEYS.filter((k) => !SOULLINK_ONLY.includes(k))];

/** The rules a template of each mode may hold ('any': a template for both – each run takes what fits). */
export const TEMPLATE_KEYS = {
  soullink: SOULLINK_RULE_KEYS,
  nuzlocke: NUZLOCKE_RULE_KEYS,
};
const ALL_KEYS = new Set([...SOULLINK_RULE_KEYS, ...NUZLOCKE_RULE_KEYS]);

/** The twists outside the rules this app knows (none – 3.1's challenge modes are rules, in `keys`). Another one needs a newer app. */
export const KNOWN_MODES = [];

export const TEMPLATE_MODES = ['soullink', 'nuzlocke', 'any'];
export const NAME_MAX = 40;
export const DESCRIPTION_MAX = 300;
export const MAX_KEYS = 60;
export const MAX_MODES = 12;
export const KEY_RE = /^[A-Za-z][A-Za-z0-9]{0,31}$/;
export const VALUE_RE = /^[A-Za-z0-9 ,_-]*$/;
export const MODE_RE = /^[a-z][a-z0-9-]{0,31}$/;

const bool = (v) => typeof v === 'boolean';
const oneOf = (...xs) => (v) => xs.includes(v);
const intIn = (lo, hi) => (v) => Number.isInteger(v) && v >= lo && v <= hi;
const cheatSet = (v) => v === 'all' || (typeof v === 'string' && v.length > 0 && v.split(',').every((g) => CHEAT_GROUPS.includes(g)));

// what each rule may be (per mode where they differ) – a value outside it is a newer app's option or nonsense
const VALID = {
  soullink: {
    typeClause: oneOf('off', 'party', 'global'), dupes: oneOf('off', 'player', 'both'), gifts: oneOf('area', 'free'), levelCaps: bool,
  },
  nuzlocke: {
    typeClause: oneOf('off', 'party'), dupes: oneOf('off', 'species', 'line'), gifts: oneOf('area', 'free', 'banned'),
    levelCaps: oneOf(false, 'warn', 'strict'),
  },
  both: {
    missedDupes: bool, shinyClause: bool, failKillsPair: bool, hardCap: bool, cheats: bool, cheatSet, typeHelp: bool, autoAssign: bool,
    autoDeath: bool, startAtBalls: bool, linkBattleDeaths: bool, raidDeaths: bool, saveImports: bool, deathless: bool, nicknames: bool,
    noBattleItems: bool, setMode: bool,
    lives: (v) => v === 0 || intIn(LIVES_MIN, LIVES_MAX)(v), livesPool: oneOf('shared', 'player'),
    linkTrades: oneOf('on', 'off'), linkBattles: oneOf('on', 'off'), linkWagers: oneOf('on', 'off'), linkWagerCap: intIn(0, 999999),
    raids: oneOf('on', 'off'), itemGifts: oneOf('on', 'off'), clock: intIn(0, CLOCK_MAX),
    blackout: oneOf('party', 'box', 'off'), statics: oneOf('area', 'free', 'banned'), centerLimit: intIn(0, 9),
    // the challenge modes (3.1)
    roulette: bool, rouletteRespin: bool, typeLottery: bool, typeLotteryEach: bool, bossDeath: bool, tightCaps: bool,
    bomb: bool, bombBlast: oneOf('run', 'lives'), bombLives: intIn(BOMB_LIVES_MIN, BOMB_LIVES_MAX), randomLink: bool,
  },
};
const validFor = (mode, key) => VALID[mode]?.[key] || VALID.both[key] || null;

// the rules only some games have (the context says; unknown → kept)
const LINK_KEYS = ['linkTrades', 'linkBattles', 'linkBattleDeaths', 'linkWagers', 'linkWagerCap'];
const RAID_KEYS = ['raids', 'raidDeaths'];
/** The games that hold the hard level cap (shared/live/hardcap.mjs HARDCAP_PROVEN – the originals, not hacks). */
export const HARDCAP_GAMES = /^pokemon-(ruby|sapphire|emerald)(-[a-z]{2})?$/;

/** "3.1.0" > "3.0.3"? (anything unreadable counts as not newer) */
export function newerVersion(a, b) {
  const pa = String(a || '').split('.').map(Number);
  const pb = String(b || '').split('.').map(Number);
  if (pa.length !== 3 || pb.length !== 3 || [...pa, ...pb].some((n) => !Number.isInteger(n) || n < 0)) return false;
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] > pb[i];
  return false;
}

/** A value a template may carry (docs/HUB.md §7): bool, finite number or a short plain string. */
const storable = (v) => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && v.length <= 32 && VALUE_RE.test(v));

/**
 * A run's rules → a template's `keys` + `modes` (only the rules of `mode` that a template can carry – the host's
 * signature and the tool settings stay out). meta: { name, description, game, gameId, mode, appVersion }.
 * → a draft for saveTemplate / POST /v1/hub/templates.
 */
export function templateFromRules(rules, modes = [], meta = {}) {
  const mode = TEMPLATE_KEYS[meta.mode] ? meta.mode : 'soullink';
  const keys = {};
  const r = rules && typeof rules === 'object' && !Array.isArray(rules) ? rules : {};
  for (const k of TEMPLATE_KEYS[mode]) {
    const v = r[k];
    if (v === undefined || v === null || !storable(v)) continue;
    keys[k] = v;
  }
  return {
    name: String(meta.name || '').trim().slice(0, NAME_MAX),
    description: String(meta.description || '').trim().slice(0, DESCRIPTION_MAX),
    game: meta.game ? String(meta.game).slice(0, 60) : '',
    game_id: meta.gameId && /^[a-z0-9-]{1,48}$/.test(meta.gameId) ? meta.gameId : null,
    mode,
    keys,
    modes: (Array.isArray(modes) ? modes : []).filter((m) => typeof m === 'string' && MODE_RE.test(m)).slice(0, MAX_MODES),
    app_version: meta.appVersion && /^\d+\.\d+\.\d+$/.test(meta.appVersion) ? meta.appVersion : '0.0.0',
  };
}

/**
 * A template → what a run of `ctx` takes from it. ctx: { mode ('soullink' | 'nuzlocke'), appVersion, gameId, system,
 * hack (a ROM hack: no hard cap), link (false: the game can't link), raids (false: no raids), clock (false: no clock),
 * boss (false: no Boss sudden death for this game – shared/modes.mjs bossModeAvailable), modes (the twists outside the
 * rules this app knows – default KNOWN_MODES) }.
 * → { keys, modes, skipped: [{ kind: 'rule' | 'mode', id, reason }], needsUpdate }.
 * needsUpdate: a newer app made it, or it names a rule, option or mode this app doesn't know – nothing is applied
 * (keys and modes empty). reason: 'mode' (another run mode's rule), 'game' (this game can't), 'invalid' (a value no
 * app ever had – dropped).
 */
export function applyTemplate(template, ctx = {}) {
  const mode = ctx.mode === 'nuzlocke' ? 'nuzlocke' : 'soullink';
  const known = Array.isArray(ctx.modes) ? ctx.modes : KNOWN_MODES;
  const tpl = template && typeof template === 'object' ? template : {};
  const keysIn = tpl.keys && typeof tpl.keys === 'object' && !Array.isArray(tpl.keys) ? tpl.keys : {};
  const modesIn = Array.isArray(tpl.modes) ? tpl.modes : [];
  const nothing = { keys: {}, modes: [], skipped: [], needsUpdate: true };
  if (ctx.appVersion && newerVersion(tpl.app_version, ctx.appVersion)) return nothing;
  // a rule or a mode this app has never heard of: a newer app's – an update, never a half-applied template
  if (Object.keys(keysIn).some((k) => !ALL_KEYS.has(k)) || modesIn.some((m) => !known.includes(m))) return nothing;
  const keys = {};
  const skipped = [];
  const skip = (id, reason) => skipped.push({ kind: 'rule', id, reason });
  const tplMode = TEMPLATE_KEYS[tpl.mode] ? tpl.mode : null;
  for (const [k, v] of Object.entries(keysIn)) {
    if (!TEMPLATE_KEYS[mode].includes(k)) { skip(k, 'mode'); continue; }
    // a value written for the other mode's options (a solo "line" dupes clause in a SoulLink): it doesn't fit this run
    const valid = validFor(mode, k);
    if (!valid?.(v)) {
      const otherOk = tplMode && tplMode !== mode && validFor(tplMode, k)?.(v);
      skip(k, otherOk ? 'mode' : 'invalid');
      continue;
    }
    if (k === 'hardCap' && v === true && (ctx.hack || (ctx.gameId && !HARDCAP_GAMES.test(ctx.gameId)) || (ctx.system && ctx.system !== 'gba'))) { skip(k, 'game'); continue; }
    if (ctx.link === false && LINK_KEYS.includes(k)) { skip(k, 'game'); continue; }
    if (ctx.raids === false && RAID_KEYS.includes(k)) { skip(k, 'game'); continue; }
    if (ctx.clock === false && k === 'clock' && v !== 0) { skip(k, 'game'); continue; }
    if (ctx.boss === false && k === 'bossDeath' && v === true) { skip(k, 'game'); continue; }
    keys[k] = v;
  }
  // the cheats' list without the cheats: nothing to allow
  if (keys.cheatSet !== undefined && keys.cheats === false) delete keys.cheatSet;
  const modes = [];
  for (const m of modesIn) {
    if (ctx.modeFits && !ctx.modeFits(m)) skipped.push({ kind: 'mode', id: m, reason: 'game' });
    else modes.push(m);
  }
  return { keys, modes, skipped, needsUpdate: false };
}

/** Same rules? (key order doesn't matter; a missing key and an undefined one are the same) */
function sameKeys(a, b) {
  const x = a && typeof a === 'object' ? a : {};
  const y = b && typeof b === 'object' ? b : {};
  const all = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of all) if ((x[k] ?? null) !== (y[k] ?? null)) return false;
  return true;
}

/**
 * Do the rules as they stand differ from the template they started from? ("changed from template" – the lobby form,
 * the run's rules.changed.) Only the keys the template sets count: a rule it leaves alone is the wizard's default.
 */
export function differsFrom(baseKeys, baseModes, keys, modes) {
  const b = baseKeys && typeof baseKeys === 'object' ? baseKeys : {};
  const k = keys && typeof keys === 'object' ? keys : {};
  const picked = Object.fromEntries(Object.keys(b).map((x) => [x, k[x]]));
  if (!sameKeys(b, picked)) return true;
  const bm = [...(Array.isArray(baseModes) ? baseModes : [])].sort();
  const m = [...(Array.isArray(modes) ? modes : [])].sort();
  return bm.length !== m.length || bm.some((x, i) => x !== m[i]);
}

/**
 * A template's rules in a few words (the template cards, the lobby's summary line): the rules that make it what it is,
 * in a fixed order. t(key, default, vars): the page's i18n. → string[] (empty: the defaults).
 */
export function rulesSummary(keys, modes, t) {
  const k = keys && typeof keys === 'object' ? keys : {};
  const out = [];
  const on = (x) => x === true || x === 'on';
  if (k.dupes && k.dupes !== 'off') out.push(t('tpl.sumDupes', 'Dupes clause'));
  if (k.typeClause && k.typeClause !== 'off') out.push(k.typeClause === 'global' ? t('tpl.sumTypeGlobal', 'Type rule across teams') : t('tpl.sumType', 'Type rule'));
  if (k.levelCaps === 'strict' || (k.levelCaps === true && k.hardCap !== true)) out.push(t('tpl.sumCaps', 'Level caps'));
  else if (k.levelCaps === 'warn') out.push(t('tpl.sumCapsWarn', 'Level caps (warn)'));
  if (k.levelCaps && k.hardCap === true) out.push(t('tpl.sumHardCap', 'Hard level cap'));
  if (k.deathless === true) out.push(t('tpl.sumDeathless', 'Deathless'));
  if (k.blackout === 'party') out.push(t('tpl.sumBlackout', 'Blackout ends the run'));
  if (k.lives > 0) out.push(t('tpl.sumLives', '{n} lives', { n: k.lives }));
  if (k.gifts === 'banned') out.push(t('tpl.sumNoGifts', 'No gifts'));
  if (k.statics === 'banned') out.push(t('tpl.sumNoStatics', 'No static encounters'));
  if (on(k.noBattleItems)) out.push(t('tpl.sumNoItems', 'No items in battle'));
  if (on(k.setMode)) out.push(t('tpl.sumSet', 'Set mode'));
  if (k.centerLimit > 0) out.push(t('tpl.sumCenters', '{n} Center visits per badge', { n: k.centerLimit }));
  if (k.cheats === true) out.push(t('tpl.sumCheats', 'Cheats allowed'));
  if (k.cheats === false) out.push(t('tpl.sumNoCheats', 'No cheats'));
  if (k.linkTrades === 'off' && k.linkBattles === 'off') out.push(t('tpl.sumNoLink', 'No trades or battles'));
  if (k.typeHelp === false) out.push(t('tpl.sumNoTypeHelp', 'No type help'));
  if (k.startAtBalls === false) out.push(t('tpl.sumFromStart', 'Counts from the start'));
  // the challenge modes, by the names the modes step gives them
  if (k.roulette === true) out.push(t('modes.roulette', 'Hardcore Roulette'));
  if (k.typeLottery === true) out.push(t('modes.typeLottery', 'Type lottery'));
  if (k.bossDeath === true) out.push(t('modes.bossDeath', 'Boss sudden death'));
  if (k.tightCaps === true) out.push(t('modes.tightCaps', 'Tight caps'));
  if (k.bomb === true) out.push(t('modes.bomb', 'Bomb'));
  if (k.randomLink === true) out.push(t('modes.randomLink', 'Random link'));
  for (const m of Array.isArray(modes) ? modes : []) out.push(m);
  return out;
}

/** A skipped rule or mode as the page says it: "Hard level cap – this game can't hold it". */
export function skippedText(s, t, label = (id) => id) {
  const what = label(s.id);
  if (s.reason === 'mode') return t('tpl.skipMode', '{rule} – only in the other kind of run', { rule: what });
  if (s.reason === 'game') return t('tpl.skipGame', '{rule} – this game can’t do it', { rule: what });
  return t('tpl.skipInvalid', '{rule} – a value souldew doesn’t know, left out', { rule: what });
}
