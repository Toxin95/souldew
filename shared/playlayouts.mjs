// The big play view's arrangement of its cards (web/views/playzones.mjs): which card sits in which zone – left of the
// game, right of it, under it – in which order, which ones are hidden, how wide the side columns are. One layout per
// screen arrangement (DS screens on top of each other, side by side, GBA, Game Boy, the 3DS layouts …): it switches by
// itself when the game's screens switch. Optional named layouts of the player's own can be put on any arrangement.
//
// Stored in config.json (`playLayouts`, POST /api/config – server/app.mjs cleans it with cleanPlayLayouts, the page
// with the same function), so it stays on this computer. Pure: the rules are tested without a page
// (test/playlayouts.test.mjs).

/** The cards a layout places. (A link session's bar and a raid are no cards: they go first where "Who plays" is.) */
export const CARD_IDS = ['place', 'cap', 'battle', 'live', 'team', 'partners'];

/** Where a card can go. In the band layout (wide pictures) left and right are the band's two halves, bottom its middle. */
export const ZONES = ['left', 'right', 'bottom'];

/** The screen arrangements that have a layout of their own, in the order the edit bar lists them. */
export const ARRANGEMENTS = ['ds-tb', 'ds-lr', 'gba', 'gb', '3ds-tb', '3ds-lr', '3ds-large', '3ds-bt', '3ds-top'];

/** Wide pictures: the game on top over the whole width, the cards in a band under it ("columns + band"). */
const WIDE = new Set(['ds-lr', '3ds-lr', '3ds-large']);

/** The side columns: the narrowest and widest a player can make them (px), and the width they start with. */
export const COL_MIN = 260;
export const COL_MAX = 560;
export const COL_DEFAULT = 300;

/** How many layouts of the player's own are kept, and how long a name may be. */
export const CUSTOM_MAX = 12;
export const NAME_MAX = 40;

/** The groups that can go to a window of their own (electron/main.mjs openUndock): everything, or one area. */
export const UNDOCK_GROUPS = ['all', 'place', 'battle', 'team', 'partners'];
/** Which cards each single-area window takes. */
export const GROUP_CARDS = { place: ['place', 'cap'], battle: ['battle'], team: ['live', 'team'], partners: ['partners'] };
/** The window a card goes to on its own ("Open in a window" on a card). */
export const groupOfCard = (id) => Object.keys(GROUP_CARDS).find((g) => GROUP_CARDS[g].includes(id)) || null;

/**
 * The arrangement of a running game: its system and, for the DS and the 3DS, the screen layout the play view shows
 * (views/play.mjs `layout` – 'tb' | 'lr' – and `layout3ds` – shared/ctrlayout.mjs CTR_LAYOUTS).
 */
export function arrangementOf(system, dsLayout = 'tb', ctrLayout = 'tb') {
  if (system === 'nds') return dsLayout === 'lr' ? 'ds-lr' : 'ds-tb';
  if (system === '3ds') return ARRANGEMENTS.includes(`3ds-${ctrLayout}`) ? `3ds-${ctrLayout}` : '3ds-tb';
  if (system === 'gba') return 'gba';
  return 'gb'; // Game Boy and Game Boy Color
}

/** The arrangement's picture is wide: its layout starts as the band. */
export const isWide = (arr) => WIDE.has(arr);

/** The layout an arrangement starts with (and goes back to with "Reset"). */
export function defaultPreset(arr) {
  return {
    kind: isWide(arr) ? 'band' : 'cols',
    left: ['place', 'cap', 'battle'],
    right: ['live', 'team', 'partners'],
    bottom: [],
    hidden: [],
    widths: { left: COL_DEFAULT, right: COL_DEFAULT },
  };
}

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const clampWidth = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(COL_MIN, Math.min(COL_MAX, Math.round(v))) : d);

/**
 * A layout as it may be used: only known cards, each exactly once (the first place it is named wins), the ones it
 * doesn't name back in their default zone, widths within COL_MIN…COL_MAX, a known kind. Anything else in it is dropped.
 */
