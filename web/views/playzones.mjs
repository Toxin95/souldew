// The big play view's cards around the game (3.3): the game exactly in the middle, cards in a column left of it and
// one right of it – or, for a wide picture (DS / 3DS side by side, 3DS large), the game on top over the whole width and
// the cards in a band under it, the left ones still on the left and the right ones on the right. Which card sits where
// is the arrangement's layout (shared/playlayouts.mjs) – one per screen arrangement, switching by itself; the sizes come
// from lib/playlayout.mjs playPlan. The game itself is never part of this: the zones are siblings of the stage, so
// moving, hiding, arranging or sending cards to another window never touches (or reloads) the game's frame.
//
// "Arrange" (EditBar + the zones' edit mode): cards are dragged by their grip between Left, Right and Bottom (pointer
// events), moved with the keyboard (arrows on the grip, or the card's menu), hidden, sent to a window of their own; the
// side columns get wider or narrower by their edge. Esc cancels, Done keeps it. Layouts of the player's own can be
// kept under a name and put on any arrangement.
//
// Also here: the menu that sends areas to another screen (UndockMenu), the pill in the main window while everything is
// over there (AwayPill), the placeholder where one area was (AwayChip), and the folded strip (FoldedStrip, ⌘I / Ctrl+I).
import { html, useState, useEffect, useRef, useLayoutEffect } from '/vendor/htm-preact.mjs';
import { Icon } from '../lib/icons.mjs';
import { t } from '../lib/i18n.mjs';
import { shortcut } from '../lib/platform.mjs';
import { initials } from '../lib/playlayout.mjs';
export { zoneItems, gridStyle } from '../lib/playlayout.mjs';
import {
  ZONES, ARRANGEMENTS, COL_MIN, COL_MAX, GROUP_CARDS, groupOfCard, cardAt, moveCard, nudgeCard, setHidden, setWidth,
  presetFor, defaultPreset, samePreset, isWide, withPreset as withLayout,
} from '/shared/playlayouts.mjs';

export const CARD_ICON = { place: 'map', cap: 'badge', battle: 'bolt', live: 'friends', team: 'link', partners: 'eye' };
// cards that share one screen when they are next to each other (who plays + the linked groups, as the dock had them)
const SCREEN = new Set(['live', 'team']);
// cards that share one cell of the band when they are next to each other (the place sign and the level cap)
const STACK = new Set(['place', 'cap']);

/** A card's name. ctx: { groups, players } – the linked groups or a solo team, two players or more. */
export function cardLabel(id, { groups = false, players = 2 } = {}) {
  if (id === 'place') return t('zone.place', 'Place');
  if (id === 'cap') return t('zone.cap', 'Level cap & rules');
  if (id === 'battle') return t('zone.battle', 'Battle helper');
  if (id === 'live') return t('zone.live', 'Who is playing');
  if (id === 'team') return groups ? (players > 2 ? t('pairs.titleGroup', 'Linked groups') : t('zone.pairs', 'Linked pairs')) : t('play.yourTeam', 'Your team');
  if (id === 'partners') return t('ps.screens', 'Partner screens');
  return id;
}

/** A zone's name. */
export function zoneLabel(z) {
  return { left: t('zone.left', 'Left'), right: t('zone.right', 'Right'), bottom: t('zone.bottom', 'Bottom') }[z] || z;
}

/** A screen arrangement's name (shared/playlayouts.mjs ARRANGEMENTS). */
export function arrLabel(arr) {
  return {
    'ds-tb': t('arr.dsTb', 'DS · screens on top of each other'),
    'ds-lr': t('arr.dsLr', 'DS · screens side by side'),
    gba: t('arr.gba', 'Game Boy Advance'),
    gb: t('arr.gb', 'Game Boy'),
    '3ds-tb': t('arr.ctrTb', '3DS · screens on top of each other'),
    '3ds-lr': t('arr.ctrLr', '3DS · screens side by side'),
    '3ds-large': t('arr.ctrLarge', '3DS · large top screen'),
    '3ds-bt': t('arr.ctrBt', '3DS · bottom screen on top'),
    '3ds-top': t('arr.ctrTop', '3DS · top screen only'),
  }[arr] || arr;
}

/** A window's name (UndockMenu, the placeholder, the window's own title). */
export function groupLabel(g, ctx = {}) {
  if (g === 'all') return t('undock.all', 'Everything but the game');
  if (g === 'place') return t('undock.place', 'Place, level cap & rules');
  if (g === 'battle') return cardLabel('battle');
  if (g === 'team') return cardLabel('team', ctx);
  if (g === 'partners') return cardLabel('partners');
  return g;
}

/** The little picture of a layout's kind: three columns, or the game on top and a band. */
export const KindThumb = ({ kind }) => html`<span class=${`zthumb ${kind === 'band' ? 'band' : 'cols'}`} aria-hidden="true"><i></i><i class="g"></i><i></i></span>`;

// ---- the zones --------------------------------------------------------------------------------------------------

