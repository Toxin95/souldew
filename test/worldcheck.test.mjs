// Shared World's self-check (shared/worldcheck.mjs, docs/MULTIPLAYER.md › 9): the verdict over samples, and each
// generation's check on a fake console – passing where the structures agree, failing where a table reads elsewhere
// (another language's RAM, a hack's), nothing to say mid-step or in a menu. The DS table of Diamond/Pearl too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Trust, dsCheck, gbaCheck, gbCheck, romVerified, G3D_MAGIC } from '../shared/worldcheck.mjs';
import { dsWorldTable, dsWatchRanges, DS_FAMILIES } from '../shared/worldds.mjs';
import { worldTable } from '../shared/world.mjs';
import { findEntry } from '../shared/live/parse.mjs';
import { gen4SaveLocation } from '../shared/live/location.mjs';
import { crc32Hex } from '../shared/checksum.mjs';

const addresses = JSON.parse(readFileSync(new URL('../shared/data/addresses.json', import.meta.url), 'utf8'));
const byId = (id) => addresses.games.find((g) => g.id === id);

function memory() {
  const m = new Map();
  const put = (addr, bytes) => [...bytes].forEach((b, i) => m.set(addr + i, b & 0xff));
  const read = (addr, len) => {
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      if (!m.has(addr + i)) return null;
      out[i] = m.get(addr + i);
    }
    return out;
  };
  const u16 = (v) => [v & 0xff, (v >> 8) & 0xff];
  const u32 = (...vs) => vs.flatMap((v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff]);
  return { put, read, u16, u32 };
}

test('the verdict: a few passes in a row trust it, a few failures in a row don’t; once trusted a warp’s blip doesn’t drop it', () => {
  const tr = new Trust();
  assert.equal(tr.state, 'checking');
  assert.equal(tr.why, 'checking');
  tr.feed(null);
  tr.feed(true);
  tr.feed(true);
  assert.equal(tr.ok, false, 'two are not enough');
  assert.equal(tr.feed(null), false, 'nothing to compare: no change, no reset');
  assert.equal(tr.feed(true), true);
  assert.equal(tr.ok, true);
  assert.equal(tr.why, null);
  for (let i = 0; i < 5; i++) tr.feed(false);
  assert.equal(tr.ok, true, 'a few failures (a map loading) keep it');
  tr.feed(true);
  for (let i = 0; i < 19; i++) tr.feed(false);
  assert.equal(tr.ok, true);
  tr.feed(false);
  assert.equal(tr.state, 'unsafe', '20 in a row: no longer trusted');
  tr.feed(true);
  tr.feed(true);
  tr.feed(true);
  assert.equal(tr.ok, true, 'and back once it agrees again');
  const bad = new Trust();
  bad.feed(true);
  for (let i = 0; i < 4; i++) bad.feed(false);
  assert.equal(bad.why, 'unsafe', 'a table that never agrees: unsure, nothing drawn');
  const v = new Trust({ trusted: true });
  assert.equal(v.ok, true);
  for (let i = 0; i < 50; i++) v.feed(false);
  assert.equal(v.ok, true, 'a ROM the table was verified with is never checked');
});

test('which ROMs are verified: the listed dumps only – not another language with the same header, not a shifted WRAM', () => {
  assert.equal(romVerified(byId('red_us').world, '9F7FDD53'), true);
  assert.equal(romVerified(byId('red_us').world, '9f7fdd53'), true);
  assert.equal(romVerified(byId('red_us').world, '89197825'), false, 'Rote Edition (German Red: the same title)');
  assert.equal(romVerified(byId('red_us').world, '9F7FDD53', { shifted: true }), false);
  assert.equal(romVerified(byId('firered_us').world, 'DD88761C'), true);
  assert.equal(romVerified(byId('firered_eu').world, '1A81EEDF'), true, 'Feuerrote');
  assert.equal(romVerified({}, 'DD88761C'), false);
  assert.equal(crc32Hex(new Uint8Array([1, 2, 3])), '55BC801D');
  for (const g of addresses.games) {
    if (!g.world || g.platform === 'nds') continue;
    assert.ok(Array.isArray(g.world.verified) && g.world.verified.length && g.world.verified.every((c) => /^[0-9A-F]{8}$/.test(c)), `${g.id}: its verified dumps`);
  }
});

