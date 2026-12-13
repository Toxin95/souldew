// The fast player (server/lib/native.mjs, native/retro-host): which tools and cores are found, the host's arguments,
// which commands a page may send, the session around the host – and, when the native part is built (npm run native),
// the real host with the real Game Boy core on a tiny ROM made here: the RAM mirror, cheats, save states, the battery
// save handed in and out, exact frame steps and a broken command stream.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

const DATA = mkdtempSync(join(tmpdir(), 'sls-native-'));
process.env.SLS_DATA_DIR = DATA;
const { NATIVE_CORES, NCMD, nativeTools, hostArgs, engineArgs, checkNativeCommands, NativeSessions, nativeSaveDir, nativeDirs, gbModel, nativeCoreId, dsMac, DS_MAC_FILE, DS_MAC_RE, clockOptions, clockText } = await import('../server/lib/native.mjs');
const { command, splitMessages } = await import('../server/lib/ctr.mjs');
test.after(() => rmSync(DATA, { recursive: true, force: true }));

const EXE = process.platform === 'win32' ? 'retrohost.exe' : 'retrohost';
const EXT = process.platform === 'win32' ? 'dll' : process.platform === 'darwin' ? 'dylib' : 'so';
const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n >>> 0);
  return b;
};

test('the tools: the host and whichever cores are there', () => {
  const files = new Set(['/t/a/' + EXE, `/t/a/melondsds_libretro.${EXT}`, `/t/a/sameboy_libretro.${EXT}`].map((f) => join(f)));
  const tl = nativeTools({ dirs: [join('/t/none'), join('/t/a')], exists: (p) => files.has(join(p)) });
  assert.equal(tl.ok, true);
  assert.equal(tl.host, join('/t/a', EXE));
  assert.equal(tl.cores.nds, join('/t/a', `melondsds_libretro.${EXT}`));
  assert.equal(tl.cores.gba, null);
  assert.equal(tl.cores.gb, tl.cores.gbc); // one core for both
  assert.deepEqual(nativeTools({ dirs: ['/t/none'], exists: () => false }), { ok: false, missing: 'host', cores: {} });
  // a host without any core plays nothing
  assert.equal(nativeTools({ dirs: ['/t/a'], exists: (p) => p.endsWith(EXE) }).ok, false);
});

test('the DS games start with this computer\'s own wireless address, not melonDS\'s default (ticket #76)', () => {
  // made once per installation, kept: two players' running games never share one (they couldn't see each other)
  assert.equal(DS_MAC_FILE.startsWith(DATA), true);
  const mac = dsMac();
  assert.match(mac, DS_MAC_RE);
  assert.notEqual(mac, '00:09:BF:11:22:33');
  assert.equal(dsMac(), mac);
  assert.equal(readFileSync(DS_MAC_FILE, 'utf8').trim(), mac);
  const file = join(DATA, 'mac-test.txt');
  assert.equal(dsMac({ file, random: () => Buffer.from([0x0a, 0xb0, 0x0c, 0xff]) }), '00:53:0A:B0:0C:FF');
  writeFileSync(file, 'not an address\n'); // (a damaged file: a new one)
  assert.equal(dsMac({ file, random: () => Buffer.from([1, 2, 3, 4]) }), '00:53:01:02:03:04');
  // the fast player's melonDS DS and the souldew engine get it; other systems don't
  const opts = (a) => Object.fromEntries(a.filter((x, i, l) => l[i - 1] === '--option').map((v) => v.split('=')));
  assert.equal(opts(hostArgs({ system: 'nds', core: 'c', rom: 'r.nds', saveDir: 's', systemDir: 'y', mac })).melonds_mac_address_mode, mac);
  assert.equal(opts(hostArgs({ system: 'gba', core: 'c', rom: 'r', saveDir: 's', systemDir: 'y', mac })).melonds_mac_address_mode, undefined);
  const e = engineArgs({ system: 'nds', rom: 'r.nds', mac });
  assert.equal(e[e.indexOf('--mac') + 1], mac);
  assert.ok(!engineArgs({ system: 'gba', rom: 'r', mac }).includes('--mac'));
});

