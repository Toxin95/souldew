// The hard level cap (shared/live/hardcap.mjs): finding the game's own level-100 checks in a GBA ROM, the bytes that
// make them hold at the cap, what the play view sends when, and the rule's place among the host's rules. The real
// games were checked with scripts/hardcap-e2e.mjs (docs/DEVELOPMENT.md › "Hard level cap"); here a synthetic ROM with
// the same instruction patterns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});

const { gen3HardCapSites, hardCapPatch, capAt, validCap, hardCapWant, hardCapRomWhy, HARDCAP_PROVEN, HARDCAP_FREEZE, GBA_ROM_BASE, MAX_LEVEL } = await import('../shared/live/hardcap.mjs');
const { hardCapArgs, hardCapCommands, NCMD_PATCH, checkNativeCommands, linkArgs } = await import('../server/lib/native.mjs');
const { DEFAULT_RULES, TOGETHER_FIXED, rulesWithDefaults, hardCapOn, RULE_PRESETS } = await import('../shared/rules.mjs');
const { SOULLINK_RULE_KEYS, soulLinkDefaults } = await import('../shared/hostrules.mjs');

const TABLE = 0x100000; // the battle script command table
const FN = 0x10000; // command i's function at FN + i * FN_STEP
const FN_STEP = 0x400;
const ITEMS = 0x150000;
const FIELD = 0x160000; // ItemUseOutOfBattle_RareCandy
const CANDY = 0x170000; // ItemUseCB_RareCandy

const put32 = (b, o, v) => { b[o] = v & 0xff; b[o + 1] = (v >>> 8) & 0xff; b[o + 2] = (v >>> 16) & 0xff; b[o + 3] = (v >>> 24) & 0xff; };
const ptr = (off) => (GBA_ROM_BASE + off) | 1;
/** movs r1, #0x38; bl GetMonData; cmp r0, #100; b<cond> +5 */
const check = (b, o, cond) => b.set([0x38, 0x21, 0x00, 0xf0, 0x00, 0xf8, 0x64, 0x28, 0x05, cond], o);

/** A ROM shaped like Ruby/Sapphire/Emerald/FireRed's: the command table, Cmd_getexp's two checks, the Rare Candy's. */
function rom({ extraPointer = false, getexpChecks = ['skip', 'stop'], candy = true } = {}) {
  const b = new Uint8Array(0x200000);
  for (let i = 0; i < 248; i++) put32(b, TABLE + 4 * i, ptr(FN + i * FN_STEP));
  if (extraPointer) put32(b, TABLE + 4 * 248, ptr(0x1f0000)); // (Emerald: one more pointer right after the table)
  const getexp = FN + 0x23 * FN_STEP;
  getexpChecks.forEach((k, i) => check(b, getexp + 0x20 + i * 0x40, k === 'skip' ? 0xd1 : 0xd0));
  for (let i = 1; i < 80; i++) { b[ITEMS + i * 44 + 14] = i; }
  put32(b, ITEMS + 68 * 44 + 28, ptr(FIELD));
  b.set([0x01, 0x48], FIELD); // ldr r0, [pc, #4] → the literal at FIELD + 8
  put32(b, FIELD + 8, ptr(CANDY));
  if (candy) check(b, CANDY + 0x30, 0xd0);
  return b;
}

test('the three level checks are found in the ROM: getexp skip/stop and the Rare Candy', () => {
  for (const extraPointer of [false, true]) {
    const r = gen3HardCapSites(rom({ extraPointer }));
    assert.ok(r.sites, `found (${extraPointer ? 'Emerald' : 'R/S/FR/LG'} table)`);
    const getexp = FN + 0x23 * FN_STEP;
    assert.deepEqual(r.sites.map((s) => [s.off, s.cond]), [[getexp + 0x26, 0xd1], [getexp + 0x66, 0xd0], [CANDY + 0x36, 0xd0]]);
    assert.deepEqual(r.sites[0].orig, [0x64, 0x28, 0x05, 0xd1]);
  }
});

test('a ROM that isn’t exactly the retail engine gives a reason, never half a patch', () => {
  assert.equal(gen3HardCapSites(new Uint8Array(0x200000)).why, 'engine', 'no command table');
  assert.equal(gen3HardCapSites(rom({ getexpChecks: ['skip'] })).why, 'engine', 'one check missing');
  assert.equal(gen3HardCapSites(rom({ getexpChecks: ['skip', 'stop', 'skip'] })).why, 'engine', 'a check twice');
  assert.equal(gen3HardCapSites(rom({ candy: false })).why, 'items', 'no Rare Candy check');
  assert.equal(gen3HardCapSites(new Uint8Array(0x1000)).why, 'notGba');
  assert.equal(gen3HardCapSites(null).why, 'notGba');
});

