// The big play view's sizes (views/play.mjs, views/playzones.mjs): the game exactly in the middle with a column of
// cards left and right of it, or – for a wide picture – on top with a band of cards under it; narrow windows, the folded
// strip, the partners' tiles and the companion window's layout. The older one-dock rules (dockSide, pictureFor …) stay
// for what still uses them. Pure, so the rules are tested without a page (test/playlayout.test.mjs,
// test/playlayouts.test.mjs).
import { ZONES, COL_MIN } from '../../shared/playlayouts.mjs';

/** The right dock's width (the column the session always had). */
export const DOCK_W = 300;
/** Between the game and the dock. */
export const DOCK_GAP = 14;
/** The game bar under the picture (36) and the gap above it (8). */
export const BAR_H = 44;
/** A folded dock: the strip's width on the right, its height at the bottom. */
export const FOLDED = 48;

/**
 * The bottom dock's height: enough for a linked group of every player to stay readable (one row per player in a
 * group's card), never less than the title card with the place and the level cap needs.
 */
export function dockHeight(players = 1) {
  const n = Math.max(1, Math.min(4, Number(players) || 1));
  return [196, 196, 196, 234, 266][n];
}

/** The biggest w×h of aspect `ar` inside w×h (whole pixels). */
export function fit(w, h, ar) {
  if (!(w > 0 && h > 0 && ar > 0)) return { w: 0, h: 0 };
  const pw = Math.min(w, h * ar);
  return { w: Math.floor(pw), h: Math.floor(pw / ar) };
}

/**
 * The picture's size in the play area `area` ({ w, h }) with the dock on `side` – the dock's own room, the gap and the
 * game bar under the picture taken off. `folded`: the dock is only its strip.
 */
export function pictureFor(area, ar, side, { dockW = DOCK_W, dockH = dockHeight(1), gap = DOCK_GAP, bar = BAR_H, folded = false } = {}) {
  if (!area?.w || !area?.h) return { w: 0, h: 0 };
  const room = folded ? FOLDED : side === 'bottom' ? dockH : dockW;
  return side === 'bottom' ? fit(area.w, area.h - room - gap - bar, ar) : fit(area.w - room - gap, area.h - bar, ar);
}

/**
 * Where the dock goes for a picture of aspect `ar` in `area`: the side that leaves the bigger picture. Deterministic –
 * the same area and aspect always give the same side (no memory of the last one), and it is decided with the dock
 * open, so folding or unfolding it never moves it to the other side. Near a tie (within 2 %) the right side wins: a
 * column reads better than a strip.
 */
export function dockSide(area, ar, opts = {}) {
  if (!area?.w || !area?.h || !(ar > 0)) return 'right';
  const size = (side) => {
    const p = pictureFor(area, ar, side, { ...opts, folded: false });
    return p.w * p.h;
  };
  return size('bottom') > size('right') * 1.02 ? 'bottom' : 'right';
}

/** A partner tile's height for a width: header (28), borders and margins around the picture. */
export const tileHeight = (w, ar) => Math.round(36 + Math.max(0, w - 14) / ar);

/**
 * How many partner tiles side by side in a box of `box` ({ w, h }; h may be Infinity): the most width per tile with
 * every row still fitting the height, at most `n` – one column when nothing fits better.
 */
export function tileColumns(n, ar, box, gap = 8) {
  if (!(n > 0) || !(box?.w > 0) || !(ar > 0)) return 1;
  let best = null;
  for (let c = 1; c <= n; c++) {
    const w = (box.w - (c - 1) * gap) / c;
    const rows = Math.ceil(n / c);
    const h = rows * tileHeight(w, ar) + (rows - 1) * gap;
    const fits = !(box.h > 0) || h <= box.h;
    // the widest tiles that fit; while none fits, the arrangement that comes closest
    if (fits ? !best?.fits || w > best.w : !best || (!best.fits && h < best.h)) best = { c, w, h, fits };
  }
  return best.c;
}