test('the host\'s arguments: the core, the RAM the live reader needs, souldew\'s core options', () => {
  const a = hostArgs({ system: 'nds', core: '/c/melon', rom: '/r/p.nds', saveDir: '/s', systemDir: '/y', sram: '/s/boot.sav' });
  const pairs = [];
  for (let i = 0; i < a.length; i += 2) pairs.push([a[i], a[i + 1]]);
  assert.deepEqual(pairs.slice(0, 5), [['--core', '/c/melon'], ['--rom', '/r/p.nds'], ['--system', '/y'], ['--save', '/s'], ['--sram', '/s/boot.sav']]);
  assert.deepEqual(pairs.filter(([k]) => k === '--ram').map(([, v]) => v), ['0x2000000:0x400000']);
  const opts = Object.fromEntries(pairs.filter(([k]) => k === '--option').map(([, v]) => v.split('=')));
  assert.equal(opts.melonds_jit_enable, 'enabled');
  assert.equal(opts.melonds_network_mode, 'disabled'); // never online through the core
  assert.equal(opts.melonds_console_mode, 'ds');
  // the DS clock follows the computer's all the time – not only at boot: a state ("where you left off") carries the
  // clock, and resuming put it back to when the state was taken (White 2 at 8 PM in the morning). melonDS DS v1.4.0
  // names that mode 'sync' (config/constants.hpp values::SYNC, StartTimeMode::Sync: RTC set to local time every frame)
  assert.equal(opts.melonds_start_time_mode, 'sync');
  // GBA: EWRAM and IWRAM, as player.html maps them
  assert.deepEqual(hostArgs({ system: 'gba', core: 'c', rom: 'r', saveDir: 's', systemDir: 'y' }).filter((x, i, l) => l[i - 1] === '--ram'), ['0x2000000:0x40000', '0x3000000:0x8000']);
  assert.ok(!hostArgs({ system: 'gb', core: 'c', rom: 'r', saveDir: 's', systemDir: 'y' }).includes('--sram')); // no save: none given
  assert.throws(() => hostArgs({ system: '3ds', core: 'c', rom: 'r', saveDir: 's', systemDir: 'y' }), { code: 'nativeSystem' });
  // every core has its own id for save states (a browser-emulator state can't be loaded here)
  assert.equal(new Set(Object.values(NATIVE_CORES).map((c) => c.id)).size, 3);
  // the Game Boy look: Game Boy games on the original Game Boy (green) unless "Game Boy Color colours"; GBC games on a GBC
  const model = (args) => Object.fromEntries(args.filter((x, i, l) => l[i - 1] === '--option').map((v) => v.split('='))).sameboy_model;
  assert.equal(gbModel('gb', undefined), 'dmg');
  assert.equal(gbModel('gb', 'color'), 'cgb');
  assert.equal(gbModel('gbc', 'original'), 'cgb');
  assert.equal(gbModel('gba', 'original'), null);
  assert.equal(model(hostArgs({ system: 'gb', core: 'c', rom: 'r', saveDir: 's', systemDir: 'y', model: 'dmg' })), 'Game Boy');
  assert.equal(model(hostArgs({ system: 'gb', core: 'c', rom: 'r', saveDir: 's', systemDir: 'y', model: 'cgb' })), 'Game Boy Color');
  assert.equal(model(hostArgs({ system: 'gbc', core: 'c', rom: 'r', saveDir: 's', systemDir: 'y', model: 'dmg' })), 'Game Boy Color', 'a GBC game never on a Game Boy');
  // a state only loads into the model that made it: the model is part of the core id
  assert.equal(nativeCoreId('gb', 'dmg'), 'sameboy-dmg-native');
  assert.equal(nativeCoreId('gb', 'cgb'), 'sameboy-native');
  assert.equal(nativeCoreId('gba', null), 'mgba-native');
});

test('the game clock: each core gets "computer time + offset" as its own options – nothing at all at 0', () => {
  const opts = (a) => Object.fromEntries(a.filter((x, i, l) => l[i - 1] === '--option').map((v) => v.split('=')));
  const args = (system, clock) => opts(hostArgs({ system, core: 'c', rom: 'r', saveDir: 's', systemDir: 'y', clock }));
  // DS: melonDS DS keeps its synchronized clock (the 3.0.2 "where you left off" fix) – with its Relative offset on top
  // (souldew's patch: native/melonds-ds-patch/souldew-clock.patch)
  const ds = args('nds', 2 * 1440 + 5 * 60);
  assert.equal(ds.melonds_start_time_mode, 'sync');
  assert.equal(ds.melonds_start_time_relative_day_offset, '2');
  assert.equal(ds.melonds_start_time_relative_hour_offset, '5');
  assert.equal(ds.melonds_start_time_relative_minute_offset, '0');
  // back: every part with the sign (-1 day -3 h, never -1 day +21 h)
  assert.deepEqual(clockOptions('nds', -(1440 + 180)), { melonds_start_time_relative_day_offset: '-1', melonds_start_time_relative_hour_offset: '-3', melonds_start_time_relative_minute_offset: '0' });
  // GBA / Game Boy: seconds, for souldew's mGBA and SameBoy options (native/mgba-libretro-patch, native/sameboy-patch)
  assert.equal(args('gba', 90).mgba_souldew_clock, '5400');
  assert.equal(args('gb', -60).sameboy_souldew_clock, '-3600');
  assert.equal(args('gbc', 1440).sameboy_souldew_clock, '86400');
  // the computer's time: exactly the options from before (a core without the patch never sees anything new)
  for (const sys of ['nds', 'gba', 'gb']) {
    const before = args(sys, 0);
    assert.ok(!Object.keys(before).some((k) => /souldew_clock|relative/.test(k)), sys);
    assert.deepEqual(args(sys, 'nonsense'), before);
    assert.deepEqual(args(sys, 10 ** 9), before, 'past the limits: the computer\'s time');
  }
  // the souldew engine: --clock in seconds, only when it is moved (an engine from before has no --clock)
  const e = engineArgs({ system: 'nds', rom: 'r.nds', clock: -90 });
  assert.equal(e[e.indexOf('--clock') + 1], '-5400');
  assert.ok(!engineArgs({ system: 'gba', rom: 'r', clock: 0 }).includes('--clock'));
  assert.ok(!engineArgs({ system: 'gb', rom: 'r' }).includes('--clock'));
  assert.equal(clockText(2 * 1440 + 180), '+2 days 3 h');
  assert.equal(clockText(-60), '-1 h');
});

