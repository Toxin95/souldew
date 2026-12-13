// Randomized pair runs with the real randomizer (UPR ZX + SoulLinkBridge) on real games – only with retail dumps at hand:
//   SOULDEW_TEST_ROMS=/folder/with/roms node --test test/pair-rando-upr.test.mjs
// (never commit ROMs). For every pair found there (Black + White, Ruby + Sapphire, …): the host builds both seats from
// their edition, the joiner builds their seat from the other edition with the same settings and seed, and each computer
// rebuilds the other's seat for a link – byte for byte the game that player plays. The randomizer's warnings (options a
// game can't take) must be the same for both editions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, openSync, readSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';

const ROMS = process.env.SOULDEW_TEST_ROMS;
const DATA = mkdtempSync(join(tmpdir(), 'sls-pairrando-upr-'));
process.env.SLS_DATA_DIR = DATA;
const { buildRun, runPack, writeManifest, readManifest, runDir } = await import('../server/lib/build.mjs');
const { partnerBuildRequest, cleanSeatBase } = await import('../server/lib/linkroms.mjs');
const { PRESETS, buildValues } = await import('../shared/randomizer-options.mjs');
const { crc32Hex } = await import('../shared/checksum.mjs');
const { pairJoin, joinGameId } = await import('../shared/restart.mjs');
test.after(() => rmSync(DATA, { recursive: true, force: true }));

// the pairs' US game codes (header) → catalog id and generation
const CODES = {
  AXVE: ['pokemon-ruby', 3], AXPE: ['pokemon-sapphire', 3], BPRE: ['pokemon-firered', 3], BPGE: ['pokemon-leafgreen', 3],
  ADAE: ['pokemon-diamond', 4], APAE: ['pokemon-pearl', 4], IPKE: ['pokemon-heartgold', 4], IPGE: ['pokemon-soulsilver', 4],
  IRBO: ['pokemon-black', 5], IRAO: ['pokemon-white', 5], IREO: ['pokemon-black-2', 5], IRDO: ['pokemon-white-2', 5],
};
const PAIRS = [['pokemon-ruby', 'pokemon-sapphire'], ['pokemon-firered', 'pokemon-leafgreen'], ['pokemon-diamond', 'pokemon-pearl'],
  ['pokemon-heartgold', 'pokemon-soulsilver'], ['pokemon-black', 'pokemon-white'], ['pokemon-black-2', 'pokemon-white-2']];

function codeOf(file) {
  const fd = openSync(file, 'r');
  const b = Buffer.alloc(4);
  readSync(fd, b, 0, 4, extname(file).toLowerCase() === '.gba' ? 0xac : 0x0c);
  closeSync(fd);
  return b.toString('ascii');
}
const found = {};
if (ROMS) {
  for (const f of readdirSync(ROMS)) {
    if (!['.gba', '.nds'].includes(extname(f).toLowerCase())) continue;
    const c = CODES[codeOf(join(ROMS, f))];
    if (c && !found[c[0]]) found[c[0]] = { file: join(ROMS, f), gen: c[1] };
  }
}
const present = PAIRS.filter(([a, b]) => found[a] && found[b]);
const config = { libraryFolders: ROMS ? [ROMS] : [] };
const rootOf = (id) => id;

