// What the built-in 3DS player (web/lib/ctrplayer.mjs) sends to its host as one INPUT: the joypad bits and the Circle
// Pad. Pure, so the half tilt can be tested without a game.
//
// The Circle Pad's way to the game: the page sends lx / ly as int16 (-0x7fff…0x7fff, native/ctr-host/ctrhost.c
// input.lx / ly), Azahar's libretro core divides by INT16_MAX (citra_libretro/input/input_factory.cpp LibRetroAxis – no
// dead zone on the Circle Pad, the core option's dead zone is only for the mouse) and the HID service multiplies by its
// calibrated limit 0x9A = 154 (core/hle/service/hid/hid.cpp MAX_CIRCLEPAD_POS); past a radius of 40 the game also sees
// the Circle Pad's direction bits. Keys only know "pressed": full tilt. Some games walk slower on a light tilt – Omega
// Ruby / Alpha Sapphire sneak (DexNav) only below about half – so a held key caps the Circle Pad at CTR_SNEAK_TILT.

/** libretro joypad bits (the numbers EmulatorJS uses, lib/controls.mjs BUTTONS.ejs) – plus ZL 12, ZR 13. */
export const CTR_BIT = { b: 0, y: 1, select: 2, start: 3, up: 4, down: 5, left: 6, right: 7, a: 8, x: 9, l: 10, r: 11, zl: 12, zr: 13 };
const DIRS = (1 << CTR_BIT.up) | (1 << CTR_BIT.down) | (1 << CTR_BIT.left) | (1 << CTR_BIT.right);
const FULL = 0x7fff;

/**
 * How far the Circle Pad goes while the half-tilt key is held, 0…1 of full tilt. 0.4 = 62 of 154 in the game: below the
 * point where Omega Ruby / Alpha Sapphire walk normally (about half), clearly above where the character doesn't move at
 * all (about a third, and the HID's own direction threshold of 40 ≈ 26 %) – the window players of other emulators settle
 * on (Citra's "circle pad modifier" at 40 %). On a diagonal the whole tilt is capped, not each axis (0.4 on both axes
 * would be 0.57 – a normal walk again).
 */
export const CTR_SNEAK_TILT = 0.4;

/**
 * Sun / Moon and Ultra Sun / Ultra Moon don't start walking at 40 % (GH #112: the character stands still, stick and key
 * alike) – they walk slower the less the Circle Pad is tilted, from further out. 0.6 = 92 of 154: past where they start
 * to walk (Citra's 50 % circle pad modifier is the usual setting there), still below full tilt. Other games: CTR_SNEAK_TILT.
 * `gen`: the running game's generation (shared/data/addresses.json), null before the host says which game runs.
 */
export const CTR_SLOW_TILT_GEN7 = 0.6;
export const slowTilt = (gen = null) => (gen === 7 ? CTR_SLOW_TILT_GEN7 : CTR_SNEAK_TILT);

const dirStick = (bits) => [
  (bits & (1 << CTR_BIT.right) ? FULL : 0) - (bits & (1 << CTR_BIT.left) ? FULL : 0),
  (bits & (1 << CTR_BIT.down) ? FULL : 0) - (bits & (1 << CTR_BIT.up) ? FULL : 0),
];

/** (x, y) with its length capped at `max` (int16 units), rounded – a light tilt below it stays as it is. */
export function capStick(x, y, max) {
  const len = Math.hypot(x, y);
  if (len <= max || !len) return [Math.round(x), Math.round(y)];
  return [Math.round((x / len) * max), Math.round((y / len) * max)];
}

/**
 * Do the keyboard's D-pad keys tilt the Circle Pad as well (ticket #69)? Sun / Moon and Ultra Sun / Ultra Moon walk
 * with the Circle Pad only (the D-pad scrolls menus): yes. X / Y and Omega Ruby / Alpha Sapphire walk with the D-pad –
 * the Circle Pad runs and, in X / Y, roller-skates –: no, the D-pad only. A game not known yet (before the host says
 * which one runs): yes, as before. Once the player gave the Circle Pad keys of its own (Settings › Controls), never.
 * `gen`: the running game's generation (shared/data/addresses.json), `stickKeys`: the Circle Pad has keys of its own.
 */
export const dpadTilts = ({ gen = null, stickKeys = false } = {}) => !stickKeys && gen !== 6;

/**
 * One INPUT: { buttons, lx, ly }. keys: the keyboard's joypad bits, pad: the controller's; stick: the keyboard's Circle
 * Pad keys (as direction bits – never a joypad button); lx / ly: the controller's left stick, stickX / stickY: what a
 * test set (int16 each). The Circle Pad keys tilt it – full tilt – and the D-pad keys as well where `dpad` (dpadTilts
 * above: Sun / Moon walk with the Circle Pad only), unless a stick does.
 * slow (the half-tilt key held, keyboard or controller): the Circle Pad goes at most `tilt` (slowTilt: 40 %, Gen 7 60 %), and the direction
 * buttons move only the Circle Pad – not the D-pad as well (Omega Ruby / Alpha Sapphire never sneak while the D-pad is
 * held) – so a controller's D-pad sneaks too. A stick that is tilted keeps the lead.
 */
export function ctrInput({ keys = 0, pad = 0, stick = 0, lx = 0, ly = 0, stickX = 0, stickY = 0, slow = false, dpad = true, tilt = CTR_SNEAK_TILT } = {}) {
  const buttons = (keys | pad) >>> 0;
  if (!slow) {
    const [kx, ky] = dirStick((stick & DIRS) | (dpad ? keys : 0));
    return { buttons, lx: lx || stickX || kx, ly: ly || stickY || ky };
  }
  const [x, y] = lx || ly ? [lx, ly] : stickX || stickY ? [stickX, stickY] : dirStick(keys | pad | (stick & DIRS));
  const [sx, sy] = capStick(x, y, tilt * FULL);
  return { buttons: (buttons & ~DIRS) >>> 0, lx: sx, ly: sy };
}