test('the patch: the cap in the compare, "equal" becomes "at least" – and the game’s own bytes back with null', () => {
  const { sites } = gen3HardCapSites(rom());
  const p = hardCapPatch(sites, 15);
  assert.deepEqual(p.map((x) => x.bytes), [[15, 0x28, 0x05, 0xd3], [15, 0x28, 0x05, 0xd2], [15, 0x28, 0x05, 0xd2]]);
  assert.deepEqual(hardCapPatch(sites, null).map((x) => x.bytes), sites.map((s) => s.orig));
  assert.deepEqual(hardCapPatch(sites, HARDCAP_FREEZE)[0].bytes, [1, 0x28, 0x05, 0xd3]);
  for (const bad of [0, 101, 1.5, '15', undefined]) assert.equal(hardCapPatch(sites, bad), null, `cap ${bad}`);
  assert.equal(hardCapPatch([{ ...sites[0], orig: [0x63, 0x28, 0x05, 0xd1] }], 15), null, 'not the level-100 compare');
  assert.equal(hardCapPatch([], 15), null);
  assert.equal(capAt([15, 0x28, 0x05, 0xd3], sites[0]), 15);
  assert.equal(capAt(sites[0].orig, sites[0]), MAX_LEVEL);
  assert.equal(capAt([15, 0x28, 0x05, 0xd2], sites[0]), null, 'the wrong branch');
  assert.ok(validCap(1) && validCap(100) && !validCap(0) && !validCap(101));
});

test('the server writes the patch as host arguments and as PATCH commands – the page can’t send one', () => {
  const { sites } = gen3HardCapSites(rom());
  const args = hardCapArgs(sites, 20);
  assert.equal(args.length, 6);
  assert.equal(args[0], '--patch');
  assert.equal(args[1], `0x${(GBA_ROM_BASE + sites[0].off).toString(16)}:142805d3`);
  assert.deepEqual(hardCapArgs(sites, 500), []);
  const cmds = hardCapCommands(sites, 20);
  // each: u32 type, u32 payload length, u32 address, 4 bytes
  assert.equal(cmds.length, 3 * (8 + 8));
  assert.equal(cmds.readUInt32LE(0), NCMD_PATCH);
  assert.equal(cmds.readUInt32LE(4), 8);
  assert.equal(cmds.readUInt32LE(8), GBA_ROM_BASE + sites[0].off);
  assert.deepEqual([...cmds.subarray(12, 16)], [20, 0x28, 0x05, 0xd3]);
  assert.throws(() => checkNativeCommands(cmds), /Invalid command/);
});

test('what the play view sends: held at 1 until this moment of the game is read, then the badges’ cap', () => {
  const caps = { caps: [15, 19, 24], leaders: [], final: { name: 'Champion', cap: 58 } };
  const held = (o) => ({ cap: 1, why: null, epoch: 2, settled: true, ...o });
  const read = (o) => ({ epoch: 2, badges: 1, romCaps: caps, entry: 'emerald_us', ...o });
  assert.deepEqual(hardCapWant({ on: false, held: held(), read: read() }), { cap: null, why: null }, 'rule off: the game as it is');
  assert.deepEqual(hardCapWant({ on: true, held: held(), read: read() }), { cap: 19, why: null });
  assert.equal(hardCapWant({ on: true, held: held(), read: read({ badges: 3 }) }).cap, 58, 'after the last badge: the champion');
  assert.deepEqual(hardCapWant({ on: true, held: held({ settled: false }), read: read() }), { cap: HARDCAP_FREEZE, why: 'reading' }, 'a state just loaded');
  assert.deepEqual(hardCapWant({ on: true, held: held({ epoch: 3 }), read: read() }), { cap: HARDCAP_FREEZE, why: 'reading' }, 'a read from before the load');
  assert.deepEqual(hardCapWant({ on: true, held: held(), read: null }), { cap: HARDCAP_FREEZE, why: 'reading' });
  assert.deepEqual(hardCapWant({ on: true, held: held(), read: read({ romCaps: null }) }), { cap: null, why: 'noCaps' });
  assert.deepEqual(hardCapWant({ on: true, held: held(), read: read({ entry: 'ruby_de' }) }), { cap: null, why: 'noBadges' });
  assert.deepEqual(hardCapWant({ on: true, held: held({ cap: 19 }), read: read({ badges: undefined }) }), { cap: 19, why: null }, 'badges unreadable for a moment: the cap stays');
  assert.deepEqual(hardCapWant({ on: true, held: held(), read: read({ badges: undefined }) }), { cap: HARDCAP_FREEZE, why: 'reading' });
  assert.deepEqual(hardCapWant({ on: true, held: held({ cap: null, why: 'engine' }), read: read() }), { cap: undefined, why: 'engine' });
  assert.deepEqual(hardCapWant({ on: true, held: null, read: read() }), { cap: undefined, why: 'browser' });
  // a link session: the link host holds the seat at the cap the session began with – shown, nothing sent until it's over
  assert.deepEqual(hardCapWant({ on: true, held: held({ cap: 19, why: 'linked' }), read: read({ badges: 3 }) }), { cap: 19, why: null });
  assert.deepEqual(hardCapWant({ on: true, held: held({ cap: null, why: 'link' }), read: read() }), { cap: undefined, why: 'link' });
});

