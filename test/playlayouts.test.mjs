// 3.3's play view: the cards around the game (shared/playlayouts.mjs – one layout per screen arrangement, kept in
// config.json; lib/playlayout.mjs – the sizes: the game exactly in the middle, the band under a wide picture, narrow
// windows), the areas in windows of their own (the open windows' list, where a card is, what a window may ask for, where
// a window opens) and the partner frames that cross over to them. Plus the server's half of the setting and the play
// view's promise that no layout change ever reloads the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CARD_IDS, ZONES, ARRANGEMENTS, COL_MIN, COL_MAX, CUSTOM_MAX, NAME_MAX, arrangementOf, isWide, defaultPreset, cleanPreset, samePreset,
  cleanPlayLayouts, presetFor, withPreset, withCustom, withoutCustom, applyCustom, newCustomId, cardAt, moveCard, nudgeCard, setHidden, setWidth,
  groupOfCard, GROUP_CARDS, UNDOCK_GROUPS, cleanUndockList, awayOf, cleanAction,
} from '../shared/playlayouts.mjs';
import { zonePlan, playPlan, zoneItems, gridStyle, companionShape, tileWidth, tileHeight, COLS_MIN_AREA, COL_CAP, BAND_MIN, BAND_MAX, STRIP_H, BAR_H, GAP, FOLDED } from '../web/lib/playlayout.mjs';
import { undockPlacement, overviewPlacement, UNDOCK_SIZES, OVERVIEW_SIZE } from '../electron/guards.mjs';
import { viewMeta, cleanRelayMessage, cleanReceiverMessage, RAW_FORMATS } from '../web/lib/relaymsg.mjs';

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const TB = 256 / 384; // DS screens on top of each other
const LR = 512 / 192; // side by side
const GBA = 3 / 2;
const ALL = { left: true, right: true, bottom: false };

// ---- the setting ---------------------------------------------------------------------------------------------------

test('every screen arrangement has its own layout: DS/3DS by their screens, GBA, Game Boy (and Color)', () => {
  assert.equal(arrangementOf('nds', 'tb'), 'ds-tb');
  assert.equal(arrangementOf('nds', 'lr'), 'ds-lr');
  assert.equal(arrangementOf('3ds', 'tb', 'large'), '3ds-large');
  assert.equal(arrangementOf('3ds', 'tb', 'lr'), '3ds-lr');
  assert.equal(arrangementOf('3ds', 'lr', 'nonsense'), '3ds-tb');
  assert.equal(arrangementOf('gba'), 'gba');
  assert.equal(arrangementOf('gb'), 'gb');
  assert.equal(arrangementOf('gbc'), 'gb');
  for (const a of ARRANGEMENTS) assert.equal(cleanPreset(defaultPreset(a), a).kind, defaultPreset(a).kind);
  // wide pictures start as "columns + band" (the owner's variant 2), tall ones as three columns
  assert.deepEqual(ARRANGEMENTS.filter(isWide), ['ds-lr', '3ds-lr', '3ds-large']);
  assert.equal(defaultPreset('ds-lr').kind, 'band');
  assert.equal(defaultPreset('ds-tb').kind, 'cols');
  assert.equal(defaultPreset('gba').kind, 'cols');
});

test('the default: left place, level cap & rules, battle helper – right who plays, the linked pairs, the partners', () => {
  const p = defaultPreset('ds-tb');
  assert.deepEqual(p.left, ['place', 'cap', 'battle']);
  assert.deepEqual(p.right, ['live', 'team', 'partners']);
  assert.deepEqual(p.bottom, []);
  assert.deepEqual(p.hidden, []);
  assert.deepEqual([...p.left, ...p.right, ...p.bottom].sort(), [...CARD_IDS].sort(), 'every card once');
  // the band keeps left left and right right – the same cards in the same zones
  const b = defaultPreset('ds-lr');
  assert.deepEqual([b.left, b.right], [p.left, p.right]);
});