test('a session started with the game clock: the host gets it, the session keeps it and logs it', () => {
  const calls = [];
  const fake = (exe, args) => {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => child.emit('exit', null, 'SIGKILL');
    calls.push({ exe, args, child });
    return child;
  };
  const s = new NativeSessions({ spawn: fake });
  s.startNative({ rom: '/r/w2.nds', key: 'k-clock', system: 'nds', tools: { host: '/t/retrohost', cores: { nds: '/t/melon' } }, clock: 1440 });
  assert.ok(calls[0].args.includes('melonds_start_time_relative_day_offset=1'));
  assert.equal(s.current.clock, 1440);
  assert.ok(s.status().stderr.includes('game clock: computer time +1 day'), s.status().stderr);
  s.startNative({ rom: '/r/em.gba', key: 'k-clock2', system: 'gba', tools: { cores: {} }, engine: '/t/linkhost', clock: -120 });
  assert.equal(calls[1].args[calls[1].args.indexOf('--clock') + 1], '-7200');
  s.startNative({ rom: '/r/em.gba', key: 'k-clock3', system: 'gba', tools: { host: '/t/retrohost', cores: { gba: '/t/mgba' } } });
  assert.equal(s.current.clock, 0);
  assert.ok(!calls[2].args.some((a) => /souldew_clock/.test(a)));
  s.stop();
});

test('the commands a page may send: known types, sane sizes, nothing left over', () => {
  const ok = Buffer.concat([command(NCMD.INPUT, Buffer.alloc(17)), command(NCMD.SPEED, Buffer.from(new Float32Array([2]).buffer)), command(NCMD.WRITE, Buffer.concat([u32(0x02000000), Buffer.from([1, 2])])), command(NCMD.STEP, u32(10)), command(NCMD.RESYNC),
    command(NCMD.DEPTH, Buffer.concat([u32(1), Buffer.alloc(8)])), command(NCMD.DEPTH, u32(0))]); // (the DS's depth for Shared World: rectangles, or none)
  assert.equal(checkNativeCommands(ok), ok);
  const bad = [
    command(99), // unknown
    command(NCMD.INPUT, Buffer.alloc(3)), // too short
    command(NCMD.SPEED, Buffer.alloc(8)), // too long
    command(NCMD.WRITE, u32(5)), // an address, no bytes
    command(NCMD.WRITE, Buffer.alloc(4 + 65537)), // more than 64 KB
    command(NCMD.SRAM, Buffer.alloc(0)), // an empty save
    command(NCMD.QUIT, Buffer.alloc(1)),
    command(NCMD.DEPTH, Buffer.alloc(4 + 9 * 8)), // more than 8 rectangles
    Buffer.concat([command(NCMD.RESET), Buffer.from([1, 2, 3])]), // a cut-off message after it
    Buffer.alloc(0),
  ];
  for (const b of bad) assert.throws(() => checkNativeCommands(b), (e) => e.code === 'badCommand');
});

/** A stand-in host: records how it was started and what it was sent. */
function fakeSpawn(calls) {
  return (exe, args) => {
    const child = new EventEmitter();
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.kill = () => child.emit('exit', null, 'SIGKILL');
    child.sent = [];
    child.stdin.on('data', (d) => child.sent.push(d));
    calls.push({ exe, args, child });
    return child;
  };
}

test('a session: the battery save goes to the host as a file, commands are checked, one session at a time', () => {
  const calls = [];
  const s = new NativeSessions({ spawn: fakeSpawn(calls) });
  const tools = { host: '/t/retrohost', cores: { gb: '/t/sameboy' } };
  const id = s.startNative({ rom: '/r/red.gb', key: 'solo-red', system: 'gb', tools, save: Buffer.from([1, 2, 3, 4]) });
  const args = calls[0].args;
  const sram = args[args.indexOf('--sram') + 1];
  assert.equal(sram, join(nativeSaveDir('solo-red'), 'boot.sav'));
  assert.deepEqual([...readFileSync(sram)], [1, 2, 3, 4]);
  s.send(id, command(NCMD.RESET));
  assert.throws(() => s.send(id, command(77)), { code: 'badCommand' });
  assert.throws(() => s.send('nope', command(NCMD.RESET)), { code: 'noNativeSession' });
  // no save the next time: the old one doesn't come back
  s.startNative({ rom: '/r/red.gb', key: 'solo-red', system: 'gb', tools, save: null });
  assert.ok(!calls[1].args.includes('--sram'));
  assert.equal(existsSync(sram), false);
  // the first host was told to quit
  assert.ok(Buffer.concat(calls[0].child.sent).includes(command(NCMD.QUIT)));
  assert.throws(() => s.startNative({ rom: 'r', key: 'k', system: 'nds', tools }), { code: 'nativeMissing' });
  assert.throws(() => s.startNative({ rom: 'r', key: 'k', system: 'gb', tools, save: Buffer.alloc(5 * 1024 * 1024) }), { code: 'saveTooLarge' });
  // the battery save is kept for a page that connects late, like events and save states
  assert.ok(s.keepTypes.includes(9));
  s.stop();
});

