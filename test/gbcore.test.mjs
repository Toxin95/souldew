// The browser player's Game Boy on mGBA (3.0.2; Gambatte until 3.0.1 – GPL-2.0-only, can't share a program with the
// GPL-3.0 RetroArch inside every EmulatorJS core): the model per cartridge, the cartridge clock in the battery save
// (web/lib/gbclock.mjs, web/player.html), Gambatte's clock carried over once, and Gambatte's save states – kept, never
// offered to mGBA. Checked live as well (Red, Blue, Gold, Silver, Crystal through scripts/rom-matrix.mjs --live; Crystal's
// clock from a Gambatte session and from a save's footer on the title screen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, existsSync, readFileSync, utimesSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerHooks } from 'node:module';
import * as C from '../web/lib/gbclock.mjs';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '/vendor/htm-preact.mjs') return next(ROOT + 'node_modules/htm/preact/standalone.module.js', ctx);
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const S = await import('../server/lib/statefiles.mjs');

const regsOf = (f) => Array.from({ length: 5 }, (_, i) => new DataView(f.buffer, f.byteOffset).getUint32(i * 4, true));
const latchedOf = (f) => Array.from({ length: 5 }, (_, i) => new DataView(f.buffer, f.byteOffset).getUint32(20 + i * 4, true));
const timeOf = (f) => Number(new DataView(f.buffer, f.byteOffset).getBigUint64(40, true));
const header = (cgb, type) => {
  const h = new Uint8Array(0x150);
  h[0x143] = cgb;
  h[0x147] = type;
  return h;
};

test('Game Boy model: a Game Boy Color for its games (Gold/Silver/Crystal/Yellow), the original Game Boy for Red/Blue', () => {
  assert.equal(C.gbModel(header(0xc0, 0x10)), 'Game Boy Color'); // Crystal: GBC only
  assert.equal(C.gbModel(header(0x80, 0x10)), 'Game Boy Color'); // Gold/Silver: GBC + GB
  assert.equal(C.gbModel(header(0x80, 0x1b)), 'Game Boy Color'); // Yellow
  assert.equal(C.gbModel(header(0x00, 0x13)), 'Game Boy'); // Red/Blue (no Super Game Boy look, no frame)
  assert.equal(C.gbModel(null), 'Autodetect', 'header not read: mGBA decides');
  assert.equal(C.gbModel(new Uint8Array(0x100)), 'Autodetect');
});

test('clock cartridges: MBC3 with the timer (Gold, Silver, Crystal) – not Red/Blue/Yellow', () => {
  assert.equal(C.hasClock(header(0x80, 0x10)), true);
  assert.equal(C.hasClock(header(0x80, 0x0f)), true);
  assert.equal(C.hasClock(header(0x00, 0x13)), false); // MBC3+RAM+BATTERY (Red/Blue)
  assert.equal(C.hasClock(header(0x80, 0x1b)), false); // MBC5 (Yellow)
  assert.equal(C.hasClock(null), false);
});

test('battery save: the 48-byte clock footer comes off before the core and goes back on after – the same bytes', () => {
  const sram = new Uint8Array(32768).map((_, i) => i * 7);
  const clock = C.clockRecord([6, 5, 4, 3, 0], 1796000000);
  const save = C.withClock(sram, clock);
  assert.equal(save.length, 32816);
  const { sram: s2, clock: c2 } = C.splitClock(save);
  assert.deepEqual(s2, sram);
  assert.deepEqual(c2, clock);
  assert.deepEqual(regsOf(c2), [6, 5, 4, 3, 0]);
  assert.deepEqual(latchedOf(c2), [6, 5, 4, 3, 0], 'mGBA starts the clock from the latched registers – the same');
  assert.equal(timeOf(c2), 1796000000);
  // no footer, or not a clock: the save as it is
  assert.deepEqual(C.splitClock(sram), { sram, clock: null });
  const junk = new Uint8Array(32816).fill(0xff);
  assert.equal(C.splitClock(junk).clock, null, 'an erased tail is no clock');
  assert.equal(C.splitClock(junk).sram.length, 32768);
  assert.equal(C.withClock(sram, new Uint8Array(48).fill(0xff)), sram, 'never a 0xFF footer onto the save');
  assert.equal(C.withClock(sram, null), sram);
  assert.equal(C.splitClock(null).clock, null);
});

test('saneClock: registers in range and a time after 1997', () => {
  assert.equal(C.saneClock(C.clockRecord([59, 59, 23, 255, 0xc1], 1796000000)), true);
  assert.equal(C.saneClock(C.clockRecord([60, 0, 0, 0, 0], 1796000000)), false);
  assert.equal(C.saneClock(C.clockRecord([0, 0, 24, 0, 0], 1796000000)), false);
  assert.equal(C.saneClock(C.clockRecord([0, 0, 0, 0, 0], 0)), false);
  assert.equal(C.saneClock(new Uint8Array(47)), false);
  assert.equal(C.saneClock(null), false);
});