test('cleanPreset: known cards only, each once, the missing ones back in their default zone, widths clamped', () => {
  const c = cleanPreset({ kind: 'band', left: ['battle', 'battle', 'evil', 7, '__proto__'], right: ['place'], bottom: ['team'], hidden: ['live', 'x', 'live'],
    widths: { left: 9999, right: 12 }, extra: { a: 1 }, from: 'c-abcd1234' }, 'ds-tb');
  assert.deepEqual(c.left, ['battle', 'cap']);
  assert.deepEqual(c.right, ['place', 'live', 'partners']);
  assert.deepEqual(c.bottom, ['team']);
  assert.deepEqual(c.hidden, ['live']);
  assert.deepEqual(c.widths, { left: COL_MAX, right: COL_MIN });
  assert.equal(c.kind, 'band');
  assert.equal(c.from, 'c-abcd1234');
  assert.equal('extra' in c, false);
  // a card named in two zones: the first place wins
  assert.deepEqual(cleanPreset({ left: ['team'], right: ['team'] }, 'gba').right, ['live', 'partners']);
  // junk → the arrangement's default
  for (const junk of [null, 'x', 7, [], { left: 'place' }, { kind: 'grid', widths: 'wide' }]) {
    const j = cleanPreset(junk, 'ds-lr');
    assert.ok(samePreset(j, defaultPreset('ds-lr')), JSON.stringify(junk));
  }
  assert.equal(cleanPreset({ from: '../etc' }).from, undefined, 'a link to an own layout must look like one');
  assert.equal(cleanPreset({ widths: { left: 333.7 } }).widths.left, 334);
});

test('cleanPlayLayouts: known arrangements only, default layouts not kept, at most 12 named ones of the player', () => {
  assert.deepEqual(cleanPlayLayouts(null), { v: 1, presets: {}, custom: [] });
  assert.deepEqual(cleanPlayLayouts('junk'), { v: 1, presets: {}, custom: [] });
  const moved = moveCard(defaultPreset('ds-tb'), 'battle', 'right', 1);
  const s = cleanPlayLayouts({ presets: { 'ds-tb': moved, 'gba': defaultPreset('gba'), 'n64': moved, __proto__: { x: 1 } }, custom: 'x' });
  assert.deepEqual(Object.keys(s.presets), ['ds-tb'], 'a default one is not kept, an unknown arrangement neither');
  assert.deepEqual(s.presets['ds-tb'].right, ['live', 'battle', 'team', 'partners']);
  const custom = Array.from({ length: 20 }, (_, i) => ({ id: `c-own${String(i).padStart(4, '0')}`, name: `  Stream ${i}\u0000\u0007 `, preset: moved }));
  custom.push({ id: 'c-own0000', name: 'duplicate', preset: moved }, { id: 'bad id', name: 'x' }, { id: 'c-noname1', name: '   ' });
  const c = cleanPlayLayouts({ custom });
  assert.equal(c.custom.length, CUSTOM_MAX);
  assert.equal(c.custom[0].name, 'Stream 0');
  assert.ok(c.custom.every((x) => /^c-[a-z0-9]{4,16}$/.test(x.id) && x.name.length <= NAME_MAX));
  assert.equal(cleanPlayLayouts({ custom: [{ id: 'c-longname', name: 'x'.repeat(200), preset: {} }] }).custom[0].name.length, NAME_MAX);
  // a layout made from an own one that is gone: the link goes, the cards stay
  const linked = cleanPlayLayouts({ presets: { gba: { ...moved, from: 'c-gone0000' } } });
  assert.equal(linked.presets.gba.from, undefined);
  assert.deepEqual(linked.presets.gba.right, moved.right);
  // and it is idempotent – the server and the page clean with the same function
  assert.deepEqual(cleanPlayLayouts(cleanPlayLayouts({ presets: { 'ds-tb': moved }, custom })), cleanPlayLayouts({ presets: { 'ds-tb': moved }, custom }));
});

test('presets per arrangement: changing one leaves the others; Reset is the default again', () => {
  let s = cleanPlayLayouts(null);
  s = withPreset(s, 'ds-tb', setHidden(defaultPreset('ds-tb'), 'live', true));
  s = withPreset(s, 'ds-lr', moveCard(defaultPreset('ds-lr'), 'team', 'bottom'));
  assert.deepEqual(presetFor(s, 'ds-tb').hidden, ['live']);
  assert.deepEqual(presetFor(s, 'ds-lr').bottom, ['team']);
  assert.deepEqual(presetFor(s, 'gba'), defaultPreset('gba'), 'an arrangement nobody changed');
  s = withPreset(s, 'ds-tb', defaultPreset('ds-tb'));
  assert.deepEqual(Object.keys(s.presets), ['ds-lr'], 'back to the default: nothing kept for it');
});

test('own layouts: kept under a name, put on any arrangement (linked), deleted', () => {
  let n = 0;
  const id = newCustomId(() => (n++ % 36) / 36);
  assert.match(id, /^c-[a-z0-9]{8}$/);
  let s = withCustom(null, 'Streaming', moveCard(defaultPreset('ds-tb'), 'partners', 'left', 0), 'c-stream01');
  assert.deepEqual(s.custom.map((c) => c.name), ['Streaming']);
  assert.equal(withCustom(s, '   ', defaultPreset('gba')).custom.length, 1, 'no layout without a name');
  s = applyCustom(s, 'gba', 'c-stream01');
  assert.equal(presetFor(s, 'gba').from, 'c-stream01');
  assert.deepEqual(presetFor(s, 'gba').left, ['partners', 'place', 'cap', 'battle']);
  assert.deepEqual(applyCustom(s, 'gb', 'c-unknown0'), s, 'an unknown one changes nothing');
  s = withoutCustom(s, 'c-stream01');
  assert.equal(s.custom.length, 0);
  assert.equal(presetFor(s, 'gba').from, undefined, 'the arrangement keeps its cards, only the link goes');
  assert.deepEqual(presetFor(s, 'gba').left, ['partners', 'place', 'cap', 'battle']);
});

