// Shared World's self-check (docs/MULTIPLAYER.md › 9, "Never a wrong picture"): before a table of RAM addresses is
// trusted for a ROM it wasn't verified with – the DS games (always), a Game Boy game in another language or a hack, a
// GBA hack on an expanded engine, a randomized or otherwise changed ROM – souldew checks that what it reads agrees with
// itself: two structures of the game that must say the same thing when the addresses are right, and almost never do
// by chance when they're wrong. Partners are drawn (and you are sent to them) only once the check passed a few times
// in a row; when it fails the switch says "unsure" instead of drawing garbage.
//
//   DS (Gen 4):  NitroSystem's NNS_G3dGlb carries its magic word (0x17101610); the field's Location (FieldSystem) names
//                the map the save data in RAM names; the player's MapObject stands on the tile the save data says.
//   GBA (Gen 3): the player's object event stands where SaveBlock1.pos says (+7, the map offset), inside the map's
//                layout (gBackupMapLayout's size).
//   GB (Gen 1/2): the player's tile inside the map's size; Gen 1: the player's sprite at the screen's centre ($3C/$40,
//                pokered ResetPlayerSpriteData) with picture 1; Gen 2: wPlayerStruct's map position = wX/YCoord + 4
//                (pokecrystal RefreshPlayerCoords).
// This module has no browser in it (tests: test/worldcheck.test.mjs).
import { readCamera, readPlayer, readMapView, TILE } from './world.mjs';
import { gbReadCamera } from './worldgb.mjs';
import { dsPointers, dsReadFrame, DS_TILE } from './worldds.mjs';

const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const ok = (b, n) => !!b && b.length >= n;

/** NitroSystem's G3D global state begins with this word once the 3D engine is set up (nnsys/g3d/glbstate.h). */
export const G3D_MAGIC = 0x17101610;

/**
 * The verdict over a stream of samples (true: agrees, false: doesn't, null: nothing to compare right now – a menu, a
 * step under way, the title screen). 'checking' until `need` passes in a row ('ok') or `fails` failures in a row
 * ('unsafe'). Once ok it stays ok through short failures (a warp's few frames) – only `drop` failures in a row take it
 * back to 'unsafe'; from 'unsafe', `need` passes in a row make it ok again. `trusted`: a table verified with this very
 * ROM – ok from the start, never checked.
 */
export class Trust {
  constructor({ need = 3, fails = 4, drop = 20, trusted = false } = {}) {
    Object.assign(this, { need, fails, drop });
    this.trusted = !!trusted;
    this.state = trusted ? 'ok' : 'checking';
    this.pass = 0;
    this.fail = 0;
    this.samples = { pass: 0, fail: 0 }; // (diagnostics)
    this.last = null;
  }
  get ok() {
    return this.state === 'ok';
  }
  /** One sample; returns true when the state changed. */
  feed(v, why = null) {
    if (this.trusted || v === null || v === undefined) return false;
    const before = this.state;
    this.last = v ? null : why || 'mismatch';
    if (v) {
      this.samples.pass++;
      this.pass++;
      this.fail = 0;
      if (this.pass >= this.need) this.state = 'ok';
    } else {
      this.samples.fail++;
      this.fail++;
      this.pass = 0;
      if (this.state === 'ok' ? this.fail >= this.drop : this.fail >= this.fails) this.state = 'unsafe';
    }
    return this.state !== before;
  }
  /** What the play view shows: null (fine), 'checking' or 'unsafe'. */
  get why() {
    return this.state === 'ok' ? null : this.state;
  }
}

/**
 * The DS check from one consistent reading of the RAM mirror: true, false or null. `saveLoc`: the save data's current
 * location { map, x, z } (shared/live/location.mjs gen4SaveLocation), null while it isn't found.
 */
export function dsCheck(t, read, saveLoc) {
  const g = read(t.glb, 4);
  if (!ok(g, 4)) return null;
  const ptr = dsPointers(t, read);
  const r = ptr ? dsReadFrame(t, read, ptr) : null;
  // (only on the field: the title screen, a battle's or a menu's own program have no Location to compare – and before
  // the field runs the 3D engine may not be set up yet: its magic word counts from there on)
  if (!r?.field || !r.running || !r.parent || r.child || !saveLoc) return null;
  if (u32(g, 0) !== G3D_MAGIC) return false;
  if ((r.map >>> 0) !== (saveLoc.map >>> 0)) return false;
  const p = r.player;
  if (p.facing < 0 || p.facing > 3) return false;
  // standing on a tile's centre: the MapObject's grid tile is the save's – while walking only the map counts
  if (p.x !== p.tx * DS_TILE + DS_TILE / 2 || p.z !== p.tz * DS_TILE + DS_TILE / 2) return null;
  return p.tx === saveLoc.x && p.tz === saveLoc.z;
}

/** The GBA check: true, false or null (not on the overworld, a step under way, a fade, a menu). */
export function gbaCheck(t, read) {
  const cam = readCamera(t, read);
  if (!cam || cam.battle || cam.locked || cam.fade || cam.replay || cam.help || cam.field === false) return null;
  // (standing: the camera's sub-tile offset is 0 – mid-step the object and the camera count the new tile at different frames)
  if (cam.cx !== cam.tx * TILE || cam.cy !== cam.ty * TILE) return null;
  const p = readPlayer(t, read, cam);
  if (!p) return false; // (no active player object where the table says)
  if (p.tx !== cam.tx || p.ty !== cam.ty) return false;
  if (t.mapHeader && t.backupMap) {
    const view = readMapView(t, read);
    if (!view) return false;
    if (cam.tx < 0 || cam.ty < 0 || cam.tx >= view.w - 15 || cam.ty >= view.h - 14) return false;
  }
  return true;
}

/** The Game Boy check (Gen 1/2): true, false or null. */
export function gbCheck(t, read) {
  const cam = gbReadCamera(t, read);
  if (!cam || cam.battle || cam.locked) return null;
  if (cam.cx !== cam.tx * TILE || cam.cy !== cam.ty * TILE) return null; // (mid-step)
  const r = t.ram;
  const size = read(r.mapHeight, 2); // height, width in blocks (two tiles each)
  if (!ok(size, 2) || !size[0] || !size[1] || size[0] > 64 || size[1] > 64) return false;
  if (cam.tx < 0 || cam.ty < 0 || cam.tx >= size[1] * 2 || cam.ty >= size[0] * 2) return false;
  if (t.gen === 1) {
    const s1 = read(r.sprite1, 16);
    if (!ok(s1, 16)) return null;
    return s1[0] === 1 && s1[4] === 0x3c && s1[6] === 0x40;
  }
  const o = read(r.playerStruct, 0x28);
  if (!ok(o, 0x28)) return null;
  return o[0x10] === ((cam.tx + 4) & 0xff) && o[0x11] === ((cam.ty + 4) & 0xff);
}

/**
 * Is this ROM one the table was verified with? The world table's `verified` list of CRC32s (the dumps tested end to
 * end, shared/data/addresses.json › world.verified). Not on the list – another language with the same header, a
 * randomized or patched copy, a hack with the base game's header or a moved WRAM (`shifted`) – it is checked first.
 */
export function romVerified(world, crc, { shifted = false } = {}) {
  if (shifted) return false;
  const list = world?.verified;
  if (!Array.isArray(list)) return false;
  return list.map((c) => String(c).toUpperCase()).includes(String(crc || '').toUpperCase());
}
