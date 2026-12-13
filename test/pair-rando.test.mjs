// Randomized SoulLinks across the two titles of a pair (Ruby + Sapphire, Black + White, …): the joining player builds
// their own edition with the host's randomizer settings and their seat's seed – a world of their own. What's checked:
// the join build (log, what the run is built from, the run stays the joiner's game), a partner's seat built from the
// other title for a link (the run's own game untouched, the bytes the same as the host's), what /api/link/check
// announces and /api/link/resolve answers, and a restart that doesn't rebuild the partner's seat.
// The randomizer is a stand-in here (deterministic: the base ROM plus its seed) – test/pair-rando-upr.test.mjs runs the
// real one on real games when they are at hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DATA = mkdtempSync(join(tmpdir(), 'sls-pairrando-'));
process.env.SLS_DATA_DIR = DATA;
process.env.SLS_ACCOUNTS_URL = 'http://127.0.0.1:9';
process.env.SOULDEW_LINK_ICE = 'off';
const { buildRun, runPack, writeManifest, readManifest } = await import('../server/lib/build.mjs');
const { partnerBuildRequest, cleanSeatBase } = await import('../server/lib/linkroms.mjs');
const { startServer } = await import('../server/app.mjs');
const { crc32Hex } = await import('../shared/checksum.mjs');
const { restartRequest, pairJoin, joinGameId, baseRomsFor } = await import('../shared/restart.mjs');
test.after(() => rmSync(DATA, { recursive: true, force: true }));

/** A minimal GBA ROM: header title + game code, the rest filler (distinct per title). */
function fakeGba(title, code, fill) {
  const b = Buffer.alloc(0x10000, fill);
  b.fill(0, 0xa0, 0xc0);
  b.write(title, 0xa0, 'ascii');
  b.write(code, 0xac, 'ascii');
  b.write('01', 0xb0, 'ascii');
  b[0xb2] = 0x96;
  return b;
}
const LIB = join(DATA, 'Library');
mkdirSync(LIB, { recursive: true });
const ruby = fakeGba('POKEMON RUBY', 'AXVE', 0x31);
const sapphire = fakeGba('POKEMON SAPP', 'AXPE', 0x42);
const RUBY = join(LIB, 'Ruby.gba');
const SAPPHIRE = join(LIB, 'Sapphire.gba');
writeFileSync(RUBY, ruby);
writeFileSync(SAPPHIRE, sapphire);
const RUBY_CRC = crc32Hex(new Uint8Array(ruby));
// another release of Ruby (same game code, other bytes – as a Rev 1 or another language would be)
const rubyOther = fakeGba('POKEMON RUBY', 'AXVE', 0x35);
const RUBY_OTHER = join(LIB, 'Ruby (Other).gba');
writeFileSync(RUBY_OTHER, rubyOther);
const RUBY_OTHER_CRC = crc32Hex(new Uint8Array(rubyOther));
const SAPPHIRE_CRC = crc32Hex(new Uint8Array(sapphire));

/** The randomizer stand-in: the game as it is, its seed written at the end; a spoiler log and data file per player. */
const fakeBridge = (calls = []) => async (args) => {
  const [, rom, out, , seed, log, data] = args;
  calls.push({ rom, seed });
  const bytes = Buffer.from(readFileSync(rom));
  bytes.write(`SEED${seed}`.padEnd(24, '.'), bytes.length - 24, 'ascii');
  writeFileSync(out, bytes);
  writeFileSync(log, `spoiler for seed ${seed}`);
  writeFileSync(data, JSON.stringify({ seed, pokemon: [], starters: [] }));
  return { warnings: [], settingsString: 'SETTINGS' };
};
const PLAYERS = { p1: { name: 'Ana' }, p2: { name: 'Ben' } };
const SEEDS = { p1: '1111', p2: '2222' };
const rootOf = (id) => id;