test('moving cards: into a zone at a place, one step, hidden, widths – never two of one card', () => {
  const p = defaultPreset('ds-tb');
  const a = moveCard(p, 'battle', 'right', 1);
  assert.deepEqual(a.left, ['place', 'cap']);
  assert.deepEqual(a.right, ['live', 'battle', 'team', 'partners']);
  assert.deepEqual(cardAt(a, 'battle'), { zone: 'right', index: 1 });
  assert.deepEqual(moveCard(p, 'place', 'bottom').bottom, ['place']);
  assert.deepEqual(moveCard(p, 'place', 'left', 99).left, ['cap', 'battle', 'place'], 'past the end: last');
  assert.deepEqual(moveCard(p, 'place', 'left', -5).left, ['place', 'cap', 'battle']);
  assert.equal(moveCard(p, 'place', 'top'), p, 'no such zone');
  assert.equal(moveCard(p, 'secret', 'left'), p, 'no such card');
  assert.deepEqual(nudgeCard(p, 'cap', -1).left, ['cap', 'place', 'battle']);
  assert.deepEqual(nudgeCard(p, 'place', -1).left, ['place', 'cap', 'battle'], 'at the top it stays');
  assert.deepEqual(nudgeCard(p, 'battle', 1).left, ['place', 'cap', 'battle'], 'at the bottom too');
  const h = setHidden(setHidden(p, 'live', true), 'live', true);
  assert.deepEqual(h.hidden, ['live']);
  assert.deepEqual(setHidden(h, 'live', false).hidden, []);
  assert.equal(setWidth(p, 'left', 10).widths.left, COL_MIN);
  assert.equal(setWidth(p, 'right', 10000).widths.right, COL_MAX);
  assert.equal(setWidth(p, 'middle', 400), p);
  for (const x of [a, nudgeCard(a, 'team', 1), moveCard(a, 'live', 'bottom')]) {
    const all = ZONES.flatMap((z) => x[z]);
    assert.equal(new Set(all).size, all.length);
    assert.equal(all.length, CARD_IDS.length);
  }
});

// ---- the sizes -----------------------------------------------------------------------------------------------------

test('three columns: the game exactly in the middle, the columns share what the picture leaves', () => {
  const area = { w: 1408, h: 850 };
  for (const ar of [TB, GBA, 10 / 9, 400 / 480]) {
    const p = playPlan(area, ar, defaultPreset('gba'), ALL);
    assert.equal(p.kind, 'cols');
    assert.ok(p.pic.w > 0 && p.pic.h + BAR_H <= area.h);
    const leftEdge = p.pad + p.left + GAP;
    const rightEdge = area.w - p.pad - p.right - GAP;
    // the stage between the columns is centred in the area: the picture is centred in it (whole-pixel rounding)
    assert.ok(Math.abs(leftEdge - (area.w - rightEdge)) <= 1, `centred for ${ar}: ${leftEdge} / ${area.w - rightEdge}`);
    assert.ok(p.pic.w <= rightEdge - leftEdge, 'the picture fits between the columns');
    assert.ok(p.left >= defaultPreset('gba').widths.left && p.left <= COL_CAP);
  }
  // DS on top of each other at 1440 × 900 (A1): height-limited, wide columns
  const ds = playPlan(area, TB, defaultPreset('ds-tb'), ALL);
  assert.ok(ds.pic.h >= area.h - BAR_H - 1, 'height-limited');
  assert.ok(ds.left > 380, `the columns get the room: ${ds.left}`);
  // an ultra-wide window: the columns stop at COL_CAP, equal margins keep the game in the middle
  const wide = playPlan({ w: 3400, h: 900 }, TB, defaultPreset('ds-tb'), ALL);
  assert.equal(wide.left, COL_CAP);
  assert.equal(wide.right, COL_CAP);
  assert.ok(wide.pad > 0);
});

