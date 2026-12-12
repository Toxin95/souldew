// Ticket #69 (27.11.): "no way to walk with the D-pad in X/Y on the keyboard". The 3DS player sent the direction keys as
// the D-pad AND as a fully tilted Circle Pad (made for Sun / Moon, which walk with the Circle Pad only) – in X / Y and
// Omega Ruby / Alpha Sapphire the Circle Pad runs / roller-skates, so the keyboard could never just walk. Now the D-pad
// keys tilt the Circle Pad only where the game walks with it, and the Circle Pad can have keys of its own (Settings ›
// Controls, 3DS): none by default; with them the D-pad keys are only the D-pad in every game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CTR_BIT, ctrInput, dpadTilts } from '../shared/ctrinput.mjs';
import { BUTTONS, STICK_BUTTONS, PRESETS, tableLayout, presetMap, activePreset, resolve, resolveHotkeys, keyButtons, ejsControls, assignKey, padMap, bindingTable } from '../web/lib/controls.mjs';

const QWERTY = tableLayout('qwerty');
const bit = (...names) => names.reduce((m, n) => m | (1 << CTR_BIT[n]), 0);
const FULL = 0x7fff;
const TILT = Math.round(0.4 * FULL);
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the D-pad keys tilt the Circle Pad in Sun / Moon (and an unknown game) – in X / Y and Omega Ruby / Alpha Sapphire only the D-pad', () => {
  assert.equal(dpadTilts({ gen: 7 }), true, 'Sun / Moon, Ultra Sun / Ultra Moon: as before');
  assert.equal(dpadTilts({ gen: 6 }), false, 'X / Y, Omega Ruby / Alpha Sapphire: D-pad only');
  assert.equal(dpadTilts({}), true, 'not known yet: as before');
  assert.equal(dpadTilts({ gen: 7, stickKeys: true }), false, 'the Circle Pad has keys of its own: never');
  // what goes to the game
  assert.deepEqual(ctrInput({ keys: bit('up') }), { buttons: bit('up'), lx: 0, ly: -FULL }, 'Gen 7: both, as before');
  assert.deepEqual(ctrInput({ keys: bit('up'), dpad: false }), { buttons: bit('up'), lx: 0, ly: 0 }, 'Gen 6: walks with the D-pad');
  assert.deepEqual(ctrInput({ keys: bit('a', 'right'), dpad: false }), { buttons: bit('a', 'right'), lx: 0, ly: 0 });
  // the Circle Pad keys: the Circle Pad only, never a joypad bit
  assert.deepEqual(ctrInput({ stick: bit('left'), dpad: false }), { buttons: 0, lx: -FULL, ly: 0 });
  assert.deepEqual(ctrInput({ keys: bit('up'), stick: bit('right'), dpad: false }), { buttons: bit('up'), lx: FULL, ly: 0 }, 'both at once: each its own');
  assert.deepEqual(ctrInput({ stick: bit('a') | bit('down'), dpad: false }), { buttons: 0, lx: 0, ly: FULL }, '(only directions count)');
  // a controller's stick still leads, its D-pad stays the D-pad
  assert.deepEqual(ctrInput({ stick: bit('left'), lx: 5000, ly: 0, dpad: false }), { buttons: 0, lx: 5000, ly: 0 });
  assert.deepEqual(ctrInput({ pad: bit('left'), dpad: false }), { buttons: bit('left'), lx: 0, ly: 0 });
});

test('the half tilt still sneaks in Omega Ruby / Alpha Sapphire with the D-pad keys – and with the Circle Pad keys', () => {
  assert.deepEqual(ctrInput({ keys: bit('right'), dpad: false, slow: true }), { buttons: 0, lx: TILT, ly: 0 }, 'D-pad key + half tilt: the Circle Pad at 40 %');
  assert.deepEqual(ctrInput({ stick: bit('right'), dpad: false, slow: true }), { buttons: 0, lx: TILT, ly: 0 });
  assert.deepEqual(ctrInput({ pad: bit('down', 'b'), dpad: false, slow: true }), { buttons: bit('b'), lx: 0, ly: TILT });
});

test('Settings › Controls: the Circle Pad keys are 3DS only, no joypad button, no key by default or in a preset', () => {
  assert.deepEqual(STICK_BUTTONS.map((b) => b.id), ['stickUp', 'stickDown', 'stickLeft', 'stickRight']);
  assert.deepEqual(STICK_BUTTONS.map((b) => b.stick), ['up', 'down', 'left', 'right']);
  for (const b of STICK_BUTTONS) {
    assert.deepEqual(b.systems, ['3ds']);
    assert.equal(resolve(null, QWERTY)[b.id], null, `${b.id}: no key`);
    for (const p of PRESETS) assert.equal(presetMap(p.id, QWERTY)[b.id], null);
  }
  // the GB / GBA / DS players, EmulatorJS and the controller never see them
  assert.equal(BUTTONS.filter((b) => Number.isInteger(b.ejs)).length, 12);
  assert.equal(Object.keys(ejsControls(null, QWERTY)[0]).length, 12);
  assert.ok(!Object.values(keyButtons(null, QWERTY)).some((b) => /^stick/.test(b)));
  assert.ok(!Object.keys(padMap(null)).some((b) => /^stick/.test(b)), 'a controller has its stick');
});