test('fresh clock: day 0, 0:00:00 from now – for a clock cartridge whose save came without one', () => {
  const f = C.freshClock(1796000000.7);
  assert.deepEqual(regsOf(f), [0, 0, 0, 0, 0]);
  assert.equal(timeOf(f), 1796000000);
  assert.equal(C.saneClock(f), true);
});

test("Gambatte's clock (its .rtc: when the clock read 0) becomes the footer – the same time on mGBA", () => {
  const now = 1796061038;
  const base = now - (3 * 86400 + 4 * 3600 + 5 * 60 + 6);
  const u64 = new Uint8Array(8);
  new DataView(u64.buffer).setBigUint64(0, BigInt(base), true);
  const f = C.gambatteClock(u64, now);
  assert.deepEqual(regsOf(f), [6, 5, 4, 3, 0]);
  assert.equal(timeOf(f), now);
  // older builds: a 32-bit time
  const u32 = new Uint8Array(4);
  new DataView(u32.buffer).setUint32(0, base, true);
  assert.deepEqual(regsOf(C.gambatteClock(u32, now)), [6, 5, 4, 3, 0]);
  // 300 days: the 9th day bit
  new DataView(u64.buffer).setBigUint64(0, BigInt(now - 300 * 86400), true);
  assert.deepEqual(regsOf(C.gambatteClock(u64, now)), [0, 0, 0, 300 & 0xff, 1]);
  // 600 days: past the counter's 511 – the carry, as Gambatte's latch counts it
  new DataView(u64.buffer).setBigUint64(0, BigInt(now - 600 * 86400), true);
  assert.deepEqual(regsOf(C.gambatteClock(u64, now)), [0, 0, 0, (600 - 511) & 0xff, 0x80]);
  // measured: Gambatte set its clock 23 s before mGBA started (scripts/rom-matrix live probe) → 0:00:23
  assert.deepEqual(regsOf(C.gambatteClock(Uint8Array.from([62, 183, 13, 107, 0, 0, 0, 0]), 0x6b0db73e + 23)), [23, 0, 0, 0, 0]);
  // not a Gambatte clock
  assert.equal(C.gambatteClock(new Uint8Array(8), now), null, 'never set (0): a fresh clock instead');
  assert.equal(C.gambatteClock(new Uint8Array(5), now), null);
  assert.equal(C.gambatteClock(null, now), null);
});

test('clockRegs: seconds after 0 as the five registers', () => {
  assert.deepEqual(C.clockRegs(0), [0, 0, 0, 0, 0]);
  assert.deepEqual(C.clockRegs(-5), [0, 0, 0, 0, 0]);
  assert.deepEqual(C.clockRegs(86399), [59, 59, 23, 0, 0]);
  assert.deepEqual(C.clockRegs(256 * 86400 + 61), [1, 1, 0, 0, 1]);
});

// ---- Gambatte's save states (the browser emulator until 3.0.1) ------------------------------------------------------
const KEY = 'fedcba9876543210';
const rastate = (data) => {
  const hdr = Buffer.alloc(16);
  hdr.write('RASTATE\x01MEM ', 0, 'latin1');
  hdr.writeUInt32LE(data.length, 12);
  return Buffer.concat([hdr, data]);
};
// Gambatte's format: version 0, 1; snapshot size 0; tagged sections ("label\0" + 24-bit size + data)
const gambatte = () => rastate(Buffer.concat([Buffer.from([0, 1, 0, 0, 0]), Buffer.from('a\0'), Buffer.from([0, 0, 1, 1]), Buffer.alloc(40000), Buffer.from('wram\0'), Buffer.from([0, 0x80, 0]), Buffer.alloc(0x8000)]));
// mGBA's Game Boy state: magic 0x00400000 + version
const mgbaGb = () => rastate(Buffer.concat([Buffer.from([3, 0, 0x40, 0]), Buffer.alloc(0x10000)]));
function state(dir, slot, core, at, bytes) {
  for (const [ext, b] of [['state', bytes], ['jpg', 'jpg'], ['json', JSON.stringify(core == null ? { party: [] } : { core, party: [] })]]) {
    const p = S.statePath(dir, KEY, slot, ext);
    writeFileSync(p, b);
    utimesSync(p, at / 1000, at / 1000);
  }
}

test("gambatteState: tells the browser emulator's Gambatte states from mGBA's, melonDS's and raw ones", () => {
  assert.equal(S.gambatteState(gambatte()), true);
  assert.equal(S.gambatteState(mgbaGb()), false);
  assert.equal(S.gambatteState(rastate(Buffer.concat([Buffer.from('MELN'), Buffer.alloc(100)]))), false);
  assert.equal(S.gambatteState(Buffer.from([0, 1, 0, 0, 0, ...Buffer.from('wram\0'), ...Buffer.alloc(100)])), false, 'no RetroArch container');
  assert.equal(S.gambatteState(null), false);
});