test('a randomized Ruby run joined with Sapphire: the joiner\'s own world, a partner seat from the other title, link check/resolve, restart', async () => {
  // the host builds both seats from Ruby (each with its own seed – the default)
  const hostCalls = [];
  const host = await buildRun({ romId: RUBY, randomize: true, values: { x: 1 }, seeds: SEEDS, sharedSeed: false, players: PLAYERS, mode: 'soullink', host: 'p1',
    buildFor: ['p1', 'p2'], gameId: 'pokemon-ruby', gameTitle: 'Ruby', config: {} }, () => {}, () => {}, { bridge: fakeBridge(hostCalls) });
  assert.deepEqual(hostCalls.map((c) => c.seed), ['1111', '2222'], 'one world per player');
  assert.equal(host.outputs.p1.gameId, 'pokemon-ruby');
  assert.equal(host.outputs.p1.baseCrc, RUBY_CRC);

  // the invite, imported on Ben's computer (another run id: one data folder plays both computers here)
  const pack = runPack(host);
  const joinId = 'beefcafe';
  writeManifest({ ...pack, id: joinId, expectedOutputs: pack.outputs, outputs: {}, imported: true });
  const imported = readManifest(joinId);
  const lib = [{ id: RUBY, crc: RUBY_CRC, gameId: 'pokemon-ruby', system: 'gba' }, { id: SAPPHIRE, crc: SAPPHIRE_CRC, gameId: 'pokemon-sapphire', system: 'gba' }];
  // Ben has only Sapphire: it fits, as his own edition
  assert.deepEqual(baseRomsFor(imported, [lib[1]], rootOf).map((r) => r.id), [SAPPHIRE]);
  const pair = pairJoin(imported, lib[1], rootOf);
  assert.deepEqual(pair, { host: 'pokemon-ruby', yours: 'pokemon-sapphire', randomized: true });

  // what the join view sends (web/views/soullink.mjs JoinRun build)
  const log = [];
  const joinCalls = [];
  const joined = await buildRun({ identity: { id: joinId, room: imported.room, secret: imported.secret }, romId: SAPPHIRE, values: imported.randomizer.values,
    randomize: true, seeds: imported.randomizer.seeds, sharedSeed: imported.randomizer.sharedSeed, players: imported.players, name: imported.name, mode: 'soullink',
    buildFor: ['p2'], expectedOutputs: imported.expectedOutputs, rules: imported.rules, gameId: joinGameId(imported, lib[1], rootOf), gameTitle: 'Sapphire', config: {} },
  (l) => log.push(l), () => {}, { bridge: fakeBridge(joinCalls) });
  assert.deepEqual(joinCalls, [{ rom: joinCalls[0].rom, seed: '2222' }], 'Ben\'s seat seed, Ben\'s edition');
  const codes = log.map((l) => l.code);
  assert.ok(codes.includes('romPairRando'), codes.join());
  assert.ok(!codes.includes('romDiffers'), 'no warning: another edition is meant to differ');
  assert.equal(joined.game.id, 'pokemon-sapphire', 'live tracking, cover and trophies follow Sapphire');
  assert.equal(joined.base.crc, SAPPHIRE_CRC);
  assert.equal(joined.outputs.p2.gameId, 'pokemon-sapphire');
  assert.equal(joined.outputs.p2.matchesFriend, false);
  assert.deepEqual(joined.randomizer.values, { x: 1 }, 'the host\'s settings');
  assert.match(joined.outputs.p2.rom, /Sapphire Randomized/);
  assert.equal(joined.room, host.room, 'the same run: same room and secret');

  // a link: Ben builds Ana's seat from his copy of Ruby (the base Ana's app announced) – his run stays Sapphire
  const seatBase = cleanSeatBase(joined, { game: 'pokemon-ruby', crc: RUBY_CRC }, rootOf);
  const body = partnerBuildRequest(joined, 'p1', { roms: lib, patches: [] }, { seatBase, rootOf, titleOf: () => 'Ruby' });
  assert.equal(body.romId, RUBY);
  const partnerLog = [];
  const after = await buildRun({ ...body, identity: { id: joinId, room: joined.room, secret: joined.secret }, config: {} }, (l) => partnerLog.push(l), () => {}, { bridge: fakeBridge() });
  assert.equal(after.game.id, 'pokemon-sapphire', 'the run on this computer is still Sapphire');
  assert.equal(after.base.crc, SAPPHIRE_CRC);
  assert.equal(after.outputs.p2.sha1, joined.outputs.p2.sha1, 'Ben\'s own game untouched');
  assert.equal(after.outputs.p1.gameId, 'pokemon-ruby');
  assert.equal(after.outputs.p1.sha1, host.outputs.p1.sha1, 'Ana\'s game here is byte for byte hers');
  assert.ok(partnerLog.some((l) => l.code === 'romMatches'), partnerLog.map((l) => l.code).join());

  // the link check announces what each seat is built from; the host's resolve finds Ben's seat missing (its own p2 is
  // Ruby with Ben's seed) and can build it from Sapphire
  const s = await startServer({ port: 0, background: false });
  try {
    const call = async (method, path, b) => {
      const r = await fetch(`${s.url}${path}`, { method, headers: { 'content-type': 'application/json', 'x-soullink': '1' }, body: b ? JSON.stringify(b) : undefined });
      return { status: r.status, body: await r.json() };
    };
    const check = (await call('GET', `/api/link/check?runId=${joinId}`)).body;
    assert.deepEqual(check.slots.p2.base, { game: 'pokemon-sapphire', crc: SAPPHIRE_CRC });
    assert.deepEqual(check.slots.p1.base, { game: 'pokemon-ruby', crc: RUBY_CRC });
    const library = (await call('GET', '/api/library')).body;
    const fakeSaph = library.roms.find((r) => r.crc === SAPPHIRE_CRC);
    assert.ok(fakeSaph, 'the Sapphire file is in the library');
    const res = await call('POST', '/api/link/resolve', { runId: host.id, seats: { p1: { sha1: host.outputs.p1.sha1 }, p2: { sha1: joined.outputs.p2.sha1, base: check.slots.p2.base } } });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.equal(res.body.seats.p1.ok, true);
    assert.equal(res.body.seats.p2.ok, false, 'the host\'s own build of seat 2 is Ruby – not Ben\'s game');
    assert.deepEqual(res.body.missing, [{ slot: 'p2', canBuild: true, base: { game: 'pokemon-sapphire', crc: SAPPHIRE_CRC } }]);
    // a base that isn't the run's pair: the run's own base (Ruby) – which is in the library
    const odd = await call('POST', '/api/link/resolve', { runId: host.id, seats: { p2: { sha1: joined.outputs.p2.sha1, base: { game: 'pokemon-emerald', crc: SAPPHIRE_CRC } } } });
    assert.deepEqual(odd.body.missing, [{ slot: 'p2', canBuild: true }]);
    assert.equal(odd.body.outdated, undefined, 'the host plays the run\'s own base: an older partner is fine');

    // Ben plays his own world (Sapphire): a partner whose souldew announces no base would build his seat from Ruby
    assert.deepEqual(readManifest(joinId).hostBase, { game: 'pokemon-ruby', crc: RUBY_CRC });
    const old = await call('POST', '/api/link/resolve', { runId: joinId, seats: { p1: { sha1: host.outputs.p1.sha1 }, p2: { sha1: joined.outputs.p2.sha1, base: check.slots.p2.base } } });
    assert.deepEqual(old.body.outdated, ['p1'], 'Ana\'s app said nothing about her seat: she needs to update');
    const current = await call('POST', '/api/link/resolve', { runId: joinId, seats: { p1: { sha1: host.outputs.p1.sha1, base: { game: 'pokemon-ruby', crc: RUBY_CRC } }, p2: { sha1: joined.outputs.p2.sha1, base: check.slots.p2.base } } });
    assert.equal(current.body.outdated, undefined);
    assert.deepEqual(current.body.seats.p1, { ok: true, how: 'build' });
  } finally {
    s.server.closeAllConnections();
    s.server.close();
  }

  // Ben starts a new attempt: his own seat again, from Sapphire – not Ana's (built here from Ruby)
  const req = restartRequest(readManifest(joinId), { library: { roms: lib, patches: [] }, runs: [], mySlot: 'p2' });
  assert.equal(req.romId, SAPPHIRE);
  assert.deepEqual(req.buildFor, ['p2']);
  assert.equal(req.gameId, 'pokemon-sapphire');
  assert.equal(req.sharedSeed, false);
});