/** Measures its own box and draws render({ w, h }) in it (the partners' tiles fill what their card has). */
function Fill({ render, cls = '' }) {
  const ref = useRef(null);
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const m = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      setBox((b) => (b && b.w === w && b.h === h ? b : { w, h }));
    };
    m();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(m) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  return html`<div class=${`zfill ${cls}`} ref=${ref}>${box && box.w > 0 && render(box)}</div>`;
}

/** The placeholder where an area was before it went to a window of its own (C6). */
export function AwayChip({ group, label, onBack }) {
  return html`<div class="away-chip" data-away=${group} role="status">
    <span class="away-ico" aria-hidden="true"><${Icon} name="monitor" size=${16} /></span>
    <span class="grow">${t('undock.chip', '{name} – in a window of its own', { name: label })}</span>
    <button class="btn small ghost" onClick=${onBack}><${Icon} name="panelLeft" size=${14} />${t('undock.back', 'Bring back')}</button>
  </div>`;
}

/** One card in view mode (a section the attention card and the folded strip can find: data-dock). */
function Card({ id, c }) {
  return html`<section class=${`zcard zc-${id} ${c.render ? 'fills' : ''}`} key=${id} data-dock=${id} aria-label=${c.label}>
    ${c.render ? html`<${Fill} render=${c.render} />` : c.node}
  </section>`;
}

/**
 * The zones (left, right, bottom) as the play area's grid items – in view mode and in "Arrange".
 *   kind     – the plan's kind ('cols' | 'band' | 'solo')
 *   preset   – the layout shown (the draft while arranging)
 *   items    – zoneItems(…)
 *   cards    – { [id]: { label, icon, node, render, dot } }
 *   head     – the title row; goes first in the first zone that shows something
 *   extras   – [{ id, node }] the link session's bar and a raid: first where "Who is playing" is
 *   onBack(group) – brings an area back from its window
 *   edit     – null, or the arranging controller (useArrange)
 *   plan     – for the edit mode's column widths
 */
export function Zones({ kind, preset, items, cards, head, extras = [], onBack, edit = null, plan = null, groupCtx = {} }) {
  if (kind === 'solo' && !edit) return null;
  const firstZone = ZONES.find((z) => items[z].length > 0) || null;
  const liveZone = ZONES.find((z) => items[z].some((x) => x.id === 'live' && !x.away)) || firstZone;
  return html`${ZONES.map((z) => html`<${OneZone} key=${z} zone=${z} kind=${kind} preset=${preset} list=${items[z]} cards=${cards}
    head=${!edit && z === firstZone ? head : null} extras=${!edit && z === liveZone ? extras.filter((x) => x?.node) : []}
    onBack=${onBack} edit=${edit} plan=${plan} groupCtx=${groupCtx} />`)}
    ${edit && html`<${DragGhost} edit=${edit} cards=${cards} />`}`;
}

function OneZone({ zone, kind, preset, list, cards, head, extras, onBack, edit, plan, groupCtx }) {
  const band = kind === 'band';
  const label = `${zoneLabel(zone)}`;
  if (edit) return html`<${EditZone} zone=${zone} band=${band} list=${list} cards=${cards} edit=${edit} plan=${plan} preset=${preset} />`;
  if (!list.length && !head && !extras.length) return html`<div class=${`zone ${zone} empty`} data-zone=${zone} hidden></div>`;
  // the items in blocks: cards next to each other that share a screen (who plays + the groups), in the band also a cell
  // (the place sign and the level cap)
  const blocks = [];
  for (const it of list) {
    const prev = blocks[blocks.length - 1];
    if (!it.away && SCREEN.has(it.id) && prev?.type === 'screen') prev.ids.push(it.id);
    else if (!it.away && band && STACK.has(it.id) && prev?.type === 'stack') prev.ids.push(it.id);
    else if (it.away) blocks.push({ type: 'away', group: it.away });
    else if (SCREEN.has(it.id)) blocks.push({ type: 'screen', ids: [it.id] });
    else if (band && STACK.has(it.id)) blocks.push({ type: 'stack', ids: [it.id] });
    else blocks.push({ type: 'card', ids: [it.id] });
  }
  const drawBlock = (b, i) => {
    if (b.type === 'away') return html`<${AwayChip} key=${`away-${b.group}`} group=${b.group} label=${groupLabel(b.group, groupCtx)} onBack=${() => onBack(b.group)} />`;
    if (b.type === 'screen') {
      return html`<div class=${`zcard zscreen screen dock-screen ${b.ids.map((x) => `zc-${x}`).join(' ')}`} key=${`s-${b.ids.join('-')}`}>
        ${b.ids.map((id) => html`<div class=${`zpart zc-${id}`} key=${id} data-dock=${id}>${cards[id].node}</div>`)}</div>`;
    }
    if (b.type === 'stack') return html`<div class="zstack" key=${`st-${b.ids.join('-')}`}>${b.ids.map((id) => html`<${Card} key=${id} id=${id} c=${cards[id]} />`)}</div>`;
    return html`<${Card} key=${b.ids[0]} id=${b.ids[0]} c=${cards[b.ids[0]]} />`;
  };
  if (band) {
    // the band: cells side by side, each scrolls on its own; the title row and the bars go in the first cell
    const cells = blocks.map((b, i) => ({ b, key: b.type === 'away' ? `a-${b.group}` : b.ids.join('-'), cls: b.type === 'away' ? 'zc-away' : `zc-${b.ids[0]}`, i }));
    if (!cells.length) cells.push({ b: null, key: 'lead', cls: 'zc-lead', i: 0 });
    return html`<div class=${`zone ${zone} band`} data-zone=${zone} role="region" aria-label=${label}>
      ${cells.map((c, i) => html`<div class=${`zcell ${c.cls}`} key=${c.key}>
        ${i === 0 && head && html`<div class="dock-head">${head}</div>`}
        ${i === 0 && extras.map((x) => html`<section class=${`zcard zc-${x.id}`} key=${x.id} data-dock=${x.id}>${x.node}</section>`)}
        ${c.b && drawBlock(c.b, i)}
      </div>`)}
    </div>`;
  }
  return html`<aside class=${`zone ${zone} cols`} data-zone=${zone} aria-label=${label}>
    ${head && html`<div class="dock-head">${head}</div>`}
    ${extras.map((x) => html`<section class=${`zcard zc-${x.id}`} key=${x.id} data-dock=${x.id}>${x.node}</section>`)}
    ${blocks.map(drawBlock)}
  </aside>`;
}