test('three columns: the bar under the picture keeps its room; a row under the game takes its height', () => {
  const area = { w: 1408, h: 850 };
  const p = playPlan(area, TB, defaultPreset('ds-tb'), ALL, { stageMin: 700 });
  assert.ok(area.w - 2 * p.pad - p.left - p.right - 2 * GAP >= 700, 'the stage is as wide as the bar');
  const strip = playPlan(area, TB, defaultPreset('ds-tb'), { left: true, right: true, bottom: true });
  assert.equal(strip.bottom, STRIP_H);
  assert.equal(strip.pic.h, area.h - BAR_H - STRIP_H - GAP);
  const lone = playPlan(area, GBA, defaultPreset('gba'), { left: false, right: true, bottom: false });
  assert.equal(lone.left, 0, 'an empty zone takes no room');
  assert.ok(lone.right >= COL_MIN);
});

test('the band: wide pictures on top over the whole width, the band takes the rest of the height', () => {
  const area = { w: 1404, h: 850 };
  const p = playPlan(area, LR, defaultPreset('ds-lr'), ALL);
  assert.equal(p.kind, 'band');
  assert.ok(p.pic.w >= 1200, `as wide as possible: ${p.pic.w}`);
  assert.ok(p.bottom >= BAND_MIN, `the band: ${p.bottom}`);
  assert.equal(p.pic.h + BAR_H + GAP + p.bottom, area.h, 'the band takes what the picture leaves');
  assert.equal(p.left, Math.floor((area.w - GAP) / 2), 'left half, right half');
  // very tall window: the picture is limited by the width, the band grows
  const tall = playPlan({ w: 1200, h: 1400 }, LR, defaultPreset('ds-lr'), ALL);
  assert.equal(tall.pic.w, 1200);
  assert.ok(tall.bottom > BAND_MAX);
});

test('small windows: three columns give way to the band when that leaves the bigger picture', () => {
  const small = { w: 1100, h: 720 };
  const gba = playPlan(small, GBA, defaultPreset('gba'), ALL);
  assert.equal(gba.kind, 'band', 'a GBA picture between two columns of 320 px in 1100 px is small – under the game it is bigger');
  const ds = playPlan(small, TB, defaultPreset('ds-tb'), ALL);
  assert.equal(ds.kind, 'cols', 'a tall picture stays between the columns – under it would be smaller');
  assert.ok(small.w < COLS_MIN_AREA);
  const big = playPlan({ w: 1408, h: 850 }, GBA, defaultPreset('gba'), ALL);
  assert.equal(big.kind, 'cols', 'from 1280 px the layout is what the player chose');
  // no room at all for the picture between the columns: the band
  assert.equal(playPlan({ w: 700, h: 900 }, GBA, setWidth(setWidth(defaultPreset('gba'), 'left', 400), 'right', 400), ALL).kind, 'band');
});

test('folded or nothing to show: the game alone (with the strip where the cards were)', () => {
  const area = { w: 1408, h: 850 };
  const f = playPlan(area, TB, defaultPreset('ds-tb'), ALL, { folded: true });
  assert.equal(f.kind, 'solo');
  assert.equal(f.strip, 'right');
  assert.ok(f.pic.h >= area.h - BAR_H - 1);
  const fb = playPlan(area, LR, defaultPreset('ds-lr'), ALL, { folded: true });
  assert.equal(fb.strip, 'bottom');
  assert.equal(fb.pic.w, Math.min(area.w, Math.floor((area.h - BAR_H - FOLDED - GAP) * LR)));
  const none = playPlan(area, LR, defaultPreset('ds-lr'), { left: false, right: false, bottom: false });
  assert.equal(none.kind, 'solo');
  assert.equal(none.strip, null);
  assert.equal(none.pic.w, 1408, 'everything in windows of its own: the game as big as the window');
  assert.deepEqual(zonePlan(null, TB, 'cols', ALL, defaultPreset('ds-tb').widths).pic, { w: 0, h: 0 });
});

test('the grid: the stage keeps its place, only the lines change', () => {
  const area = { w: 1408, h: 850 };
  for (const p of [playPlan(area, TB, defaultPreset('ds-tb'), ALL), playPlan(area, LR, defaultPreset('ds-lr'), ALL), playPlan(area, LR, defaultPreset('ds-lr'), ALL, { folded: true }),
    playPlan(area, LR, defaultPreset('ds-lr'), { left: false, right: false, bottom: false })]) {
    const css = gridStyle(p);
    assert.match(css, /grid-template-areas:[^;]*"[^"]*stage/);
    assert.doesNotMatch(css, /NaN|undefined/);
  }
  assert.match(gridStyle(playPlan(area, TB, defaultPreset('ds-tb'), ALL)), /". left . stage . right ."/);
  assert.match(gridStyle(playPlan(area, LR, defaultPreset('ds-lr'), ALL)), /"stage stage stage" "left bottom right"/);
});