export function cleanPreset(raw, arr = 'ds-tb') {
  const def = defaultPreset(arr);
  const src = isObj(raw) ? raw : {};
  const seen = new Set();
  const zones = {};
  for (const z of ZONES) {
    const list = Array.isArray(src[z]) ? src[z] : null;
    zones[z] = [];
    if (!list) continue;
    for (const id of list.slice(0, 32)) {
      if (typeof id !== 'string' || !CARD_IDS.includes(id) || seen.has(id)) continue;
      seen.add(id);
      zones[z].push(id);
    }
  }
  // a layout that names no card at all (or junk): the default one
  if (!seen.size) for (const z of ZONES) zones[z] = [...def[z]];
  else {
    for (const z of ZONES) {
      for (const id of def[z]) {
        if (seen.has(id)) continue;
        seen.add(id);
        zones[z].push(id);
      }
    }
  }
  const hidden = [...new Set((Array.isArray(src.hidden) ? src.hidden : []).filter((id) => typeof id === 'string' && CARD_IDS.includes(id)))];
  const w = isObj(src.widths) ? src.widths : {};
  const out = {
    kind: src.kind === 'cols' || src.kind === 'band' ? src.kind : def.kind,
    left: zones.left,
    right: zones.right,
    bottom: zones.bottom,
    hidden,
    widths: { left: clampWidth(w.left, def.widths.left), right: clampWidth(w.right, def.widths.right) },
  };
  if (typeof src.from === 'string' && /^c-[a-z0-9]{4,16}$/.test(src.from)) out.from = src.from;
  return out;
}

/** Two layouts place, hide and size the same (the "changed" tag of an arrangement, whether "Reset" does anything). */
export function samePreset(a, b) {
  const pick = (p) => JSON.stringify([p.kind, p.left, p.right, p.bottom, [...p.hidden].sort(), p.widths.left, p.widths.right]);
  return pick(a) === pick(b);
}

const cleanName = (v) => (typeof v === 'string' ? [...v].filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127).join('').trim().slice(0, NAME_MAX) : '');

/**
 * The whole `playLayouts` setting, cleaned: { v: 1, presets: { [arrangement]: layout }, custom: [{ id, name, preset }] }.
 * Only arrangements it knows, only layouts that differ from the default (a default one isn't kept), at most CUSTOM_MAX
 * layouts of the player's own with a name and an id of the right shape. Junk → the empty setting.
 */
export function cleanPlayLayouts(raw) {
  const out = { v: 1, presets: {}, custom: [] };
  if (!isObj(raw)) return out;
  if (isObj(raw.presets)) {
    for (const arr of ARRANGEMENTS) {
      if (!own(raw.presets, arr)) continue;
      const p = cleanPreset(raw.presets[arr], arr);
      if (!samePreset(p, defaultPreset(arr)) || p.from) out.presets[arr] = p;
    }
  }
  if (Array.isArray(raw.custom)) {
    const ids = new Set();
    for (const c of raw.custom) {
      if (out.custom.length >= CUSTOM_MAX) break;
      if (!isObj(c) || typeof c.id !== 'string' || !/^c-[a-z0-9]{4,16}$/.test(c.id) || ids.has(c.id)) continue;
      const name = cleanName(c.name);
      if (!name) continue;
      ids.add(c.id);
      const preset = cleanPreset(c.preset, 'ds-tb');
      delete preset.from;
      out.custom.push({ id: c.id, name, preset });
    }
  }
  // a layout made from one of the player's own that is gone since: it stays as it is, only the link goes
  for (const p of Object.values(out.presets)) if (p.from && !customIds(out).has(p.from)) delete p.from;
  return out;
}
const customIds = (s) => new Set(s.custom.map((c) => c.id));

/** The layout of an arrangement in the setting (cleaned), or its default. */
export function presetFor(layouts, arr) {
  const p = layouts?.presets?.[arr];
  return p ? cleanPreset(p, arr) : defaultPreset(arr);
}

/** The setting with `preset` for `arr` – a layout equal to the default is dropped (nothing to keep). */
export function withPreset(layouts, arr, preset) {
  const base = cleanPlayLayouts(layouts);
  const p = cleanPreset(preset, arr);
  const presets = { ...base.presets };
  if (samePreset(p, defaultPreset(arr)) && !p.from) delete presets[arr];
  else presets[arr] = p;
  return { ...base, presets };
}

/** A new id for a layout of the player's own (`rand`: 0…1, injectable for tests). */
export function newCustomId(rand = Math.random) {
  let s = '';
  for (let i = 0; i < 8; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(rand() * 36) % 36];
  return `c-${s}`;
}