test('a battery save that comes after the page has gone is stored where the play view keeps it – never a blank one', () => {
  const calls = [];
  const written = [];
  const s = new NativeSessions({ spawn: fakeSpawn(calls), writeSave: (target, bytes) => written.push({ target, bytes: [...bytes] }) });
  const tools = { host: '/t/retrohost', cores: { gb: '/t/sameboy' } };
  s.startNative({ rom: '/r/red.gb', key: 'k', system: 'gb', tools, saveFile: { path: '/s/red.sav', runId: null } });
  const out = calls[0].child.stdout;
  const msg = (type, payload) => Buffer.concat([u32(type), u32(payload.length), payload]);
  out.write(msg(9, Buffer.from([1, 2, 3]))); // no page attached: stored
  out.write(msg(9, Buffer.alloc(8, 0xff))); // a blank cartridge: never
  assert.deepEqual(written, [{ target: { path: '/s/red.sav', runId: null }, bytes: [1, 2, 3] }]);
  // the host gets a trimmed environment (nothing the app was started with beyond what it needs)
  process.env.SOULDEW_TEST_SECRET = 'x';
  assert.equal('SOULDEW_TEST_SECRET' in s.hostEnv(), false);
  delete process.env.SOULDEW_TEST_SECRET;
  // a session started without a save target (the save on disk couldn't be read) stores nothing
  s.startNative({ rom: '/r/red.gb', key: 'k', system: 'gb', tools });
  calls[1].child.stdout.write(msg(9, Buffer.from([4])));
  assert.equal(written.length, 1);
  s.stop();
});

// ---- the real host --------------------------------------------------------------------------------------------------
const hosts = []; // the real hosts started here – killed when a test failed half way
test.afterEach(() => hosts.splice(0).forEach((p) => p.exitCode === null && p.signalCode === null && p.kill('SIGKILL')));
/** The exit code of a host that should end now – a test fails (instead of waiting forever) when it doesn't. */
const exitOf = (p, exit = new Promise((res) => p.once('exit', (code) => res(code))), ms = 10000) => {
  if (p.exitCode !== null) return Promise.resolve(p.exitCode);
  let t;
  const late = new Promise((_, rej) => (t = setTimeout(() => rej(new Error(`the host didn't end within ${ms / 1000} s`)), ms)));
  return Promise.race([exit, late]).finally(() => clearTimeout(t));
};
const toolsDir = nativeDirs().find((d) => existsSync(join(d, EXE)) && existsSync(join(d, `sameboy_libretro.${EXT}`)));
const BOOT_FRAMES = 120; // SameBoy runs its (fast) Game Boy Color boot ROM before the game: frames before the ROM's own code

/**
 * A 32 KB Game Boy ROM (MBC1 + 8 KB battery RAM): it switches the cartridge RAM on, then counts up 0xC000 forever and
 * copies it to 0xA000 – RAM and the battery save change all the time; 0xA001 on is never written.
 */
function testRom() {
  const r = Buffer.alloc(0x8000);
  r.set([0x00, 0xc3, 0x50, 0x01], 0x100); // nop; jp 0x0150
  r.write('SOULDEWTEST', 0x134, 'latin1');
  r[0x147] = 0x03; // MBC1 + RAM + battery
  r[0x148] = 0x00; // 32 KB
  r[0x149] = 0x02; // 8 KB RAM
  let x = 0;
  for (let i = 0x134; i <= 0x14c; i++) x = (x - r[i] - 1) & 0xff;
  r[0x14d] = x;
  // ld a,0x0A; ld (0x0000),a; ld hl,0xC000; loop: inc (hl); ld a,(hl); ld (0xA000),a; jr loop
  r.set([0x3e, 0x0a, 0xea, 0x00, 0x00, 0x21, 0x00, 0xc0, 0x34, 0x7e, 0xea, 0x00, 0xa0, 0x18, 0xf9], 0x150);
  return r;
}