test('zoneItems: hidden cards and cards this game hasn\'t are left out; a card in a window leaves one placeholder', () => {
  const p = setHidden(defaultPreset('ds-tb'), 'live', true);
  const cards = { place: { node: 1 }, cap: null, battle: { node: null }, live: { node: 1 }, team: { node: 1 }, partners: { render: () => 1 } };
  const v = zoneItems(p, cards);
  assert.deepEqual(v.left.map((x) => x.id), ['place'], 'no level cap outside a run, no battle helper outside a battle');
  assert.deepEqual(v.right.map((x) => x.id), ['team', 'partners']);
  assert.deepEqual(v.has, { left: true, right: true, bottom: false });
  // arranging: every placed card of the game (the battle helper as a ghost), hidden ones not
  const e = zoneItems(p, cards, () => null, { editing: true });
  assert.deepEqual(e.left.map((x) => x.id), ['place', 'battle']);
  assert.deepEqual(e.right.map((x) => x.id), ['team', 'partners']);
  // the partners in a window of their own: a placeholder where they were; everything in the companion: nothing
  const away = zoneItems(defaultPreset('ds-tb'), cards, (id) => (id === 'partners' ? 'partners' : null));
  assert.deepEqual(away.right, [{ id: 'live' }, { id: 'team' }, { away: 'partners', id: 'partners' }]);
  const place = zoneItems(defaultPreset('ds-tb'), { ...cards, cap: { node: 1 } }, (id) => awayOf([{ group: 'place' }], id));
  assert.deepEqual(place.left, [{ away: 'place', id: 'place' }], 'place and level cap share one window – one placeholder');
  const all = zoneItems(defaultPreset('ds-tb'), cards, () => 'all');
  assert.deepEqual(all.has, { left: false, right: false, bottom: false });
});

test('partner tiles: as many side by side as fit, no taller than their room', () => {
  // three stacked DS pictures in a column 420 × 520 (A2): two columns, each as tall as half of it allows
  const w = tileWidth(3, 2, TB, { w: 420, h: 520 });
  assert.ok(tileHeight(w, TB) * 2 + 8 <= 520 + 1);
  // the top screen only (twice the aspect): wider tiles
  assert.ok(tileWidth(3, 2, TB * 2, { w: 420, h: 520 }) > w);
  assert.equal(tileWidth(1, 1, GBA, { w: 50, h: 20 }), 96, 'never under 96 px');
});

test('the companion window lays itself out for its screen: landscape, portrait, two columns, one', () => {
  assert.equal(companionShape(1920, 1080), 'wide');
  assert.equal(companionShape(1080, 1920), 'tall');
  assert.equal(companionShape(1000, 800), 'two');
  assert.equal(companionShape(600, 900), 'one');
  assert.equal(companionShape(0, 0), 'one');
});

// ---- areas in windows of their own ---------------------------------------------------------------------------------

test('undock: the groups, which cards each takes, where a card is while windows are open', () => {
  assert.deepEqual(UNDOCK_GROUPS, ['all', 'place', 'battle', 'team', 'partners']);
  assert.deepEqual(GROUP_CARDS.place, ['place', 'cap']);
  assert.equal(groupOfCard('cap'), 'place');
  assert.equal(groupOfCard('live'), 'team');
  assert.equal(groupOfCard('nope'), null);
  for (const id of CARD_IDS) assert.ok(groupOfCard(id), `${id} can go to a window`);
  assert.equal(awayOf([], 'battle'), null);
  assert.equal(awayOf([{ group: 'battle' }], 'battle'), 'battle');
  assert.equal(awayOf([{ group: 'battle' }], 'team'), null);
  assert.equal(awayOf([{ group: 'partners' }, { group: 'all' }], 'place'), 'all');
  // the list from the main process, cleaned (it says which screen a window is on)
  assert.deepEqual(cleanUndockList([{ group: 'all', display: 2, displays: 2 }, { group: 'all' }, { group: 'evil' }, null, { group: 'battle', display: -1, displays: 1e9 }]),
    [{ group: 'all', display: 2, displays: 2 }, { group: 'battle', display: 0, displays: 0 }]);
  assert.deepEqual(cleanUndockList('x'), []);
});

test('a window can only ask to give its area back – nothing it sends writes the run', () => {
  assert.deepEqual(cleanAction({ type: 'action', action: 'redock', group: 'partners' }), { action: 'redock', group: 'partners' });
  for (const bad of [null, {}, { type: 'action', action: 'redock', group: 'x' }, { type: 'action', action: 'set', key: 'run:status' }, { type: 'doc', action: 'redock', group: 'all' }]) {
    assert.equal(cleanAction(bad), null, JSON.stringify(bad));
  }
  // the play view hands the action to undock.close – the only thing it does with one
  const play = src('web/views/play.mjs');
  assert.match(play, /if \(a\.action === 'redock'\) undock\.close\(a\.group\);/);
  const ov = src('web/lib/overview.mjs');
  assert.match(ov, /const a = cleanAction\(e\.data\);/);
});