// ---- the DS ------------------------------------------------------------------------------------------------------------
/** A DS game on the field: the static pointers, FieldSystem, PlayerAvatar, the player's MapObject, the save data. */
function dsGame(id, { map = 342, tx = 113, tz = 854, x = tx * 16 + 8, z = tz * 16 + 8, saveMap = map, saveX = tx, saveZ = tz, magic = G3D_MAGIC, child = 0, running = 1 } = {}) {
  const e = byId(id);
  const t = dsWorldTable(e);
  const m = memory();
  const FS = 0x0228fc74, PM = 0x02291000, PAV = 0x02292000, LOC = 0x02293000, MM = 0x02294000, OBJ = 0x02295000, SAVE = 0x02270000;
  m.put(t.glb, m.u32(magic));
  m.put(t.glb + 8, new Uint8Array(0x74));
  m.put(t.system + 0x2c, m.u32(100, 1, 0, 0));
  m.put(t.fieldSystem, m.u32(FS));
  const fs = new Uint8Array(0x80);
  fs.set(m.u32(PM), 0);
  fs.set(m.u32(LOC), t.off.location);
  fs.set(m.u32(MM), t.off.mapMatrix);
  fs.set(m.u32(PAV), t.off.playerAvatar);
  fs.set(m.u32(running), t.off.running);
  m.put(FS, fs);
  m.put(PM, m.u32(0x02299000, child));
  const pav = new Uint8Array(0x40);
  pav.set(m.u32(OBJ), t.avatar.mapObject);
  m.put(PAV, pav);
  const obj = new Uint8Array(0x80);
  obj.set(m.u32(1), 0x28); // facing south
  obj.set(m.u32(tx, 0, tz), 0x64);
  obj.set(m.u32(x * 4096, 0, z * 4096), 0x70);
  m.put(OBJ, obj);
  m.put(LOC, m.u32(map, 0, tx, tz, 1));
  m.put(MM, [30, 30, 0, 0]);
  // the save data: through the NitroSDK module params' word + 0x20 (Diamond/Pearl 0x02000B70), a named trainer in it
  const fam = /^(diamond|pearl)/.test(id) ? { params: 0x02000b70, map: 0x144c, trainer: 0x214 + 0x64 } : { params: 0x02000ba8, map: 0x1294, trainer: 0x14 + 0x68 };
  m.put(fam.params, m.u32(0x02100000));
  m.put(0x02100000 + 0x20, m.u32(SAVE));
  if (e.saveDataPtrAddr) m.put(Number(e.saveDataPtrAddr), m.u32(SAVE));
  const tr = new Uint8Array(0x1a);
  tr.set([0x2b, 0x01, 0x2c, 0x01, 0xff, 0xff], 0); // a two-letter name, 0xFFFF after it
  m.put(SAVE + fam.trainer, tr);
  m.put(SAVE + fam.map, m.u32(saveMap, 0, saveX, saveZ));
  return { t, e, read: m.read };
}

test('Diamond and Pearl have a DS table now: their own addresses (Pearl US = Diamond US), Platinum’s family', () => {
  const pe = dsWorldTable(byId('pearl_us'));
  const di = dsWorldTable(byId('diamond_us'));
  assert.deepEqual(di, { ...pe, id: 'diamond_us' });
  assert.equal(pe.fam, DS_FAMILIES.dppt, 'one family with Platinum');
  assert.equal(pe.fieldSystem, 0x021c5a08);
  assert.equal(pe.glb, 0x021ced18);
  assert.equal(pe.system, 0x021c48b8);
  assert.deepEqual(pe.off, { location: 0x1c, mapMatrix: 0x28, playerAvatar: 0x38, task: 0x10, running: 0x64, followMon: 0 });
  assert.deepEqual(pe.avatar, { mapObject: 0x2c, state: 0x18, gender: 0x1c });
  assert.deepEqual(pe.sprites.walk, ['hero', 'heroine']);
  assert.equal(pe.icons, 'poketool/icongra/poke_icon.narc');
  const r = dsWatchRanges(pe, { fs: 0x02200000, pm: 0x02201000, pav: 0x02202000, loc: 0x02203000, mm: 0x02204000, obj: 0x02205000 });
  assert.ok(r.length <= 16 && r.reduce((n, x) => n + x[1], 0) <= 512, 'within the host’s WATCH limits');
  assert.equal(findEntry(addresses, { platform: 'nds', code: 'APAE' }).id, 'pearl_us');
});