// ---- arranging ----------------------------------------------------------------------------------------------------

const ZONE_ORDER = ['left', 'bottom', 'right']; // ← / → on a card's grip walk this way

/**
 * The arranging controller for the play view: the draft layout while "Arrange" is open, and what the zones and the bar
 * do with it. layouts / save: the setting (lib/playlayouts.mjs); arr: the arrangement now; ctx: { groups, players }.
 */
export function useArrange({ arr, layouts, save, onUndockCard = null }) {
  const [draft, setDraftRaw] = useState(null); // the layout being arranged, or null
  const [drag, setDrag] = useState(null); // { id, x, y, w, h, dx, dy } while a card is dragged
  const [target, setTarget] = useState(null); // { zone, index } where it would land
  const [menu, setMenu] = useState(null); // the card whose menu is open
  const [say, setSay] = useState(''); // what a screen reader hears after a move
  const arrRef = useRef(arr);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const editing = !!draft;
  const setDraft = (fn) => setDraftRaw((d) => (d ? (typeof fn === 'function' ? fn(d) : fn) : d));
  // the screens switched while arranging: what was arranged is kept for the old arrangement, the new one's comes up
  useEffect(() => {
    const was = arrRef.current;
    arrRef.current = arr;
    if (was === arr || !draftRef.current) return;
    const kept = save(withLayout(layouts, was, draftRef.current));
    setDraftRaw(presetFor(kept || layouts, arr));
  }, [arr]);
  // a card's menu closes on a click elsewhere and on Esc (Esc then doesn't cancel "Arrange" too)
  useEffect(() => {
    if (!menu) return undefined;
    const away = (e) => !e.target.closest?.('.ec-more') && setMenu(null);
    const esc = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      setMenu(null);
    };
    addEventListener('pointerdown', away);
    addEventListener('keydown', esc, true);
    return () => {
      removeEventListener('pointerdown', away);
      removeEventListener('keydown', esc, true);
    };
  }, [menu]);
  const start = () => setDraftRaw(presetFor(layouts, arr));
  const cancel = () => {
    setDraftRaw(null);
    setDrag(null);
    setTarget(null);
    setMenu(null);
  };
  const done = () => {
    if (draft) save(withLayout(layouts, arr, draft));
    cancel();
  };
  const announce = (id, p) => {
    const at = cardAt(p, id);
    if (at) setSay(t('arrange.movedTo', '{name}: {zone}, place {n}', { name: cardLabel(id), zone: zoneLabel(at.zone), n: at.index + 1 }));
  };
  const move = (id, zone, index) => setDraft((d) => {
    const n = moveCard(d, id, zone, index);
    announce(id, n);
    return n;
  });
  const nudge = (id, dir) => setDraft((d) => {
    const n = nudgeCard(d, id, dir);
    announce(id, n);
    return n;
  });
  const toZone = (id, dir) => setDraft((d) => {
    const at = cardAt(d, id);
    if (!at) return d;
    const i = ZONE_ORDER.indexOf(at.zone) + (dir < 0 ? -1 : 1);
    if (i < 0 || i >= ZONE_ORDER.length) return d;
    const n = moveCard(d, id, ZONE_ORDER[i], Infinity);
    announce(id, n);
    return n;
  });
  const hide = (id, on = true) => setDraft((d) => setHidden(d, id, on));
  const width = (side, w) => setDraft((d) => setWidth(d, side, w));
  const reset = () => setDraft(() => defaultPreset(arr));
  return {
    editing, draft, arr, start, cancel, done, setDraft, move, nudge, toZone, hide, width, reset, say,
    drag, setDrag, target, setTarget, menu, setMenu, onUndockCard,
  };
}