test('where an area\'s window opens: where it was if that screen is still there, else on another screen', () => {
  const main = { x: 0, y: 25, width: 1440, height: 875 };
  const left = { x: 0, y: 25, width: 1440, height: 875 };
  const right = { x: 1440, y: 0, width: 1920, height: 1080 };
  // the companion fills the other screen the first time
  assert.deepEqual(undockPlacement(null, [left, right], main, UNDOCK_SIZES.all, { other: true, fill: true }), { x: 1440, y: 0, width: 1920, height: 1080 });
  // one area: its own size, in the middle of the other screen
  const p = undockPlacement(null, [left, right], main, UNDOCK_SIZES.partners, { other: true });
  assert.deepEqual(p, { x: 1440 + (1920 - 960) / 2, y: (1080 - 600) / 2, width: 960, height: 600 });
  // remembered bounds on a screen that is still connected: as they were
  const saved = { x: 1500, y: 40, width: 900, height: 700 };
  assert.deepEqual(undockPlacement(saved, [left, right], main, UNDOCK_SIZES.partners, { other: true }), saved);
  // that screen unplugged: back on a screen that exists (beside the app window or at its screen's edge)
  const back = undockPlacement(saved, [left], main, UNDOCK_SIZES.partners, { other: true });
  assert.ok(back.x >= left.x && back.x + back.width <= left.x + left.width, JSON.stringify(back));
  // one screen only: not "another screen" – the 3.2 overview rule (beside the app window / at the edge)
  assert.deepEqual(undockPlacement(null, [left], main, OVERVIEW_SIZE, { other: true }), overviewPlacement(null, [left], main));
  for (const g of UNDOCK_GROUPS) assert.ok(UNDOCK_SIZES[g].minWidth <= UNDOCK_SIZES[g].width && UNDOCK_SIZES[g].minHeight <= UNDOCK_SIZES[g].height, g);
});