test('the DS check: the magic, the field’s map = the save’s, the player’s tile = the save’s; nothing to say off the field or mid-step', () => {
  for (const id of ['pearl_us', 'diamond_us', 'platinum_us']) {
    const g = dsGame(id);
    const loc = gen4SaveLocation(g.e, g.read);
    assert.deepEqual(loc, { map: 342, x: 113, z: 854 }, id);
    assert.equal(dsCheck(g.t, g.read, loc), true, id);
  }
  const at = (o) => {
    const g = dsGame('pearl_us', o);
    return dsCheck(g.t, g.read, gen4SaveLocation(g.e, g.read));
  };
  assert.equal(at({ magic: 0 }), false, 'NNS_G3dGlb isn’t where the table says');
  assert.equal(at({ saveMap: 411 }), false, 'the field’s Location names another map than the save data');
  assert.equal(at({ saveX: 112 }), false, 'the MapObject stands elsewhere than the save data says');
  assert.equal(at({ x: 113 * 16 + 12 }), null, 'mid-step: only the map is compared');
  assert.equal(at({ x: 113 * 16 + 12, saveMap: 1 }), false);
  assert.equal(at({ child: 0x022a0000 }), null, 'a menu screen (the party, the bag): nothing to compare');
  assert.equal(at({ running: 0 }), null, 'the field map isn’t running (loading)');
  const g = dsGame('pearl_us');
  assert.equal(dsCheck(g.t, g.read, null), null, 'the save data not found yet');
  assert.equal(dsCheck(g.t, () => null, null), null, 'no RAM yet');
});

// ---- the GBA -----------------------------------------------------------------------------------------------------------
function emerald({ x = 10, y = 7, ox = 0, objX = x, objY = y, active = 1, locked = 0, w = 20, h = 20 } = {}) {
  const t = worldTable(findEntry(addresses, { platform: 'gba', code: 'BPEE' }), 0);
  const m = memory();
  const sb1 = 0x02025000;
  m.put(t.saveBlock1Ptr, m.u32(sb1));
  m.put(sb1, [...m.u16(x), ...m.u16(y), 0, 3, 0, 0]);
  m.put(t.fieldCamera + 0x10, m.u32(ox, 0));
  m.put(t.main + 4, m.u32(t.overworldCb2));
  m.put(t.main + 0x2c, m.u16(0));
  m.put(t.paletteFade + 4, [0, 0, 0, 0]);
  m.put(t.lock, [locked]);
  m.put(t.inBattle.addr, [0]);
  m.put(t.playerAvatar, [1, 0, 0, 0, 0, 0, 0, 0]);
  const o = new Array(0x24).fill(0);
  [o[0], o[1], o[2]] = [active, 0x80, 1];
  [o[0x10], o[0x11]] = m.u16(objX + 7);
  [o[0x12], o[0x13]] = m.u16(objY + 7);
  o[0x18] = 1;
  m.put(t.objectEvents, o);
  m.put(t.mapHeader, m.u32(0x08481234));
  m.put(t.backupMap, m.u32(w + 15, h + 14, 0x02031000));
  return { t, read: m.read };
}