/** The setting with `preset` kept under `name` as a layout of the player's own (newest first; the oldest go past CUSTOM_MAX). */
export function withCustom(layouts, name, preset, id = newCustomId()) {
  const base = cleanPlayLayouts(layouts);
  const n = cleanName(name);
  if (!n) return base;
  const p = cleanPreset(preset, 'ds-tb');
  delete p.from;
  return cleanPlayLayouts({ ...base, custom: [{ id, name: n, preset: p }, ...base.custom.filter((c) => c.id !== id)].slice(0, CUSTOM_MAX) });
}

/** The setting without the player's layout `id` (arrangements made from it keep their cards, only the link goes). */
export function withoutCustom(layouts, id) {
  const base = cleanPlayLayouts(layouts);
  return cleanPlayLayouts({ ...base, custom: base.custom.filter((c) => c.id !== id) });
}

/** The player's layout `id` put on arrangement `arr` (its kind stays the arrangement's own unless the layout says otherwise). */
export function applyCustom(layouts, arr, id) {
  const base = cleanPlayLayouts(layouts);
  const c = base.custom.find((x) => x.id === id);
  if (!c) return base;
  return withPreset(base, arr, { ...c.preset, from: id });
}

// ---- moving cards (the edit mode's drag and its keyboard menu) ------------------------------------------------------

/** Where card `id` is: { zone, index } (null: not placed). */
export function cardAt(preset, id) {
  for (const z of ZONES) {
    const i = preset[z].indexOf(id);
    if (i >= 0) return { zone: z, index: i };
  }
  return null;
}

/** The layout with card `id` moved into `zone` before position `index` (of that zone without the card; clamped). */
export function moveCard(preset, id, zone, index = Infinity) {
  if (!ZONES.includes(zone) || !CARD_IDS.includes(id)) return preset;
  const next = { ...preset, widths: { ...preset.widths } };
  for (const z of ZONES) next[z] = preset[z].filter((x) => x !== id);
  const list = next[zone];
  const at = Math.max(0, Math.min(list.length, Number.isFinite(index) ? Math.round(index) : list.length));
  next[zone] = [...list.slice(0, at), id, ...list.slice(at)];
  return next;
}

/** One step up (-1) or down (+1) in its zone; past the end it stays. */
export function nudgeCard(preset, id, dir) {
  const at = cardAt(preset, id);
  if (!at) return preset;
  return moveCard(preset, id, at.zone, at.index + (dir < 0 ? -1 : 1));
}

/** Hidden or shown. */
export function setHidden(preset, id, hide) {
  const hidden = preset.hidden.filter((x) => x !== id);
  if (hide && CARD_IDS.includes(id)) hidden.push(id);
  return { ...preset, hidden };
}

/** A side column's width (clamped). */
export function setWidth(preset, side, w) {
  if (side !== 'left' && side !== 'right') return preset;
  return { ...preset, widths: { ...preset.widths, [side]: clampWidth(w, preset.widths[side]) } };
}

// ---- areas in windows of their own (electron/main.mjs openUndock, web/lib/overview.mjs) -------------------------------

/** The area windows' list from the main process, cleaned: [{ group, display, displays }]. */
export function cleanUndockList(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) {
    if (!x || typeof x !== 'object' || !UNDOCK_GROUPS.includes(x.group) || out.some((o) => o.group === x.group)) continue;
    const n = (k) => (Number.isInteger(x[k]) && x[k] >= 0 && x[k] < 64 ? x[k] : 0);
    out.push({ group: x.group, display: n('display'), displays: n('displays') });
  }
  return out;
}

/**
 * Where a card is while some areas are in windows of their own: 'all' (the companion has everything), the group
 * whose window has it, or null (here, in the main window).
 */
export function awayOf(list, cardId) {
  if (list.some((x) => x.group === 'all')) return 'all';
  const g = groupOfCard(cardId);
  return g && list.some((x) => x.group === g) ? g : null;
}

/** An action a window asked for, or null: { action: 'redock', group } – "back to the main window" / "back to the panel". */
export function cleanAction(m) {
  if (!m || typeof m !== 'object' || m.type !== 'action') return null;
  if (m.action === 'redock' && UNDOCK_GROUPS.includes(m.group)) return { action: 'redock', group: m.group };
  return null;
}