/**
 * A partner tile's width in `cols` columns inside `box` ({ w, h }) for `n` tiles of aspect `ar`: as wide as the column
 * allows and no taller than its row's share of the height allows – whole pixels, never under 96.
 */
export function tileWidth(n, cols, ar, box, gap = 8) {
  const c = Math.max(1, Math.min(n, cols));
  const rows = Math.ceil(n / c);
  const byW = (box.w - (c - 1) * gap) / c;
  const hPer = (box.h - (rows - 1) * gap) / rows;
  const byH = 14 + Math.max(0, hPer - 36) * ar;
  return Math.max(96, Math.floor(Math.min(byW, byH)));
}

/** The right dock's width: the spare room next to the picture (the game bar's width counts), DOCK_W … max. */
export function rightDockWidth(area, stageW, max = 660) {
  if (!area?.w) return DOCK_W;
  return Math.max(DOCK_W, Math.min(max, Math.floor(area.w - stageW - DOCK_GAP)));
}

/**
 * The partners' marks on the folded strip: the first letter of each name – two letters for names that share their first
 * one ("Mi", "Ma"), the colour tells them apart as well.
 */
export function initials(names) {
  const first = names.map((n) => String(n || '').trim().slice(0, 1).toUpperCase());
  return names.map((n, i) => {
    const s = String(n || '').trim();
    if (first.filter((f) => f === first[i]).length < 2 || s.length < 2) return first[i];
    return first[i] + s.slice(1, 2).toLowerCase();
  });
}

// ---- 3.3: the game in the middle, cards left and right of it (or in a band under a wide picture) -----------------------
// views/playzones.mjs draws the zones of a layout (shared/playlayouts.mjs); this decides their sizes. The game stays one
// element – only the room around it changes, so no layout change ever reloads it.

/** Between the game and a zone, and between zones. */
export const GAP = 14;
/** Under this width a three-column layout gives way to the band when the band leaves the bigger picture. */
export const COLS_MIN_AREA = 1280;
/** A side column never grows past this – what is left goes to equal margins, so the game stays in the middle. */
export const COL_CAP = 560;
/** The band under a wide picture: its share of the height and its limits; the strip under the game in three columns. */
export const BAND_SHARE = 0.36;
export const BAND_MIN = 230;
export const BAND_MAX = 400;
export const STRIP_H = 210;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * The sizes of one kind of layout in the play area `area` ({ w, h }) for a picture of aspect `ar`.
 *   kind  – 'cols' (left | game | right, an optional strip under the game) or 'band' (the game on top, the zones in a
 *           band under it: left half, middle, right half)
 *   zones – { left, right, bottom }: whether each zone has something to show
 *   widths – { left, right }: the side columns' widths (shared/playlayouts.mjs COL_MIN…COL_MAX)
 * → { kind, pic: { w, h }, left, right, bottom, pad } – the side columns' widths (0: not shown), the strip's or the
 *   band's height, and the margin on each side that keeps the game in the middle once the columns are as wide as allowed.
 */