/** The host on the test ROM, spoken to like the page does. */
function startHost(dir, { sram, romBytes, state, clock = 0 } = {}) {
  const rom = join(dir, 'test.gb');
  writeFileSync(rom, romBytes || testRom());
  const args = hostArgs({ system: 'gb', core: join(toolsDir, `sameboy_libretro.${EXT}`), rom, saveDir: dir, systemDir: dir, sram, state, clock });
  const p = spawn(join(toolsDir, EXE), args, { stdio: ['pipe', 'pipe', 'pipe'] });
  const h = { p, events: [], ram: new Map(), states: [], srams: [], logs: [], video: 0, waiters: [], exit: new Promise((res) => p.on('close', (code) => res(code))) };
  let buf = Buffer.alloc(0);
  p.stderr.on('data', () => {});
  p.stdout.on('data', (c) => {
    buf = Buffer.concat([buf, c]);
    const { messages, rest } = splitMessages(buf);
    buf = Buffer.from(rest);
    for (const m of messages) {
      if (m.type === 7) h.events.push(JSON.parse(m.payload.toString()));
      if (m.type === 2) h.video++;
      if (m.type === 5) h.states.push(Buffer.from(m.payload));
      if (m.type === 9) h.srams.push(Buffer.from(m.payload));
      if (m.type === 6) h.logs.push(m.payload.toString());
      if (m.type === 8) {
        const n = m.payload.readUInt32LE(0);
        let o = 4;
        for (let i = 0; i < n; i++) {
          const addr = m.payload.readUInt32LE(o);
          const len = m.payload.readUInt32LE(o + 4);
          h.ram.set(addr, Buffer.from(m.payload.subarray(o + 8, o + 8 + len)));
          o += 8 + len;
        }
      }
    }
    for (const w of h.waiters.splice(0)) if (!w()) h.waiters.push(w);
  });
  h.send = (type, payload) => p.stdin.write(command(type, payload));
  h.until = (cond, ms = 10000) => new Promise((res, rej) => {
    if (cond()) return res();
    const t = setTimeout(() => rej(new Error(`timeout: ${cond}`)), ms);
    h.waiters.push(() => (cond() ? (clearTimeout(t), res(), true) : false));
  });
  h.read = (addr, len) => {
    for (const [a, b] of h.ram) if (addr >= a && addr + len <= a + b.length) return b.subarray(addr - a, addr - a + len);
    return null;
  };
  return h;
}