/** Starts dragging card `id` from its grip (pointer events: mouse, pen, touch). */
function startDrag(e, id, edit) {
  if (e.button !== 0) return;
  const grip = e.currentTarget;
  const card = grip.closest('[data-card]');
  if (!card) return;
  e.preventDefault();
  const r = card.getBoundingClientRect();
  const x0 = e.clientX;
  const y0 = e.clientY;
  let moving = false;
  let tgt = null;
  try {
    grip.setPointerCapture(e.pointerId);
  } catch {
    // the pointer is gone already
  }
  const where = (x, y) => {
    const zones = [...document.querySelectorAll('.session [data-zone][data-edit]')];
    let best = null;
    for (const z of zones) {
      const zr = z.getBoundingClientRect();
      const dx = x < zr.left ? zr.left - x : x > zr.right ? x - zr.right : 0;
      const dy = y < zr.top ? zr.top - y : y > zr.bottom ? y - zr.bottom : 0;
      const d = Math.hypot(dx, dy);
      if (!best || d < best.d) best = { z, d };
    }
    if (!best || best.d > 120) return null;
    const z = best.z;
    const horiz = z.dataset.dir === 'row';
    const others = [...z.querySelectorAll(':scope [data-card]')].filter((el) => el.dataset.card !== id);
    let index = 0;
    for (const el of others) {
      const cr = el.getBoundingClientRect();
      if (horiz ? x > cr.left + cr.width / 2 : y > cr.top + cr.height / 2) index++;
    }
    return { zone: z.dataset.zone, index, ids: others.map((el) => el.dataset.card) };
  };
  const onMove = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    if (!moving && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
    moving = true;
    edit.setMenu(null);
    edit.setDrag({ id, x: ev.clientX, y: ev.clientY, w: r.width, h: Math.min(r.height, 180), dx: x0 - r.left, dy: y0 - r.top });
    tgt = where(ev.clientX, ev.clientY);
    edit.setTarget(tgt ? { zone: tgt.zone, index: tgt.index } : null);
  };
  let over = false;
  const end = (ev, drop) => {
    if (over || (ev && ev.pointerId !== e.pointerId)) return;
    over = true;
    grip.removeEventListener('pointermove', onMove);
    grip.removeEventListener('pointerup', up);
    grip.removeEventListener('pointercancel', cancel);
    grip.removeEventListener('lostpointercapture', up);
    removeEventListener('keydown', esc, true);
    if (moving && drop && tgt) {
      // the index among the shown cards → the place in the zone's list (hidden cards keep theirs)
      const list = edit.draft[tgt.zone].filter((x) => x !== id);
      const before = tgt.ids[tgt.index];
      edit.move(id, tgt.zone, before ? list.indexOf(before) : list.length);
    }
    edit.setDrag(null);
    edit.setTarget(null);
  };
  const up = (ev) => end(ev, true);
  const cancel = (ev) => end(ev, false);
  const esc = (ev) => {
    if (ev.key !== 'Escape') return;
    ev.stopPropagation();
    ev.preventDefault();
    end(null, false);
  };
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', up);
  grip.addEventListener('pointercancel', cancel);
  grip.addEventListener('lostpointercapture', up);
  addEventListener('keydown', esc, true);
}

/** The card that follows the pointer while it is dragged. */
function DragGhost({ edit, cards }) {
  const d = edit.drag;
  if (!d || !cards[d.id]) return null;
  const c = cards[d.id];
  return html`<div class="ecard lifted" aria-hidden="true" style=${`left:${d.x - d.dx}px;top:${d.y - d.dy}px;width:${d.w}px`}>
    <div class="ecard-head"><span class="grip"><${Icon} name="grip" size=${16} /></span><span class="ec-ico"><${Icon} name=${c.icon} size=${14} /></span><b class="grow ellipsis">${c.label}</b></div>
  </div>`;
}

/** A side column's edge: drag it (or arrow keys) for a wider or narrower column. */
function Resizer({ side, edit, now }) {
  const [tip, setTip] = useState(false);
  const w = edit.draft.widths[side];
  const down = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    const x0 = e.clientX;
    const start = Math.max(COL_MIN, Math.min(COL_MAX, Math.round(now || w)));
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // gone
    }
    setTip(true);
    const mv = (ev) => edit.width(side, start + (side === 'left' ? ev.clientX - x0 : x0 - ev.clientX));
    const up = () => {
      setTip(false);
      el.removeEventListener('pointermove', mv);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  const key = (e) => {
    const step = e.shiftKey ? 40 : 10;
    const grow = side === 'left' ? 'ArrowRight' : 'ArrowLeft';
    const shrink = side === 'left' ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === grow) edit.width(side, Math.max(w, Math.round(now || w)) + step);
    else if (e.key === shrink) edit.width(side, Math.min(w, Math.round(now || w)) - step);
    else return;
    e.preventDefault();
  };
  const label = side === 'left' ? t('arrange.widthLeft', 'Left column width') : t('arrange.widthRight', 'Right column width');
  const shown = Math.round(now || w);
  return html`<span class=${`zresize ${side} ${tip ? 'on' : ''}`} role="separator" tabindex="0" aria-orientation="vertical" aria-label=${label}
    aria-valuemin=${COL_MIN} aria-valuemax=${COL_MAX} aria-valuenow=${shown} title=${label}
    onPointerDown=${down} onKeyDown=${key} onFocus=${() => setTip(true)} onBlur=${() => setTip(false)}>
    <${Icon} name="grip" size=${12} />
    ${tip && html`<span class="zresize-tip mono">${zoneLabel(side)} ${shown} px</span>`}
  </span>`;
}