test('states: the browser Gambatte\'s "where you left off" becomes a backup on the first mGBA game, never replaced', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-gbcore-'));
  try {
    const t = Date.now() - 3600e3;
    // 3.0.1 left a backup and "where you left off" a minute apart – both Gambatte, without a core id ('' or none)
    state(dir, 98, '', t, gambatte());
    state(dir, 99, null, t + 60e3, gambatte());
    S.rotateAutoState(dir, KEY);
    assert.ok(!existsSync(S.statePath(dir, KEY, 99, 'state')), 'slot 99 is free for the first mGBA state');
    assert.ok(S.gambatteState(readFileSync(S.statePath(dir, KEY, 98, 'state'))), 'the newest Gambatte state is backup 1');
    assert.equal(readFileSync(S.statePath(dir, KEY, 97, 'state')).length, gambatte().length, 'the older one moved on');
    // three more mGBA "where you left off" later: the Gambatte states fall off the end into the kept folder, not lost
    for (let i = 0; i < 3; i++) {
      state(dir, 99, 'mgba-gb', t + (i + 2) * 3600e3, mgbaGb());
      S.rotateAutoState(dir, KEY);
    }
    const kept = readdirSync(join(dir, S.KEPT_DIR)).filter((f) => f.endsWith('.state'));
    assert.equal(kept.length, 2, 'both Gambatte states kept');
    for (const f of kept) assert.ok(S.gambatteState(readFileSync(join(dir, S.KEPT_DIR, f))));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('states: a GBA or DS state without a core id rotates as before (it is no Gambatte state)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-gbcore-'));
  try {
    const t = Date.now() - 3600e3;
    state(dir, 98, '', t, rastate(Buffer.concat([Buffer.from([0, 0, 0, 1]), Buffer.alloc(1000)])));
    state(dir, 99, '', t + 60e3, rastate(Buffer.concat([Buffer.from([0, 0, 0, 1]), Buffer.alloc(1000)])));
    S.rotateAutoState(dir, KEY);
    assert.ok(existsSync(S.statePath(dir, KEY, 99, 'state')), 'a minute after the backup: replaced in place, as always');
    assert.ok(!existsSync(join(dir, S.KEPT_DIR)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the play view: a Game Boy state without a core id is the previous Game Boy emulator\'s – not offered to mGBA', async () => {
  let V;
  try {
    V = await import('../web/views/savestates.mjs');
  } catch (e) {
    return assert.fail(`savestates.mjs not importable here: ${e.message}`);
  }
  const old = V.otherCoreText('', V.BROWSER_GB_CORE);
  assert.match(old, /previous Game Boy emulator/);
  assert.equal(V.otherCoreText(undefined, V.BROWSER_GB_CORE), old);
  assert.equal(V.otherCoreText('gambatte-native', V.BROWSER_GB_CORE), old);
  assert.equal(V.otherCoreText(V.BROWSER_GB_CORE, V.BROWSER_GB_CORE), null, "mGBA's own states load");
  assert.match(V.otherCoreText('sameboy-native', V.BROWSER_GB_CORE), /fast player didn’t start/, 'a fast-player state while the browser emulator runs (ticket #64)');
  assert.match(V.otherCoreText('melonds-native', ''), /in-game save is fine/, 'DS/GBA in the browser emulator: the fast player’s state');
  assert.match(V.otherCoreText('melonds-native', 'mgba-native'), /another emulator core/);
  assert.equal(V.otherCoreText('', ''), null, 'GBA/DS in the browser emulator: unchanged');
  assert.match(V.otherCoreText(V.BROWSER_GB_CORE, 'sameboy-native'), /another emulator core/);
});

test('player.html: Game Boy games on mGBA, with the model, the clock and the old core\'s files kept', () => {
  const page = readFileSync(new URL('../web/player.html', import.meta.url), 'utf8');
  assert.match(page, /const CORE = \{ nds: 'melonds', gba: 'mgba', gbc: 'mgba', gb: 'mgba' \}/);
  assert.match(page, /mgba_sgb_borders: 'OFF'/);
  assert.match(page, /mgba_gb_model = lib\.gbModel\(header\)/);
  assert.match(page, /gambatteClock\(readFile\(gm, `\/data\/saves\/\$\{SAVE_DIRS\.gambatte\}\/\$\{romBase\}\.rtc`\)/);
  assert.ok(!/unlink\([^)]*Gambatte/.test(page), "Gambatte's files are never removed");
});

test('no Gambatte in the app any more: its core files, license text and notice entry are gone', () => {
  const vendor = new URL('../web/vendor/emulatorjs/', import.meta.url);
  for (const sub of ['cores/', 'cores/reports/', 'licenses/']) {
    assert.deepEqual(readdirSync(new URL(sub, vendor)).filter((f) => /gambatte/i.test(f)), [], sub);
  }
  assert.ok(existsSync(new URL('cores/mgba-legacy-wasm.data', vendor)), 'mGBA (it loads the -legacy build) stays');
  assert.doesNotMatch(readFileSync(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8'), /Gambatte/);
});