test('only an unmodified Gen 3 original proven against a hostile player holds it – a hack could level another way (EXP Candies, its own cap code)', () => {
  const run = (o) => ({ game: { system: 'gba', id: 'pokemon-emerald' }, base: { crc: '1F1C08FB' }, patch: null, ...o });
  assert.equal(hardCapRomWhy(run()), null, 'Emerald (USA, Europe)');
  assert.equal(hardCapRomWhy(run({ base: { crc: '1f1c08fb' } })), null);
  assert.equal(hardCapRomWhy(run({ base: { crc: 'F0815EE7' } })), null, 'Ruby (USA)');
  assert.equal(hardCapRomWhy(run({ base: { crc: '1A81EEDF' } })), 'version', 'Feuerrote Edition: retail, not proven yet');
  for (const crc of HARDCAP_PROVEN.keys()) assert.equal(hardCapRomWhy(run({ base: { crc } })), null, crc);
  assert.equal(hardCapRomWhy(run({ randomizer: { enabled: true } })), null, 'a randomized original');
  assert.equal(hardCapRomWhy(run({ patch: { name: 'Run & Bun' } })), 'rom');
  assert.equal(hardCapRomWhy(run({ game: { system: 'gba', hackId: 'unbound' } })), 'rom');
  assert.equal(hardCapRomWhy(run({ game: { system: 'gba', hackName: 'My hack' } })), 'rom');
  assert.equal(hardCapRomWhy(run({ base: { crc: '12345678' } })), 'rom', 'an already-patched ROM souldew doesn’t know');
  assert.equal(hardCapRomWhy(run({ game: { system: 'nds' } })), 'system');
  const caps = { caps: [15], leaders: [], final: null };
  assert.deepEqual(hardCapWant({ on: true, held: { cap: null, why: null, epoch: 1, settled: true }, read: { epoch: 1, badges: 0, romCaps: caps, entry: 'emerald_us' }, rom: 'rom' }), { cap: null, why: 'rom' });
});

test('a link session: every seat\'s cap as host arguments – the same list on every peer, none when nobody holds one', () => {
  const base = { system: 'gba', roms: ['/a.gba', '/b.gba'], saves: [null, null], local: 0, delay: 4, rtc: 1, env: {} };
  const p = (a) => a.flatMap((w, i) => (w === '--patch' ? [a[i + 1]] : []));
  assert.deepEqual(p(linkArgs({ ...base, patches: ['0x8000010:142805d3', null] })), ['0x8000010:142805d3', '-']);
  assert.deepEqual(p(linkArgs({ ...base, patches: [null, null] })), [], 'no seat held: the arguments of before');
  assert.deepEqual(p(linkArgs(base)), []);
});

test('the rule: the host’s, off by default, only with the level caps, never in Play together', () => {
  assert.equal(DEFAULT_RULES.hardCap, false);
  assert.ok(SOULLINK_RULE_KEYS.includes('hardCap'));
  assert.equal(soulLinkDefaults().hardCap, false);
  assert.equal(TOGETHER_FIXED.hardCap, false);
  assert.equal(rulesWithDefaults({ hardCap: true, levelCaps: true }, 'together').hardCap, false);
  assert.equal(rulesWithDefaults({}, 'nuzlocke').hardCap, false);
  assert.ok(hardCapOn({ levelCaps: 'warn', hardCap: true }));
  assert.ok(!hardCapOn({ levelCaps: false, hardCap: true }), 'no caps, nothing to hold');
  assert.ok(!hardCapOn({ levelCaps: true }));
  for (const p of Object.values(RULE_PRESETS)) assert.ok(!('hardCap' in p), 'a preset leaves it as it is');
});