/** A card while arranging: its grip, name, hide / window / menu buttons – and what it shows, dimmed. */
function EditCard({ id, c, zone, edit, band }) {
  const open = edit.menu === id;
  const dragging = edit.drag?.id === id;
  const grip = (e) => {
    const k = e.key;
    if (k === 'ArrowUp' || (band && k === 'ArrowLeft' && e.altKey)) edit.nudge(id, -1);
    else if (k === 'ArrowDown' || (band && k === 'ArrowRight' && e.altKey)) edit.nudge(id, 1);
    else if (k === 'ArrowLeft') edit.toZone(id, -1);
    else if (k === 'ArrowRight') edit.toZone(id, 1);
    else return;
    e.preventDefault();
    // the card is somewhere else now: its grip keeps the focus
    requestAnimationFrame(() => document.querySelector(`.session [data-card="${id}"] .grip`)?.focus());
  };
  const moveTo = (z) => {
    edit.move(id, z, Infinity);
    edit.setMenu(null);
  };
  const hideLabel = t('arrange.hide', 'Hide');
  const winLabel = t('arrange.undock', 'Open in a window of its own');
  return html`<div class=${`ecard zc-${id} ${c.node || c.render ? '' : 'ghosted'} ${dragging ? 'dragging' : ''}`} data-card=${id}>
    <div class="ecard-head">
      <button class="grip" title=${t('arrange.gripHint', 'Drag to move – or use the arrow keys')} aria-label=${t('arrange.grip', 'Move {name}', { name: c.label })}
        aria-describedby="zarr-help" onPointerDown=${(e) => startDrag(e, id, edit)} onKeyDown=${grip}><${Icon} name="grip" size=${16} /></button>
      <span class="ec-ico" aria-hidden="true"><${Icon} name=${c.icon} size=${14} /></span>
      <b class="grow ellipsis">${c.label}</b>
      <button class="ps-btn" title=${hideLabel} aria-label=${`${hideLabel}: ${c.label}`} onClick=${() => edit.hide(id, true)}><${Icon} name="eyeOff" size=${14} /></button>
      ${edit.onUndockCard && groupOfCard(id) && html`<button class="ps-btn" title=${winLabel} aria-label=${`${winLabel}: ${c.label}`} onClick=${() => edit.onUndockCard(id)}><${Icon} name="popout" size=${14} /></button>`}
      <span class="ec-more">
        <button class="ps-btn" aria-haspopup="menu" aria-expanded=${open} title=${t('arrange.more', 'More')} aria-label=${t('arrange.moreFor', 'More for {name}', { name: c.label })}
          onClick=${() => edit.setMenu(open ? null : id)}>⋯</button>
        ${open && html`<div class="zmenu card-menu" role="menu" aria-label=${c.label} style=${popStyle(document.querySelector(`.session [data-card="${id}"] .ec-more > button`), 270, 'end')}>
          ${ZONE_ORDER.filter((z) => z !== zone).map((z) => html`<button role="menuitem" class="zmenu-item" key=${z} onClick=${() => moveTo(z)}>
            <${Icon} name=${z === 'left' ? 'panelLeft' : z === 'right' ? 'panelRight' : 'chevDown'} size=${14} />${t('arrange.moveTo', 'Move to: {zone}', { zone: zoneLabel(z) })}</button>`)}
          <button role="menuitem" class="zmenu-item" onClick=${() => edit.nudge(id, -1)}><${Icon} name="chevUp" size=${14} />${band ? t('arrange.earlier', 'Move earlier') : t('arrange.up', 'Move up')}</button>
          <button role="menuitem" class="zmenu-item" onClick=${() => edit.nudge(id, 1)}><${Icon} name="chevDown" size=${14} />${band ? t('arrange.later', 'Move later') : t('arrange.down', 'Move down')}</button>
          <span class="zmenu-sep" aria-hidden="true"></span>
          <button role="menuitem" class="zmenu-item" onClick=${() => { edit.hide(id, true); edit.setMenu(null); }}><${Icon} name="eyeOff" size=${14} />${hideLabel}</button>
          ${edit.onUndockCard && groupOfCard(id) && html`<button role="menuitem" class="zmenu-item" onClick=${() => { edit.setMenu(null); edit.onUndockCard(id); }}><${Icon} name="popout" size=${14} />${winLabel}</button>`}
        </div>`}
      </span>
    </div>
    <div class="ecard-body" inert aria-hidden="true">${c.render ? html`<${Fill} render=${c.render} cls="peek" />` : c.node || html`<span class="tiny faint">${t('arrange.notNow', 'Shows up when it has something to show')}</span>`}</div>
  </div>`;
}