test('the GBA check: the player object stands on SaveBlock1’s tile inside the map – else not this table', () => {
  const ok = emerald();
  assert.equal(gbaCheck(ok.t, ok.read), true);
  const bad = emerald({ objX: 3 });
  assert.equal(gbaCheck(bad.t, bad.read), false, 'the object elsewhere: another RAM layout');
  const none = emerald({ active: 0 });
  assert.equal(gbaCheck(none.t, none.read), false, 'no active player object where the table says');
  const out = emerald({ x: 25, objX: 25 });
  assert.equal(gbaCheck(out.t, out.read), false, 'outside the map’s layout');
  const step = emerald({ ox: 5 });
  assert.equal(gbaCheck(step.t, step.read), null, 'mid-step');
  const menu = emerald({ locked: 1 });
  assert.equal(gbaCheck(menu.t, menu.read), null, 'a menu holds the player');
  assert.equal(gbaCheck(ok.t, () => null), null);
});

// ---- the Game Boy ------------------------------------------------------------------------------------------------------
function red({ x = 5, y = 6, ypx = 0x3c, xpx = 0x40, pic = 1, h = 9, w = 10, font = 0 } = {}) {
  const t = worldTable(byId('red_us'));
  const r = t.ram;
  const m = memory();
  m.put(r.curMap, [0, 0, 0, y, x]);
  m.put(r.walkCounter, [0]);
  const s1 = new Array(16).fill(0);
  [s1[0], s1[4], s1[6]] = [pic, ypx, xpx];
  m.put(r.sprite1, s1);
  m.put(r.sprite2, new Array(16).fill(0));
  m.put(r.fontLoaded, [font]);
  m.put(r.joyIgnore, [0]);
  m.put(r.statusFlags5, [0]);
  m.put(r.walkBikeSurf, [0]);
  m.put(t.inBattle.addr, [0]);
  m.put(r.mapHeight, [h, w]);
  return { t, read: m.read };
}
function crystal({ x = 47, y = 11, mx = x + 4, my = y + 4, dir = 0xff, ox = 0, h = 9, w = 30 } = {}) {
  const t = worldTable(byId('crystal_us'));
  const r = t.ram;
  const m = memory();
  m.put(r.mapGroup, [24, 3, y, x]);
  const o = new Array(0x28).fill(0);
  [o[0], o[0x10], o[0x11]] = [1, mx, my];
  m.put(r.playerStruct, o);
  m.put(r.bgMapOffsetX, [ox & 0xff, 0, 0, 0, 0, dir]);
  m.put(r.playerState, [0]);
  m.put(r.playerGender, [0]);
  m.put(r.scriptRunning, [0]);
  m.put(r.mapStatus, [2]);
  m.put(r.timeOfDayPal, [1]);
  m.put(r.landmarkSign, [0]);
  m.put(t.inBattle.addr, [0]);
  m.put(r.mapHeight, [h, w]);
  return { t, read: m.read };
}

test('the Game Boy check: Gen 1 the player’s sprite at the screen’s centre, Gen 2 wPlayerStruct’s map position – inside the map', () => {
  const r = red();
  assert.equal(gbCheck(r.t, r.read), true);
  assert.equal(gbCheck(...Object.values(red({ ypx: 0x50 }))), false, 'the sprite data isn’t the player’s: another WRAM');
  assert.equal(gbCheck(...Object.values(red({ pic: 0 }))), null, 'no player sprite yet (title): nothing to compare');
  assert.equal(gbCheck(...Object.values(red({ x: 25 }))), false, 'outside the map’s size');
  assert.equal(gbCheck(...Object.values(red({ h: 0 }))), false);
  assert.equal(gbCheck(...Object.values(red({ font: 1 }))), null, 'a text box');
  const c = crystal();
  assert.equal(gbCheck(c.t, c.read), true);
  assert.equal(gbCheck(...Object.values(crystal({ mx: 40 }))), false, 'wPlayerStruct elsewhere');
  assert.equal(gbCheck(...Object.values(crystal({ dir: 3, ox: -5 }))), null, 'mid-step');
  assert.equal(gbCheck(...Object.values(crystal({ x: 70, mx: 74 }))), false, 'outside the map');
});