export function zonePlan(area, ar, kind, zones, widths, { bar = BAR_H, gap = GAP, strip: stripH = STRIP_H, stageMin = 0 } = {}) {
  if (!area?.w || !area?.h || !(ar > 0)) return { kind, pic: { w: 0, h: 0 }, left: 0, right: 0, bottom: 0, pad: 0 };
  if (kind === 'band') {
    const band0 = clamp(Math.round(area.h * BAND_SHARE), BAND_MIN, BAND_MAX);
    const pic = fit(area.w, area.h - bar - band0 - gap, ar);
    // a picture limited by the width leaves its height to the band
    const bottom = Math.max(0, area.h - bar - gap - pic.h);
    const half = Math.max(0, Math.floor((area.w - gap) / 2));
    return { kind, pic, left: zones.left ? half : 0, right: zones.right ? half : 0, bottom, pad: 0 };
  }
  let L = zones.left ? widths.left : 0;
  let R = zones.right ? widths.right : 0;
  const gaps = (L ? gap : 0) + (R ? gap : 0);
  const strip = zones.bottom ? stripH : 0;
  // the game bar doesn't fit between the columns: they give up to their narrowest first (shared/playlayouts.mjs COL_MIN)
  const short = stageMin - (area.w - L - R - gaps);
  if (short > 0) {
    const n = (L ? 1 : 0) + (R ? 1 : 0);
    const each = n ? Math.ceil(short / n) : 0;
    if (L) L = Math.max(Math.min(L, COL_MIN), L - each);
    if (R) R = Math.max(Math.min(R, COL_MIN), R - each);
  }
  const fits = area.w - L - R - gaps >= stageMin;
  const pic = fit(area.w - L - R - gaps, area.h - bar - (strip ? strip + gap : 0), ar);
  const spare = Math.max(0, area.w - L - R - gaps - pic.w);
  let left = L;
  let right = R;
  let pad = 0;
  // (the stage is at least as wide as the game bar under the picture: the columns leave it that room)
  const room = Math.max(0, spare - Math.max(0, stageMin - pic.w));
  if (L && R) {
    // both grow by the same amount: equal columns keep the game exactly in the middle
    const g = Math.max(0, Math.min(Math.floor(room / 2), COL_CAP - Math.max(L, R)));
    left += g;
    right += g;
    pad = Math.floor((room - 2 * g) / 2);
  } else if (L || R) {
    const g = Math.max(0, Math.min(room, COL_CAP - (L || R)));
    if (L) left += g;
    else right += g;
    pad = Math.floor((room - g) / 2);
  } else pad = Math.floor(room / 2);
  return { kind, pic, left, right, bottom: strip, pad, fits };
}

/**
 * The layout the play view uses now. `preset`: the arrangement's layout (its kind); `zones`: what each zone has to show.
 *   folded – the cards are folded to their strip (⌘I / Ctrl+I): the game alone, the strip on the right of three
 *            columns, under a band
 *   strip  – the height of the row under the game in three columns; stageMin – the game bar's width
 * Nothing to show anywhere (all hidden, all in windows of their own) is the game alone too ('solo'). A three-column
 * layout in a narrow window (under COLS_MIN_AREA) becomes the band when that leaves the bigger picture – and whenever the
 * columns leave no picture at all, or no room for the game bar even at their narrowest.
 */
export function playPlan(area, ar, preset, zones, { folded = false, bar = BAR_H, gap = GAP, strip = STRIP_H, stageMin = 0 } = {}) {
  const any = !!(zones.left || zones.right || zones.bottom);
  const cols = zonePlan(area, ar, 'cols', zones, preset.widths, { bar, gap, strip, stageMin });
  const band = zonePlan(area, ar, 'band', zones, preset.widths, { bar, gap });
  const size = (p) => p.pic.w * p.pic.h;
  let kind = preset.kind === 'band' ? 'band' : 'cols';
  if (kind === 'cols' && area?.w && (cols.pic.w <= 0 || !cols.fits || (area.w < COLS_MIN_AREA && size(band) > size(cols)))) kind = 'band';
  if (folded || !any) {
    const strip = folded && any ? FOLDED + gap : 0;
    const pic = !area?.w || !area?.h ? { w: 0, h: 0 }
      : kind === 'band' ? fit(area.w, area.h - bar - strip, ar) : fit(area.w - strip, area.h - bar, ar);
    return { kind: 'solo', strip: folded && any ? (kind === 'band' ? 'bottom' : 'right') : null, pic, left: 0, right: 0, bottom: 0, pad: 0 };
  }
  return { ...(kind === 'band' ? band : cols), strip: null };
}