function EditZone({ zone, band, list, cards, edit, plan, preset }) {
  const tgt = edit.target?.zone === zone ? edit.target.index : -1;
  // (the card being dragged stays where it was, faded – its grip holds the pointer – and the slot shows where it goes:
  // `k` counts the other cards, the places the slot can take)
  const all = list.map((x) => x.id);
  const ids = all.filter((id) => id !== edit.drag?.id);
  const row = band;
  const slot = (i) => tgt === i && html`<div class="drop-slot" key="slot" aria-hidden="true"></div>`;
  let k = 0;
  const now = zone === 'left' ? plan?.left : zone === 'right' ? plan?.right : 0;
  return html`<div class=${`zone ${zone} ${band ? 'band' : 'cols'} editing ${ids.length ? '' : 'empty'} ${tgt >= 0 ? 'target' : ''}`} data-zone=${zone} data-edit="1"
    data-dir=${row ? 'row' : 'col'} role="group" aria-label=${zoneLabel(zone)}>
    <span class="zone-k"><${Icon} name=${zone === 'left' ? 'panelLeft' : zone === 'right' ? 'panelRight' : 'chevDown'} size=${12} />${zoneLabel(zone)}
      ${!band && zone !== 'bottom' && now > 0 && html`<span class="w mono">${Math.round(now)} px</span>`}</span>
    <div class="zone-cards">
      ${all.map((id) => {
        const before = id === edit.drag?.id ? null : slot(k++);
        return html`${before}<${EditCard} key=${id} id=${id} c=${cards[id]} zone=${zone} edit=${edit} band=${band} />`;
      })}
      ${slot(ids.length)}
      ${!ids.length && tgt < 0 && html`<span class="zone-empty">${zone === 'bottom' && !band ? t('arrange.bottomHint', 'Drag a card here for a row under the game') : t('arrange.empty', 'Empty – drag cards here')}</span>`}
    </div>
    ${!band && zone !== 'bottom' && html`<${Resizer} side=${zone} edit=${edit} now=${now} />`}
  </div>`;
}

/**
 * Where a menu opens: fixed under its button (a column that scrolls would cut it off), kept on the screen.
 * align: 'start' – its left edge under the button's; 'end' – its right edge under the button's.
 */
function popStyle(btn, width, align = 'start') {
  if (!btn) return '';
  const r = btn.getBoundingClientRect();
  const w = Math.min(width, innerWidth - 16);
  const left = Math.max(8, Math.min(innerWidth - w - 8, align === 'end' ? r.right - w : r.left));
  const top = Math.min(r.bottom + 8, Math.max(8, innerHeight - 160));
  return `position:fixed;top:${Math.round(top)}px;left:${Math.round(left)}px;right:auto;width:${Math.round(w)}px;max-height:${Math.round(innerHeight - top - 12)}px`;
}

function usePop() {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    const esc = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation(); // (Esc closes the menu, not "Arrange")
      setOpen(false);
    };
    addEventListener('pointerdown', away);
    addEventListener('keydown', esc, true);
    return () => {
      removeEventListener('pointerdown', away);
      removeEventListener('keydown', esc, true);
    };
  }, [open]);
  return [open, setOpen, wrap];
}

/**
 * The bar over the play area while arranging (B1/B2): which arrangement it is for (and the player's own layouts),
 * the hidden cards, Reset, Done. Esc cancels (the play view listens).
 */