for (const [hostGame, mateGame] of present.length ? present : [['none', 'none']]) {
  test(`real randomizer: ${hostGame} hosted, ${mateGame} joins with the same settings – own world, every seat rebuildable`, { skip: !present.length && 'set SOULDEW_TEST_ROMS (a folder with both games of a pair)', timeout: 900000 }, async () => {
    const A = found[hostGame];
    const B = found[mateGame];
    const crcA = crc32Hex(new Uint8Array(readFileSync(A.file)));
    const crcB = crc32Hex(new Uint8Array(readFileSync(B.file)));
    const values = buildValues(PRESETS.find((p) => p.id === 'soullink').values, A.gen);
    const players = { p1: { name: 'Ana' }, p2: { name: 'Ben' } };
    const seeds = { p1: '424242', p2: '777777' };
    const host = await buildRun({ romId: A.file, randomize: true, values, seeds, sharedSeed: false, players, mode: 'soullink', host: 'p1', buildFor: ['p1', 'p2'],
      gameId: hostGame, gameTitle: hostGame, config });

    const pack = runPack(host);
    const joinId = host.id === 'f00dfeed' ? 'feedf00d' : 'f00dfeed'; // (one data folder plays both computers)
    const data = (id, slot) => JSON.parse(readFileSync(join(runDir(id), `${slot}.data.json`), 'utf8'));
    const hostP2 = data(host.id, 'p2'); // (Ana's own build of Ben's seat: her edition, Ben's seed)
    writeManifest({ ...pack, id: joinId, expectedOutputs: pack.outputs, outputs: {}, imported: true });
    const imported = readManifest(joinId);
    const rom = { id: B.file, crc: crcB, gameId: mateGame };
    assert.deepEqual(pairJoin(imported, rom, rootOf), { host: hostGame, yours: mateGame, randomized: true });
    const log = [];
    const joined = await buildRun({ identity: { id: joinId, room: imported.room, secret: imported.secret }, romId: B.file, values: imported.randomizer.values, randomize: true,
      seeds: imported.randomizer.seeds, sharedSeed: false, players, mode: 'soullink', buildFor: ['p2'], expectedOutputs: imported.expectedOutputs,
      gameId: joinGameId(imported, rom, rootOf), gameTitle: mateGame, config }, (l) => log.push(l));
    assert.ok(log.some((l) => l.code === 'romPairRando'), log.map((l) => l.code).join());
    assert.notEqual(joined.outputs.p2.sha1, host.outputs.p2.sha1, 'another edition: another game');
    assert.deepEqual(joined.warnings, host.warnings, 'the settings fit both editions alike');
    // the same settings, as UPR reads them (its settings string ends with the game's name and checksum)
    const settingsPart = (str, romName) => {
      const bytes = Buffer.from(str, 'base64');
      const at = bytes.indexOf(Buffer.from(romName, 'latin1'));
      assert.ok(at > 0, `${romName} in the settings string`);
      return bytes.subarray(0, at - 1).toString('hex');
    };
    assert.equal(settingsPart(joined.randomizer.settingsString, data(joinId, 'p2').romName), settingsPart(host.randomizer.settingsString, hostP2.romName));

    // Ben's computer builds Ana's seat from its copy of the host's edition – Ana's game, byte for byte
    const libB = [{ id: A.file, crc: crcA, gameId: hostGame }, rom];
    const forAna = partnerBuildRequest(joined, 'p1', { roms: libB, patches: [] }, { seatBase: cleanSeatBase(joined, { game: hostGame, crc: crcA }, rootOf), rootOf });
    const afterB = await buildRun({ ...forAna, identity: { id: joinId, room: joined.room, secret: joined.secret }, config });
    assert.equal(afterB.outputs.p1.sha1, host.outputs.p1.sha1);
    assert.equal(afterB.game.id, mateGame);
    // Ana's computer builds Ben's seat from its copy of the other edition – Ben's game, byte for byte
    const forBen = partnerBuildRequest(host, 'p2', { roms: libB, patches: [] }, { seatBase: cleanSeatBase(host, { game: mateGame, crc: crcB }, rootOf), rootOf });
    const afterA = await buildRun({ ...forBen, identity: { id: host.id, room: host.room, secret: host.secret }, config });
    assert.equal(afterA.outputs.p2.sha1, joined.outputs.p2.sha1);
    assert.equal(afterA.game.id, hostGame);
    assert.equal(afterA.outputs.p2.gameId, mateGame);

    // what the board shows of Ben's Pokémon on Ana's computer before that rebuild: Ana's edition with Ben's seed –
    // logged (types and starters), not asserted
    const benP2 = data(joinId, 'p2');
    const sameTypes = hostP2.pokemon.filter((p, i) => JSON.stringify(p.types) === JSON.stringify(benP2.pokemon[i]?.types)).length;
    console.log(`[pair-rando] ${hostGame}/${mateGame}: types equal for ${sameTypes}/${hostP2.pokemon.length} Pokémon with the same seed; starters ${JSON.stringify(hostP2.starters)} vs ${JSON.stringify(benP2.starters)}; warnings ${JSON.stringify(host.warnings)}`);
  });
}