test('the main process: one window per area, bounds per area, everything replaces the single ones, closes with the page', () => {
  const main = src('electron/main.mjs');
  assert.match(main, /const undocked = new Map\(\);/);
  assert.match(main, /patchConfig\(\{ undockBounds: \{ \.\.\.keep, \[group\]: \{ x: b\.x, y: b\.y, width: b\.width, height: b\.height \} \} \}\)/);
  assert.match(main, /if \(group === 'all'\) for \(const g of UNDOCK_GROUPS\) if \(g !== 'all'\) closeUndocked\(g\);/);
  assert.match(main, /preload: join\(here, 'overview-preload\.cjs'\)/, 'the windows get the preload without IPC');
  assert.match(main, /new URL\(`\$\{OVERVIEW_PATH\}\?group=\$\{group\}`, serverUrl\)/);
  assert.match(main, /closeUndocked\(\); \/\/ \(the page that fed them is gone\)/);
  const preload = src('electron/preload.cjs');
  assert.match(preload, /undock: \{\s*open: \(group\) => ipcRenderer\.invoke\('undock-open', String\(group\)\)/);
  assert.match(preload, /'undock', 'fullscreen'/);
  assert.doesNotMatch(src('electron/overview-preload.cjs'), /ipcRenderer/, 'the area windows have no IPC at all');
});

test('partner frames cross over checked: a view without its stream or address, image frames only', () => {
  assert.deepEqual(viewMeta({ known: true, active: true, mode: 'stream', stream: { secret: 1 }, url: 'blob:x', system: 'nds', held: true }),
    { known: true, active: true, paused: false, held: true, system: 'nds', mode: 'stream' });
  assert.deepEqual(viewMeta(null), { known: false });
  const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' });
  assert.equal(cleanRelayMessage({ type: 'frame', slot: 'p2', blob, at: 5 }).at, 5);
  assert.equal(cleanRelayMessage({ type: 'frame', slot: 'p9', blob }), null);
  assert.equal(cleanRelayMessage({ type: 'frame', slot: 'p2', blob: new Blob(['<svg/>'], { type: 'image/svg+xml' }) }), null, 'no SVG');
  assert.equal(cleanRelayMessage({ type: 'frame', slot: 'p2', blob: 'data:x' }), null);
  assert.deepEqual(cleanRelayMessage({ type: 'view', slot: 'p3', view: { active: true } }), { type: 'view', slot: 'p3', view: { known: true, active: true, paused: false, held: false, system: null, mode: null } });
  // the app window keeps one stream per partner: the relay watches with the same link, it never opens another
  const relay = src('web/views/partnerrelay.mjs');
  assert.match(relay, /<\$\{Watch\} key=\$\{slot\} link=\$\{link\} slot=\$\{slot\}/);
  assert.match(relay, /track\.clone\(\)/, 'a copy of the track – the tile\'s own picture is never touched');
  assert.doesNotMatch(relay, /startScreenShare|RTCPeerConnection|watchPartnerScreen\(\(/);
  const play = src('web/views/play.mjs');
  assert.match(play, /partnersShown && !undock\.away\('partners'\) && html`<\$\{PartnerScreens\}/, 'popped tiles only while the partners are here');
  assert.match(play, /partnersShown && undock\.away\('partners'\) && html`<\$\{PartnerRelay\}/);
});

// ---- the play view ---------------------------------------------------------------------------------------------------

test('no layout change reloads the game: the stage is the grid\'s first, keyed child, its frame\'s address fixed', () => {
  const play = src('web/views/play.mjs');
  // the zones are siblings after the stage – moving, hiding, arranging, sending cards away never touches it
  assert.match(play, /<div class="session-body" key="body" ref=\$\{bodyRef\}[^>]*>\s*<div class="session-stage" key="stage">\s*\$\{screenEl\}/);
  assert.match(play, /const \[wasmSrc\] = useState\(/);
  assert.match(play, /const \[nativeSrc\] = useState\(/);
  // no layout state goes into the frame's address or key
  const frame = play.slice(play.indexOf('<iframe ref=${frame}'), play.indexOf('</iframe>'));
  assert.ok(frame.length > 50);
  assert.doesNotMatch(frame, /key=|preset|arrange|undock|plan\b/);
  // the edit mode only lays a label over the stage, inside it, after the frame
  assert.match(play, /\$\{editing && html`<div class="stage-label" aria-hidden="true">/);
});

test('arranging: Esc cancels, Done keeps it per arrangement, the bar has the keyboard (and the pad)', () => {
  const play = src('web/views/play.mjs');
  assert.match(play, /if \(e\.key !== 'Escape' \|\| e\.defaultPrevented \|\| document\.querySelector\('\.session \.zmenu'\)\) return;\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*arrange\.cancel\(\);/);
  assert.match(play, /addEventListener\('keydown', esc, true\);/);
  assert.match(play, /role=\$\{editing \? 'dialog' : undefined\} aria-modal=\$\{editing \? 'true' : undefined\}/, 'the controller belongs to the arranging (lib/padnav.mjs)');
  const z = src('web/views/playzones.mjs');
  assert.match(z, /if \(draft\) save\(withLayout\(layouts, arr, draft\)\);/);
  assert.match(z, /data-pad-back onClick=\$\{edit\.done\}/);
  assert.match(z, /onPointerDown=\$\{\(e\) => startDrag\(e, id, edit\)\} onKeyDown=\$\{grip\}/, 'pointer and keyboard on the grip');
  assert.match(z, /role="separator" tabindex="0" aria-orientation="vertical"/, 'the column edges work with the keyboard too');
});

test('server: POST /api/config keeps a cleaned playLayouts, /api/status hands it back', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-playlayouts-'));
  process.env.SLS_DATA_DIR = dir;
  const { startServer } = await import('../server/app.mjs');
  const { url, server } = await startServer({ port: 0, background: false });
  try {
    const H = { 'x-soullink': '1', 'content-type': 'application/json' };
    const post = (body) => fetch(`${url}/api/config`, { method: 'POST', headers: H, body: JSON.stringify(body) }).then((r) => r.json());
    const status = () => fetch(`${url}/api/status`, { headers: H }).then((r) => r.json());
    assert.deepEqual((await status()).config.playLayouts, { v: 1, presets: {}, custom: [] }, 'nothing kept to start with');
    const moved = moveCard(defaultPreset('ds-tb'), 'battle', 'right', 0);
    const saved = await post({ playLayouts: { presets: { 'ds-tb': { ...moved, junk: '<script>' }, 'ps5': moved }, custom: [{ id: 'c-stream01', name: 'Stream', preset: moved }, { id: '../../x', name: 'x' }], extra: 1 } });
    assert.deepEqual(Object.keys(saved.playLayouts.presets), ['ds-tb']);
    assert.equal(saved.playLayouts.custom.length, 1);
    assert.equal('extra' in saved.playLayouts, false);
    assert.deepEqual((await status()).config.playLayouts.presets['ds-tb'].right, ['battle', 'live', 'team', 'partners']);
    await post({ playLayouts: 'garbage' });
    assert.deepEqual((await status()).config.playLayouts, { v: 1, presets: {}, custom: [] });
    // the windows' bounds are the main process's – a config POST can't write them
    await post({ undockBounds: { all: { x: 1, y: 1, width: 10, height: 10 } } });
    assert.equal(JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')).undockBounds, undefined);
  } finally {
    server.closeAllConnections();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('every new text is in every language', () => {
  const en = JSON.parse(src('web/i18n/en.json'));
  const keys = Object.keys(en).filter((k) => /^(arr|arrange|undock|zone)\./.test(k)).concat(['attn.battleCompanion', 'attn.battleWindow', 'ps.bothScreens', 'ps.topScreen']);
  assert.ok(keys.length > 70);
  for (const lang of ['de', 'fr', 'es', 'it']) {
    const j = JSON.parse(src(`web/i18n/${lang}.json`));
    for (const k of keys) {
      assert.ok(j[k], `${lang}: ${k}`);
      for (const v of (en[k].match(/\{[a-z]+\}/g) || [])) assert.ok(j[k].includes(v), `${lang}: ${k} keeps ${v}`);
    }
  }
  const de = JSON.parse(src('web/i18n/de.json'));
  assert.equal(de['arrange.title'], 'Anordnen');
  assert.equal(de['undock.all'], 'Alles außer dem Spiel');
  assert.equal(de['arrange.appliesTo'], 'Gilt für');
});

test('small windows: the columns give up to their narrowest for the game bar – then the band', () => {
  // DS on top of each other in 984 px with a 545 px bar: columns of 320 leave 316 px – down to 260 each still too little
  const p = playPlan({ w: 984, h: 700 }, TB, defaultPreset('ds-tb'), ALL, { stageMin: 545 });
  assert.equal(p.kind, 'band');
  // a bit more room: the columns shrink (not under COL_MIN) and the bar fits between them
  const q = playPlan({ w: 1180, h: 760 }, TB, defaultPreset('ds-tb'), ALL, { stageMin: 600 });
  assert.equal(q.kind, 'cols');
  assert.ok(q.left >= COL_MIN && q.left < 300, `${q.left}`);
  assert.ok(1180 - 2 * q.pad - q.left - q.right - 2 * GAP >= 600);
});

test('partner frames go over as their planes – checked – and only while a window that shows them is visible', () => {
  const data = new ArrayBuffer(256 * 384 * 3 / 2);
  const ok = { type: 'raw', slot: 'p2', data, format: 'I420', codedWidth: 256, codedHeight: 384, w: 256, h: 384, at: 7,
    layout: [{ offset: 0, stride: 256 }, { offset: 98304, stride: 128 }, { offset: 122880, stride: 128 }] };
  assert.deepEqual(cleanRelayMessage(ok), { ...ok, layout: ok.layout });
  for (const bad of [{ format: 'MJPG' }, { codedWidth: 0 }, { w: 5000 }, { data: 'x' }, { layout: [{ offset: -1, stride: 2 }] }, { layout: 'x' }, { slot: 'p7' }]) {
    assert.equal(cleanRelayMessage({ ...ok, ...bad }), null, JSON.stringify(bad));
  }
  assert.ok(RAW_FORMATS.includes('NV12') && RAW_FORMATS.includes('RGBA'));
  // what a window says: it is there and visible, hidden, gone
  assert.deepEqual(cleanReceiverMessage({ type: 'hello', id: 'wab12cd34', visible: true }), { type: 'hello', id: 'wab12cd34', visible: true });
  assert.deepEqual(cleanReceiverMessage({ type: 'vis', id: 'wab12cd34', visible: false }), { type: 'vis', id: 'wab12cd34', visible: false });
  assert.deepEqual(cleanReceiverMessage({ type: 'bye', id: 'wab12cd34' }), { type: 'bye', id: 'wab12cd34' });
  for (const bad of [null, { type: 'hello' }, { type: 'hello', id: '../x' }, { type: 'frame', id: 'wab' }]) assert.equal(cleanReceiverMessage(bad), null);
  const relay = src('web/views/partnerrelay.mjs');
  assert.match(relay, /const layout = await frame\.copyTo\(data\);/, 'the planes as they are – no encoding on the way');
  assert.match(relay, /const want = watchingRef\.current && stream;/, 'no pump while no window that shows partners is visible');
  assert.match(relay, /new window\.MediaStreamTrackGenerator\(\{ kind: 'video' \}\)/, 'the window plays them as a stream again');
  assert.match(relay, /document\.addEventListener\?\.\('visibilitychange', onVis\)/);
});

test('play view CSS: no margin that only one layout kind gets (it would flip columns ↔ band every frame)', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../web/playdock.css', import.meta.url), 'utf8');
  // the play area's width picks the kind (lib/playlayout.mjs playPlan) – padding on .session.full must not depend on it
  const bad = css.split('}').filter((r) => /\.session\.full\.zl-(cols|band)[^{]*\{[^}]*padding/.test(r + '}'));
  assert.deepEqual(bad, []);
});