export function EditBar({ edit, layouts, cards, onSaveCustom, onApplyCustom, onDeleteCustom }) {
  const [presetOpen, setPresetOpen, presetWrap] = usePop();
  const [hiddenOpen, setHiddenOpen, hiddenWrap] = usePop();
  const [naming, setNaming] = useState(null); // the name being typed for a new layout of the player's own
  const doneRef = useRef(null);
  useEffect(() => {
    doneRef.current?.focus(); // the keyboard leaves the game: Esc and Tab work here
  }, []);
  const d = edit.draft;
  const hidden = d.hidden.filter((id) => cards[id]);
  const changed = (arr) => !samePreset(arr === edit.arr ? d : presetFor(layouts, arr), defaultPreset(arr));
  const save = () => {
    if (!naming?.trim()) return;
    onSaveCustom(naming.trim(), d);
    setNaming(null);
    setPresetOpen(false);
  };
  return html`<div class="edit-bar" role="toolbar" aria-label=${t('arrange.title', 'Arrange')}>
    <span class="eb-title"><${Icon} name="columns" size=${16} />${t('arrange.title', 'Arrange')}</span>
    <span class="eb-sep" aria-hidden="true"></span>
    <span class="eb-k">${t('arrange.appliesTo', 'Applies to')}</span>
    <span class="eb-pop" ref=${presetWrap}>
      <button class="preset-btn" aria-haspopup="menu" aria-expanded=${presetOpen} onClick=${() => setPresetOpen(!presetOpen)}>
        <${KindThumb} kind=${d.kind} />${arrLabel(edit.arr)}<${Icon} name="chevDown" size=${14} /></button>
      ${presetOpen && html`<div class="zmenu preset-menu" role="menu" aria-label=${t('arrange.appliesTo', 'Applies to')}>
        <div class="pm-k">${t('arrange.autoSwitch', 'Switches by itself with the screens')}</div>
        ${ARRANGEMENTS.filter((a) => a === edit.arr || changed(a) || ['ds-tb', 'ds-lr', 'gba'].includes(a)).map((a) => {
          const p = a === edit.arr ? d : presetFor(layouts, a);
          return html`<div class=${`pm-item ${a === edit.arr ? 'on' : ''}`} key=${a} role="menuitemradio" aria-checked=${a === edit.arr} aria-disabled=${a !== edit.arr}
            title=${a === edit.arr ? '' : t('arrange.otherHint', 'Used as soon as the game shows its screens this way')}>
            <span class="pm-check" aria-hidden="true">${a === edit.arr && html`<${Icon} name="check" size=${14} />`}</span>
            <${KindThumb} kind=${p.kind} />
            <span class="pm-text">${arrLabel(a)}<small>${p.kind === 'band' ? t('arrange.kindBand', 'Game on top, band below') : t('arrange.kindCols', 'Three columns')}</small></span>
            <span class="pm-tag">${a === edit.arr ? t('arrange.thisOne', 'this one') : changed(a) ? t('arrange.changed', 'changed') : ''}</span>
          </div>`;
        })}
        <div class="pm-kind" role="group" aria-label=${t('arrange.kind', 'Layout')}>
          <button class=${`btn small ${d.kind === 'cols' ? 'primary' : 'ghost'}`} aria-pressed=${d.kind === 'cols'} onClick=${() => edit.setDraft((x) => ({ ...x, kind: 'cols' }))}>
            <${KindThumb} kind="cols" />${t('arrange.kindCols', 'Three columns')}</button>
          <button class=${`btn small ${d.kind === 'band' ? 'primary' : 'ghost'}`} aria-pressed=${d.kind === 'band'} onClick=${() => edit.setDraft((x) => ({ ...x, kind: 'band' }))}>
            <${KindThumb} kind="band" />${t('arrange.kindBand', 'Game on top, band below')}</button>
        </div>
        <span class="pm-sep" aria-hidden="true"></span>
        <div class="pm-k">${t('arrange.own', 'Your layouts')}</div>
        ${layouts.custom.map((c) => html`<div class=${`pm-item own ${d.from === c.id ? 'on' : ''}`} key=${c.id}>
          <button class="pm-apply" role="menuitem" onClick=${() => { onApplyCustom(c.id); setPresetOpen(false); }}>
            <span class="pm-check" aria-hidden="true">${d.from === c.id && html`<${Icon} name="check" size=${14} />`}</span>
            <${KindThumb} kind=${c.preset.kind} /><span class="pm-text">${c.name}<small>${t('arrange.ownHint', 'for every game')}</small></span></button>
          <button class="ps-btn" title=${t('arrange.deleteOwn', 'Delete')} aria-label=${t('arrange.deleteOwnNamed', 'Delete {name}', { name: c.name })} onClick=${() => onDeleteCustom(c.id)}><${Icon} name="close" size=${12} /></button>
        </div>`)}
        ${naming === null
          ? html`<button class="pm-item add" role="menuitem" onClick=${() => setNaming('')}><span class="pm-check" aria-hidden="true"><${Icon} name="plus" size=${14} /></span>
              <span class="pm-text">${t('arrange.saveOwn', 'Save this layout as your own …')}</span></button>`
          : html`<form class="pm-name" onSubmit=${(e) => { e.preventDefault(); save(); }}>
              <input type="text" maxLength="40" value=${naming} placeholder=${t('arrange.ownName', 'Name, e.g. Streaming')} aria-label=${t('arrange.ownNameLabel', 'Name of the layout')}
                onInput=${(e) => setNaming(e.target.value)} ref=${(el) => el && !el.dataset.f && (el.dataset.f = '1', el.focus())} />
              <button class="btn small primary" type="submit" disabled=${!naming.trim()}>${t('common.save', 'Save')}</button>
            </form>`}
      </div>`}
    </span>
    <span class="eb-pop" ref=${hiddenWrap}>
      <button class="preset-btn" aria-haspopup="menu" aria-expanded=${hiddenOpen} disabled=${!hidden.length} onClick=${() => setHiddenOpen(!hiddenOpen)}>
        <${Icon} name="eyeOff" size=${14} />${t('arrange.hidden', 'Hidden')}<span class="num eb-count">${hidden.length}</span><${Icon} name="chevDown" size=${14} /></button>
      ${hiddenOpen && hidden.length > 0 && html`<div class="zmenu hidden-menu" role="menu" aria-label=${t('arrange.hidden', 'Hidden')}>
        ${hidden.map((id) => html`<button class="zmenu-item" role="menuitem" key=${id} onClick=${() => { edit.hide(id, false); if (hidden.length <= 1) setHiddenOpen(false); }}>
          <${Icon} name=${cards[id].icon} size=${14} /><span class="grow">${cards[id].label}</span><span class="tiny muted">${t('arrange.show', 'Show')}</span></button>`)}
      </div>`}
    </span>
    <span class="eb-sep" aria-hidden="true"></span>
    <button class="btn small ghost" disabled=${samePreset(d, defaultPreset(edit.arr))} onClick=${edit.reset}><${Icon} name="reset" size=${14} />${t('arrange.reset', 'Reset')}</button>
    <button class="btn small primary" ref=${doneRef} data-pad-back onClick=${edit.done}>${t('arrange.done', 'Done')}</button>
    <span id="zarr-help" class="sr-only">${t('arrange.help', 'Arrow keys on a card’s handle: up and down within its column, left and right to the next column. Esc cancels.')}</span>
    <span class="sr-only" role="status" aria-live="polite">${edit.say}</span>
  </div>`;
}