test('the real host: RAM mirror, exact steps, cheats, save states, the battery save – and a broken stream', { skip: !toolsDir && 'native part not built (npm run native)' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-native-host-'));
  try {
    const boot = join(dir, 'boot.sav');
    const given = Buffer.alloc(8192, 0x5a);
    writeFileSync(boot, given);
    const h = startHost(dir, { sram: boot });
    hosts.push(h.p);
    await h.until(() => h.events.some((e) => e.event === 'loaded'));
    const loaded = h.events.find((e) => e.event === 'loaded');
    assert.deepEqual(loaded.ram, [{ addr: 0xc000, len: 0x2000, ok: true }]);
    assert.equal(loaded.saveSize, 8192);

    // exact steps: paused afterwards, the frame count is what was asked for
    h.send(NCMD.STEP, u32(30));
    await h.until(() => h.events.some((e) => e.event === 'stepped'));
    // (the host runs from its start at normal speed – the step counts from wherever it was)
    const first = h.events.find((e) => e.event === 'stepped').frame;
    assert.ok(first >= 30 && first < 60, String(first));
    await h.until(() => h.read(0xc000, 1) !== null);
    const c1 = h.read(0xc000, 1)[0];
    // (37: the counter loop runs close to a multiple of 256 times per frame – a few frames hardly move its low byte)
    h.send(NCMD.STEP, u32(37));
    await h.until(() => h.events.filter((e) => e.event === 'stepped').length === 2);
    assert.equal(h.events.filter((e) => e.event === 'stepped')[1].frame, first + 37); // paused in between, exactly 37
    await h.until(() => h.read(0xc000, 1)[0] !== c1); // the counter moved on – the mirror follows
    assert.ok(h.video > 0);

    // a cheat inside the RAM, one outside it
    h.send(NCMD.WRITE, Buffer.concat([u32(0xc100), Buffer.from([7, 8, 9])]));
    h.send(NCMD.WRITE, Buffer.concat([u32(0x9000), Buffer.from([1])]));
    await h.until(() => h.events.filter((e) => e.event === 'written').length === 2);
    const w = h.events.filter((e) => e.event === 'written');
    assert.deepEqual(w.map((e) => e.ok), [true, false]);
    await h.until(() => h.read(0xc100, 3)?.equals(Buffer.from([7, 8, 9])));

    // the battery save: the one given at the start is in the core (0xA001 is never written by the ROM)
    h.send(NCMD.FLUSH);
    await h.until(() => h.srams.length >= 1);
    const s1 = h.srams.at(-1);
    assert.equal(s1.length, 8192);
    assert.equal(s1[1], 0x5a);
    assert.notEqual(s1[0], 0x5a); // the game wrote its counter there

    // a save state, then back to it
    h.send(NCMD.SAVE);
    await h.until(() => h.states.length === 1);
    assert.ok(h.states[0].length > 1000);
    h.send(NCMD.LOAD, h.states[0]);
    await h.until(() => h.events.some((e) => e.event === 'stateLoaded'));
    assert.equal(h.events.find((e) => e.event === 'stateLoaded').ok, true);
    h.send(NCMD.LOAD, Buffer.from('not a state'));
    await h.until(() => h.events.filter((e) => e.event === 'stateLoaded').length === 2);
    assert.equal(h.events.filter((e) => e.event === 'stateLoaded')[1].ok, false); // refused, the game goes on

    // another battery save given later: the game starts over with it
    const steps = h.events.filter((e) => e.event === 'stepped').length;
    h.send(NCMD.SRAM, Buffer.alloc(8192, 0x33));
    h.send(NCMD.STEP, u32(BOOT_FRAMES)); // (the Game Boy Color's boot ROM runs first)
    await h.until(() => h.events.filter((e) => e.event === 'stepped').length > steps);
    h.send(NCMD.FLUSH);
    await h.until(() => h.srams.some((b) => b[1] === 0x33));

    // runs at speed and reports it
    h.send(NCMD.SPEED, Buffer.from(new Float32Array([1000]).buffer));
    await h.until(() => h.events.some((e) => e.event === 'stats' && e.speed > 1.5), 15000);

    // a header that announces more than the host takes: it ends cleanly (as when souldew goes away)
    h.p.stdin.write(Buffer.concat([u32(1), u32(0x7fffffff)]));
    assert.equal(await exitOf(h.p, h.exit), 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the real host: QUIT hands over the last battery save; a ROM it can\'t load is an error event', { skip: !toolsDir && 'native part not built (npm run native)' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-native-host-'));
  try {
    const h = startHost(dir);
    hosts.push(h.p);
    await h.until(() => h.events.some((e) => e.event === 'loaded'));
    h.send(NCMD.STEP, u32(BOOT_FRAMES));
    await h.until(() => h.events.some((e) => e.event === 'stepped'));
    h.send(NCMD.QUIT);
    assert.equal(await exitOf(h.p, h.exit), 0);
    assert.ok(h.srams.length >= 1); // the counter changed the save: it came before the host left

    const bad = join(dir, 'bad.gb');
    writeFileSync(bad, Buffer.alloc(16));
    const p = spawn(join(toolsDir, EXE), ['--core', join(toolsDir, `sameboy_libretro.${EXT}`), '--rom', bad, '--system', dir, '--save', dir], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = Buffer.alloc(0);
    p.stdout.on('data', (c) => (out = Buffer.concat([out, c])));
    p.stderr.on('data', () => {});
    hosts.push(p);
    const code = await exitOf(p);
    assert.equal(code, 1);
    const ev = splitMessages(out).messages.filter((m) => m.type === 7).map((m) => JSON.parse(m.payload.toString()));
    assert.ok(ev.some((e) => e.event === 'error'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the real host: --state goes on from a save state before the first frame (a link session hands a console back)', { skip: !toolsDir && 'native part not built (npm run native)' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-native-state-'));
  try {
    let h = startHost(dir);
    hosts.push(h.p);
    await h.until(() => h.events.some((e) => e.event === 'loaded'));
    assert.equal(h.events.find((e) => e.event === 'loaded').state, null); // (no state asked for)
    h.send(NCMD.STEP, u32(20));
    await h.until(() => h.events.some((e) => e.event === 'stepped'));
    await h.until(() => h.read(0xc000, 1) !== null);
    h.send(NCMD.WRITE, Buffer.concat([u32(0xc200), Buffer.from([0x42, 0x43])])); // a mark in RAM that only the state has
    await h.until(() => h.events.some((e) => e.event === 'written'));
    h.send(NCMD.SAVE);
    await h.until(() => h.states.length === 1);
    h.send(NCMD.QUIT);
    await h.exit;
    const file = join(dir, 'resume.state');
    writeFileSync(file, h.states[0]);
    h = startHost(dir, { state: file });
    hosts.push(h.p);
    await h.until(() => h.events.some((e) => e.event === 'loaded'));
    assert.equal(h.events.find((e) => e.event === 'loaded').state, true);
    await h.until(() => h.read(0xc200, 2) !== null);
    assert.deepEqual([...h.read(0xc200, 2)], [0x42, 0x43]); // the game went on from the state, it didn't boot
    h.send(NCMD.QUIT);
    await h.exit;
    // a file that is no state of this game: refused, the game starts from its battery save as usual
    writeFileSync(file, Buffer.alloc(200000, 7));
    h = startHost(dir, { state: file });
    hosts.push(h.p);
    await h.until(() => h.events.some((e) => e.event === 'loaded'));
    assert.equal(h.events.find((e) => e.event === 'loaded').state, false);
    h.send(NCMD.QUIT);
    await h.exit;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The test ROM as an MBC3 cartridge with a clock (Gold/Silver/Crystal's kind): SameBoy keeps its clock as RTC memory. */
function clockRom() {
  const r = testRom();
  r[0x147] = 0x10; // MBC3 + TIMER + RAM + BATTERY
  let x = 0;
  for (let i = 0x134; i <= 0x14c; i++) x = (x - r[i] - 1) & 0xff;
  r[0x14d] = x;
  return r;
}

test('the real host: a clock cartridge\'s save carries the clock (the 48-byte footer the link host reads too) – out and back in', { skip: !toolsDir && 'native part not built (npm run native)' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-native-rtc-'));
  try {
    let h = startHost(dir, { romBytes: clockRom() });
    hosts.push(h.p);
    await h.until(() => h.events.some((e) => e.event === 'loaded'));
    h.send(NCMD.STEP, u32(BOOT_FRAMES));
    await h.until(() => h.events.some((e) => e.event === 'stepped'));
    h.send(NCMD.QUIT);
    assert.equal(await h.exit, 0);
    const out = h.srams.at(-1);
    assert.equal(out.length, 8192 + 48, 'the battery RAM + the clock footer');
    const stamp = Number(out.readBigUInt64LE(8192 + 40));
    assert.ok(Math.abs(stamp - Date.now() / 1000) < 120, 'the footer\'s time is now');
    // a save whose clock read 3 days 4:05:06 when it was saved 10 minutes ago: the game's clock goes on from there
    const save = Buffer.alloc(8192 + 48);
    const regs = [6, 5, 4, 3, 0];
    regs.forEach((v, i) => { save.writeUInt32LE(v, 8192 + i * 4); save.writeUInt32LE(v, 8192 + 20 + i * 4); });
    save.writeBigUInt64LE(BigInt(Math.floor(Date.now() / 1000) - 600), 8192 + 40);
    const file = join(dir, 'clock.srm');
    writeFileSync(file, save);
    h = startHost(dir, { romBytes: clockRom(), sram: file });
    hosts.push(h.p);
    await h.until(() => h.events.some((e) => e.event === 'loaded'));
    assert.ok(h.logs.some((l) => /cartridge clock from the save: 3 days 04:/.test(l)), h.logs.join('\n'));
    h.send(NCMD.STEP, u32(BOOT_FRAMES));
    await h.until(() => h.events.some((e) => e.event === 'stepped'));
    h.send(NCMD.QUIT);
    assert.equal(await h.exit, 0);
    const back = h.srams.at(-1);
    assert.equal(back.readUInt32LE(8192 + 12), 3, 'still day 3');
    assert.equal(back.readUInt32LE(8192 + 8), 4, '4 o\'clock');
    assert.ok(back.readUInt32LE(8192 + 4) >= 15 && back.readUInt32LE(8192 + 4) <= 17, 'ten minutes later');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The clock registers of a clock cartridge's save (souldew's footer): seconds from day 0, 00:00:00. */
const clockOf = (save, n = 8192) => ((save.readUInt32LE(n + 12) | (save.readUInt32LE(n + 16) & 1) << 8) * 86400) + save.readUInt32LE(n + 8) * 3600 + save.readUInt32LE(n + 4) * 60 + save.readUInt32LE(n);
const SAMEBOY_CLOCK = !!toolsDir && readFileSync(join(toolsDir, `sameboy_libretro.${EXT}`)).includes('sameboy_souldew_clock');

/**
 * The clock cartridge, and it also writes 0x5A to 0xA001 once at the start. The host hands out a battery save only when
 * the save memory changed (native/common/cadence.c sram_due – the clock footer alone never makes one: the clock moves
 * every second, the game's own save doesn't), and the test ROM's counter at 0xA000 can end on the very byte the save
 * started with. A save handed in with 0xA001 cleared always differs once the game ran – every run hands one out.
 */
function markedClockRom() {
  const r = clockRom();
  // ld a,0x0A; ld (0x0000),a; ld a,0x5A; ld (0xA001),a; ld hl,0xC000; loop: inc (hl); ld a,(hl); ld (0xA000),a; jr loop
  r.set([0x3e, 0x0a, 0xea, 0x00, 0x00, 0x3e, 0x5a, 0xea, 0x01, 0xa0, 0x21, 0x00, 0xc0, 0x34, 0x7e, 0xea, 0x00, 0xa0, 0x18, 0xf9], 0x150);
  return r;
}
const unmarked = (save) => {
  const b = Buffer.from(save);
  b[1] = 0;
  return b;
};

test('the real host: the game clock moves a clock cartridge forward, back again, and a save state comes up at "now + offset"', { skip: (!toolsDir && 'native part not built (npm run native)') || (!SAMEBOY_CLOCK && 'SameBoy without souldew\'s clock patch (npm run native)') }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-native-gameclock-'));
  const run = async (opts) => {
    const h = startHost(dir, { romBytes: markedClockRom(), ...opts });
    hosts.push(h.p);
    await h.until(() => h.events.some((e) => e.event === 'loaded'));
    h.send(NCMD.STEP, u32(BOOT_FRAMES));
    await h.until(() => h.events.some((e) => e.event === 'stepped'));
    if (opts.takeState) {
      h.send(NCMD.SAVE);
      await h.until(() => h.states.length === 1);
    }
    h.send(NCMD.QUIT);
    assert.equal(await h.exit, 0);
    return h;
  };
  try {
    // a save whose clock read 3 days 04:05:06 when it was saved 10 minutes ago
    const save = Buffer.alloc(8192 + 48);
    [6, 5, 4, 3, 0].forEach((v, i) => { save.writeUInt32LE(v, 8192 + i * 4); save.writeUInt32LE(v, 8192 + 20 + i * 4); });
    save.writeBigUInt64LE(BigInt(Math.floor(Date.now() / 1000) - 600), 8192 + 40);
    const file = join(dir, 'clock.srm');
    writeFileSync(file, save);
    const was = clockOf(save);
    // a day and two hours ahead: the clock runs on as a cartridge's does – plus the offset
    let out = (await run({ sram: file, clock: 1440 + 120 })).srams.at(-1);
    const ahead = clockOf(out) - was;
    assert.ok(ahead >= 26 * 3600 + 590 && ahead <= 26 * 3600 + 720, `26 h 10 min later, got ${ahead} s`);
    // the footer keeps the game's time (the computer's + the offset): the next start counts on from there
    assert.ok(Math.abs(Number(out.readBigUInt64LE(8192 + 40)) - (Date.now() / 1000 + 26 * 3600)) < 120);
    assert.equal(out[1], 0x5a, 'the game ran and wrote its save');
    // back to the computer's time: that save's clock is ahead – turned back by the difference (not standing still for
    // 26 hours, and not reset – the game would ask for the time)
    writeFileSync(file, unmarked(out));
    const backH = await run({ sram: file, clock: 0, takeState: true });
    out = backH.srams.at(-1);
    const back = clockOf(out) - was;
    assert.ok(back >= 590 && back <= 720, `10 minutes on from the old save, got ${back} s`);
    assert.equal(out.readUInt32LE(8192 + 16) & 0x80, 0, 'no "the clock was reset" flag');
    // "where you left off": the state from the computer's time, resumed with the clock 2 days ahead – the clock comes up
    // at now + 2 days, not at the state's time
    const st = join(dir, 'resume.state');
    writeFileSync(st, backH.states[0]);
    out = (await run({ sram: file, state: st, clock: 2 * 1440 })).srams.at(-1);
    const resumed = clockOf(out) - was;
    assert.ok(resumed >= 48 * 3600 + 590 && resumed <= 48 * 3600 + 720, `2 days on, got ${resumed} s`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('fast player (#84): diagnostics say why it was never tried – switched off, its program or a core missing', async () => {
  const { fastPlayerNotes } = await import('../web/lib/diag.mjs');
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const all = { gb: true, gba: true, nds: true };
  assert.deepEqual(fastPlayerNotes(null), []);
  assert.deepEqual(fastPlayerNotes({ setting: true, ok: true, cores: all, engine: true }), []);
  assert.match(fastPlayerNotes({ setting: false, ok: true, cores: all, engine: true })[0], /switched off.*Fast player for DS, GBA and Game Boy/);
  const host = fastPlayerNotes({ setting: true, ok: false, missing: 'host', cores: { gb: false, gba: false, nds: false }, engine: true });
  assert.equal(host.length, 1);
  assert.match(host[0], /program is missing.*link sessions are fast.*antivirus/);
  assert.match(fastPlayerNotes({ setting: true, ok: true, cores: { ...all, nds: false }, engine: true })[0], /emulator for nds is missing/);
  // the server gives yes/no only (no paths), the file's notes take it up front
  const app = read('server/app.mjs');
  assert.match(app, /native: \{ tools: nativeDiagTools\(\), \.\.\.native\.diagnostics\(\) \}/);
  assert.match(app, /setting: cfg\.nativeCore !== false/);
  assert.match(read('web/lib/ui.mjs'), /notes\.push\(\.\.\.fastPlayerNotes\(players\?\.native\?\.tools\)\)/);
});

test('fast player (#84): on by default where it is installed; a start that fails is said once and kept for diagnostics', () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  const play = read('web/views/play.mjs');
  // on unless the player switched it off – for everyone whose install has the part (the server keeps that default too)
  assert.match(play, /status\?\.config\?\.nativeCore !== false && !!status\?\.native\?\.cores\?\.\[target\.system\]/);
  assert.match(read('server/app.mjs'), /if \('nativeCore' in allowed\) allowed\.nativeCore = allowed\.nativeCore !== false;/);
  // the fallback to the browser player: the reason (with the game) into diagnostics, and one calm toast – fast-forward
  // is slower now, the next start tries again; "Save diagnostics" right there
  const fb = play.slice(play.indexOf("if (e.data?.type === 'emu-native-failed')"));
  assert.match(fb, /diag\('perf', \{ type: 'nativeFallback', system: target\.system, game: target\.gameId \|\| target\.code \|\| null, message: why \}\);\n\s+setNativeOn\(false\);\n\s+toast\(\{ kind: 'warn', title: t\('play\.nativeFellBack'/);
  assert.match(fb, /action: \{ label: t\('play\.diag', 'Save diagnostics'\), run: \(\) => saveDiagnostics\(\) \}/);
  // the diagnostics file names it up front (its notes), not only deep in the logs
  const ui = read('web/lib/ui.mjs');
  assert.match(ui, /diagEntries\('perf'\)\.filter\(\(x\) => x\.type === 'nativeFallback'\)/);
  assert.match(read('web/lib/diag.mjs'), /export function diagEntries\(kind\)/);
  // a start that throws (the request itself failed) falls back too, instead of leaving the player black
  assert.match(read('web/lib/nativeplayer.mjs'), /\nstart\(\)\.catch\(\(e\) => fail\(/);
});