test('a patched run is never joined with the other title, randomized or not', async () => {
  const m = { base: { crc: RUBY_CRC }, game: { id: 'pokemon-ruby', system: 'gba' }, patch: { sha1: 'p'.repeat(40) }, randomizer: { enabled: true } };
  const sapph = { id: SAPPHIRE, crc: SAPPHIRE_CRC, gameId: 'pokemon-sapphire' };
  assert.deepEqual(baseRomsFor(m, [sapph], rootOf), []);
  assert.equal(pairJoin(m, sapph, rootOf), null);
  assert.equal(cleanSeatBase(m, { game: 'pokemon-sapphire', crc: SAPPHIRE_CRC }, rootOf), null);
});

test('a world per player: another release of the host\'s game joins too (its own world); one world for everyone needs the exact release', async () => {
  const host = await buildRun({ romId: RUBY, randomize: true, values: { x: 2 }, seeds: { p1: '31', p2: '32' }, sharedSeed: false, players: PLAYERS, mode: 'soullink', host: 'p1',
    buildFor: ['p1', 'p2'], gameId: 'pokemon-ruby', gameTitle: 'Ruby', config: {} }, () => {}, () => {}, { bridge: fakeBridge() });
  const pack = runPack(host);
  const lib = [{ id: RUBY_OTHER, crc: RUBY_OTHER_CRC, gameId: 'pokemon-ruby', system: 'gba' }, { id: SAPPHIRE, crc: SAPPHIRE_CRC, gameId: 'pokemon-sapphire', system: 'gba' }];
  assert.deepEqual(baseRomsFor(pack, lib, rootOf).map((r) => r.id), [RUBY_OTHER, SAPPHIRE]);
  assert.equal(pairJoin(pack, lib[0], rootOf), null, 'the same title: no pair join');
  // "Same world for everyone": only the host's exact release
  const samePack = { ...pack, randomizer: { ...pack.randomizer, sharedSeed: true, seeds: { p1: '31', p2: '31' } } };
  assert.deepEqual(baseRomsFor(samePack, lib, rootOf), []);
  assert.equal(pairJoin(samePack, lib[1], rootOf), null);

  const joinId = 'beefcaf2';
  writeManifest({ ...pack, id: joinId, expectedOutputs: pack.outputs, outputs: {}, imported: true });
  const log = [];
  const joined = await buildRun({ identity: { id: joinId, room: pack.room, secret: pack.secret }, romId: RUBY_OTHER, values: pack.randomizer.values, randomize: true,
    seeds: pack.randomizer.seeds, sharedSeed: false, players: PLAYERS, mode: 'soullink', buildFor: ['p2'], expectedOutputs: pack.outputs, gameId: 'pokemon-ruby', config: {} },
  (l) => log.push(l), () => {}, { bridge: fakeBridge() });
  const codes = log.map((l) => l.code);
  assert.ok(codes.includes('romOwnWorld'), codes.join());
  assert.ok(!codes.includes('romDiffers'), codes.join());
  assert.equal(joined.base.crc, RUBY_OTHER_CRC);
  assert.equal(joined.outputs.p2.baseCrc, RUBY_OTHER_CRC);
  assert.deepEqual(joined.hostBase, { game: 'pokemon-ruby', crc: RUBY_CRC });

  // a joiner on the host's exact release in a shared-world run: no own world, a mismatch still warns
  const sameId = 'beefcaf3';
  writeManifest({ ...runPack(host), id: sameId, randomizer: { ...host.randomizer, sharedSeed: true, seeds: { p1: '31', p2: '31' } }, expectedOutputs: { p2: { sha1: 'f'.repeat(40) } }, outputs: {}, imported: true });
  const sameLog = [];
  await buildRun({ identity: { id: sameId, room: host.room, secret: host.secret }, romId: RUBY, values: { x: 2 }, randomize: true, seeds: { p1: '31', p2: '31' }, sharedSeed: true,
    players: PLAYERS, mode: 'soullink', buildFor: ['p2'], expectedOutputs: { p2: { sha1: 'f'.repeat(40) } }, gameId: 'pokemon-ruby', config: {} }, (l) => sameLog.push(l), () => {}, { bridge: fakeBridge() });
  assert.ok(sameLog.some((l) => l.code === 'romDiffers'), sameLog.map((l) => l.code).join());

  const s = await startServer({ port: 0, background: false });
  try {
    const call = async (method, path, b) => {
      const r = await fetch(`${s.url}${path}`, { method, headers: { 'content-type': 'application/json', 'x-soullink': '1' }, body: b ? JSON.stringify(b) : undefined });
      return { status: r.status, body: await r.json() };
    };
    const check = (await call('GET', `/api/link/check?runId=${joinId}`)).body;
    assert.deepEqual(check.slots.p2.base, { game: 'pokemon-ruby', crc: RUBY_OTHER_CRC });
    // the host: Ben's seat is from another release of Ruby – named, and buildable from the copy in the library
    const res = await call('POST', '/api/link/resolve', { runId: host.id, seats: { p2: { sha1: joined.outputs.p2.sha1, base: check.slots.p2.base } } });
    assert.deepEqual(res.body.missing, [{ slot: 'p2', canBuild: true, base: { game: 'pokemon-ruby', crc: RUBY_OTHER_CRC } }]);
    // Ben: an older partner can't link with his own world
    const old = await call('POST', '/api/link/resolve', { runId: joinId, seats: { p1: { sha1: host.outputs.p1.sha1 } } });
    assert.deepEqual(old.body.outdated, ['p1']);
  } finally {
    s.server.closeAllConnections();
    s.server.close();
  }
});