// ---- other screens ------------------------------------------------------------------------------------------------

/**
 * The head's "Open in a window" (C1): everything but the game in a companion window, or one area on its own.
 * groups: the single areas this game has ([group]); onOpen(group).
 */
export function UndockMenu({ groups, ctx, onOpen, onArrange }) {
  const [open, setOpen, wrap] = usePop();
  const items = { partners: 'eye', battle: 'bolt', team: 'link', place: 'map' };
  return html`<span class="eb-pop undock-wrap" ref=${wrap}>
    <button class="btn icon ghost" aria-haspopup="menu" aria-expanded=${open} title=${t('undock.hint', 'Open in a window of its own – drag it to another screen')}
      aria-label=${t('undock.open', 'Open in a window')} onClick=${() => setOpen(!open)}><${Icon} name="popout" size=${14} /></button>
    ${open && html`<div class="zmenu undock-menu" role="menu" aria-label=${t('undock.open', 'Open in a window')} style=${popStyle(wrap.current?.firstElementChild, 360)}>
      <div class="pm-k">${t('undock.otherScreen', 'On another screen')}</div>
      <button class="zmenu-item big" role="menuitem" onClick=${() => { setOpen(false); onOpen('all'); }}>
        <${Icon} name="monitor" size=${16} /><span class="pm-text">${groupLabel('all')}<small>${t('undock.allHint', 'One companion window: place, battle, team and partners')}</small></span></button>
      <span class="zmenu-sep" aria-hidden="true"></span>
      <div class="pm-k">${t('undock.oneArea', 'Only one area')}</div>
      ${['partners', 'battle', 'team', 'place'].filter((g) => groups.includes(g)).map((g) => html`<button class="zmenu-item" role="menuitem" key=${g} onClick=${() => { setOpen(false); onOpen(g); }}>
        <${Icon} name=${items[g]} size=${16} />${groupLabel(g, ctx)}</button>`)}
      <span class="zmenu-sep" aria-hidden="true"></span>
      <button class="zmenu-item quiet" role="menuitem" onClick=${() => { setOpen(false); onArrange(); }}><${Icon} name="columns" size=${14} />
        <span class="pm-text small">${t('undock.arrangeHint', 'Single cards go to a window from Arrange as well. Windows remember their screen and size.')}</span></button>
    </div>`}
  </span>`;
}

/** The main window while everything but the game is in the companion window (C5): where it is, and back. */
export function AwayPill({ display, displays, onBack }) {
  return html`<div class="away-pill" role="status">
    <span class="ps-dot" aria-hidden="true"></span>
    <span>${displays > 1 && display > 0 ? t('undock.pillScreen', 'Companion window open · screen {n}', { n: display }) : t('undock.pill', 'Companion window open')}</span>
    <button class="btn small ghost" onClick=${onBack}><${Icon} name="panelLeft" size=${14} />${t('undock.back', 'Bring back')}</button>
  </div>`;
}

/**
 * The cards folded to a slim strip (⌘I / Ctrl+I): one button per card shown (with its dot), the partners' initials.
 * side: 'right' | 'bottom'; onOpen(id): unfold, at that card.
 */
export function FoldedStrip({ side, sections, who = [], onUnfold, onOpen }) {
  const openLabel = t('dock.unfold', 'Show the panel');
  const key = shortcut('Mod+I');
  const marks = initials(who.map((p) => p.name || p.slot));
  return html`<nav class=${`dock folded ${side} zstrip`} aria-label=${t('dock.title', 'Game panel')}>
    <button class="dock-btn dock-unfold" title=${`${openLabel} (${key})`} aria-label=${openLabel} aria-expanded="false" onClick=${onUnfold}>
      <${Icon} name=${side === 'bottom' ? 'chevUp' : 'panelRight'} size=${18} /></button>
    <span class="dock-sep" aria-hidden="true"></span>
    ${sections.map((s) => html`<button class=${`dock-btn ${s.dot ? `dot-${s.dot}` : ''}`} key=${s.id} title=${s.label} aria-label=${s.label} onClick=${() => onOpen(s.id)}>
      <${Icon} name=${s.icon} size=${18} /></button>`)}
    ${who.length > 0 && html`<span class="dock-sep" aria-hidden="true"></span>`}
    ${who.map((p, i) => html`<button class=${`dock-who who-${p.slot} ${p.on ? 'on' : ''}`} key=${p.slot} title=${p.name} aria-label=${p.name} onClick=${() => onOpen('partners')}>
      ${marks[i]}</button>`)}
  </nav>`;
}

/** Which single areas a game has (the cards of the group are there): for UndockMenu. */
export function undockGroups(cards) {
  return Object.keys(GROUP_CARDS).filter((g) => GROUP_CARDS[g].some((id) => cards[id]));
}

export { isWide };