test('existing players\' keys keep working: saved mappings, presets and shortcuts are as they were', () => {
  for (const p of PRESETS) {
    // every button stored as before (a preset picked or a key changed) – without the new ones
    const old = Object.fromEntries(Object.entries(presetMap(p.id, QWERTY)).filter(([k]) => !/^stick/.test(k)));
    assert.equal(activePreset(old, QWERTY), p.id, `${p.id}: still that preset, not "Custom"`);
    const m = resolve(old, QWERTY);
    for (const id of ['up', 'down', 'left', 'right', 'a', 'sneak']) assert.deepEqual(m[id], presetMap(p.id, QWERTY)[id], `${p.id}: ${id}`);
    for (const b of STICK_BUTTONS) assert.equal(m[b.id], null);
    for (const mac of [true, false]) assert.deepEqual(resolveHotkeys(old, QWERTY, mac), resolveHotkeys(null, QWERTY, mac));
  }
  // a custom mapping from 3.0.1
  const custom = { ...presetMap('arrows', QWERTY), up: { keyCode: 73, key: 'i', code: 'KeyI' } };
  delete custom.stickUp;
  assert.equal(resolve(custom, QWERTY).up.keyCode, 73);
  assert.equal(activePreset(null, QWERTY), 'arrows');
});

test('Circle Pad keys go through the same conflict handling as every key (taken over, swap, undo)', () => {
  // a free key: nobody loses one; the preset becomes "Custom"
  const i = assignKey(null, 'stickUp', { keyCode: 73, key: 'i', code: 'KeyI' }, QWERTY, true);
  assert.deepEqual(i.lost, []);
  assert.equal(resolve(i.next, QWERTY).stickUp.keyCode, 73);
  assert.equal(activePreset(i.next, QWERTY), null);
  assert.deepEqual(bindingTable(i.next, QWERTY, true).stickUp.map((k) => k.keyCode), [73]);
  // the arrow key of the D-pad: the D-pad gives it up (never two actions on one key) – or the two swap
  const up = assignKey(null, 'stickUp', { keyCode: 38, key: 'ArrowUp', code: 'ArrowUp' }, QWERTY, true);
  assert.deepEqual(up.lost.map((l) => l.id), ['up']);
  assert.equal(resolve(up.next, QWERTY).up, null);
  assert.equal(up.swap, null, 'the Circle Pad had no key to give the D-pad');
  // a shortcut's key (T: turbo) – the shortcut gives way
  const tk = assignKey(null, 'stickRight', { keyCode: 84, key: 't', code: 'KeyT' }, QWERTY, true);
  assert.deepEqual(tk.lost.map((l) => l.id), ['turbo']);
  assert.deepEqual(resolveHotkeys(tk.next, QWERTY, true).turbo, []);
  // a Circle Pad key taken by a game button
  const sel = assignKey(i.next, 'select', { keyCode: 73, key: 'i', code: 'KeyI' }, QWERTY, true);
  assert.deepEqual(sel.lost.map((l) => l.id), ['stickUp']);
  assert.equal(resolve(sel.next, QWERTY).stickUp, null);
});

test('the 3DS player: Circle Pad keys from the settings, the D-pad per game (shared/data/addresses.json gen); Settings and Help show them in all five languages', () => {
  const src = read('web/lib/ctrplayer.mjs');
  assert.match(src, /import \{ CTR_BIT, ctrInput, dpadTilts, slowTilt \} from '\/shared\/ctrinput\.mjs';/);
  assert.match(src, /stickMap = Object\.fromEntries\(controls\.STICK_BUTTONS/);
  assert.match(src, /st\.gen = entry\?\.gen \?\? null;/);
  const settings = read('web/views/settings/controls.mjs');
  assert.match(settings, /BUTTONS\.filter\(\(b\) => !b\.stick\)\.map\(\(b\) => html`<tr>/, 'one row for the four, not four rows');
  assert.match(settings, /STICK_BUTTONS\.map\(\(b\) => cap\(b\.id/);
  assert.match(settings, /BUTTONS\.filter\(\(b\) => !b\.stick\)\.map\(\(b\) => row\(b\.id\)\)/, 'not on the controller');
  assert.match(read('web/views/guide.mjs'), /keys\.stick/);
  for (const lang of ['en', 'de', 'fr', 'es', 'it']) {
    const j = JSON.parse(read(`web/i18n/${lang}.json`));
    for (const k of ['ctl.stick', 'ctl.stickHint', 'ctl.stickUp', 'ctl.stickDown', 'ctl.stickLeft', 'ctl.stickRight', 'keys.stick', 'keys.stickDpad']) assert.ok(j[k] && j[k].trim(), `${lang}: ${k}`);
  }
});