/**
 * How the companion window (web/overview.mjs) lays itself out for its size: 'wide' – a landscape screen (C2: the cards
 * to read on the left, the partners big on the right, the groups under them), 'tall' – portrait (C3: in rows), 'two' –
 * two columns, 'one' – one column.
 */
export function companionShape(w, h) {
  if (!(w > 0 && h > 0)) return 'one';
  if (w >= 1100 && w / h >= 1.15) return 'wide';
  if (h > w * 1.1 && w >= 700) return 'tall';
  return w >= 760 ? 'two' : 'one';
}

/**
 * What each zone shows. cards: { [id]: { node, render } | null } (null: this game has no such card; a card without
 * node or render is one that isn't there right now – the battle helper outside a battle); away(id): the window a card
 * is in (or null). Editing: every placed card of the game counts (empty zones are drop targets anyway).
 * → { left, right, bottom } – each the list of { id } / { away: group } items in order – and `has` (booleans).
 */
export function zoneItems(preset, cards, away = () => null, { editing = false } = {}) {
  const out = {};
  for (const z of ZONES) {
    const items = [];
    const seen = new Set();
    for (const id of preset[z]) {
      const c = cards[id];
      if (!c) continue; // not a card of this game
      if (editing) {
        if (!preset.hidden.includes(id)) items.push({ id });
        continue;
      }
      if (preset.hidden.includes(id)) continue;
      const a = away(id);
      if (a === 'all') continue;
      if (a) {
        if (!seen.has(a)) items.push({ away: a, id });
        seen.add(a);
        continue;
      }
      if (c.node || c.render) items.push({ id });
    }
    out[z] = items;
  }
  out.has = { left: out.left.length > 0, right: out.right.length > 0, bottom: out.bottom.length > 0 };
  return out;
}

/**
 * The grid of the play area for a plan (lib/playlayout.mjs playPlan) – as CSS for .session-body: where the stage, the
 * three zones and the folded strip go. The stage keeps its place in the page; only these lines change.
 */
export function gridStyle(plan, gap = 14) {
  const px = (n) => `${Math.max(0, Math.floor(n))}px`;
  const stageRow = `${px(plan.pic.h)} + var(--bar-h)`;
  if (plan.kind === 'band') {
    const cols = `minmax(0, 1fr) ${plan.mid ? 'auto' : '0px'} minmax(0, 1fr)`;
    return `grid-template-columns:${cols};column-gap:${plan.mid ? gap : gap / 2}px;grid-template-rows:calc(${stageRow}) ${px(plan.bottom)};row-gap:${gap}px;align-content:center;`
      + `grid-template-areas:"stage stage stage" "left bottom right";`;
  }
  if (plan.kind === 'solo') {
    if (plan.strip === 'right') return `grid-template-columns:minmax(0, 1fr) 48px;column-gap:${gap}px;grid-template-rows:minmax(0, 1fr);grid-template-areas:"stage strip";`;
    if (plan.strip === 'bottom') return `grid-template-columns:minmax(0, 1fr);grid-template-rows:calc(${stageRow}) 48px;row-gap:${gap}px;align-content:center;grid-template-areas:"stage" "strip";`;
    return 'grid-template-columns:minmax(0, 1fr);grid-template-rows:minmax(0, 1fr);grid-template-areas:"stage";';
  }
  const L = plan.left ? `${px(plan.left)} ${gap}px` : '0px 0px';
  const R = plan.right ? `${gap}px ${px(plan.right)}` : '0px 0px';
  const rows = plan.bottom ? `calc(${stageRow}) ${gap}px ${px(plan.bottom)}` : 'minmax(0, 1fr) 0px 0px';
  return `grid-template-columns:${px(plan.pad)} ${L} minmax(0, 1fr) ${R} ${px(plan.pad)};grid-template-rows:${rows};${plan.bottom ? 'align-content:center;' : ''}`
    + `grid-template-areas:". left . stage . right ." ". left . . . right ." ". left . bottom . right .";`;
}

