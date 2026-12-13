// One-click "Start over": the new run's build request keeps everything but the seeds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restartRequest, numberedName, baseName, baseRomsFor } from '../shared/restart.mjs';
import { PRESETS } from '../shared/randomizer-options.mjs';

const old = {
  id: 'abcd1234', name: 'Lou & Noa', imported: false,
  players: { p1: { name: 'Lou' }, p2: { name: 'Noa' } },
  base: { crc: 'c180a0e9', name: 'HG.nds' },
  patch: { name: 'Definitive HG.xdelta', sha1: 'aaa', hackId: 'definitive-heartgold' },
  game: { id: 'pokemon-heartgold', system: 'nds', hackId: 'definitive-heartgold' },
  randomizer: { enabled: true, values: PRESETS[1].values, seeds: { p1: '1', p2: '2' }, sharedSeed: false },
  rules: { dupes: 'off' },
  outputs: { p1: { sha1: 'x' }, p2: { sha1: 'y' } },
};
const library = {
  roms: [{ id: 'other', crc: '11111111', gameId: 'pokemon-silver' }, { id: 'hg', crc: 'C180A0E9', gameId: 'pokemon-heartgold' }],
  patches: [{ id: 'p-old', sha1: 'bbb', hackId: 'definitive-heartgold' }, { id: 'p-def', sha1: 'aaa', hackId: 'definitive-heartgold' }],
};
let n = 0;
const seed = () => String(1000 + ++n);

test('restart keeps game, hack, options, seed mode, players, slots and rules – only seeds are new', () => {
  const body = restartRequest(old, { library, runs: [{ name: 'Lou & Noa' }], rules: { dupes: 'both' }, mySlot: 'p1', gameTitle: 'Definitive HG', seed });
  assert.equal(body.romId, 'hg');
  assert.equal(body.patchId, 'p-def', 'the exact patch file (sha1), not just the same hack');
  assert.deepEqual(body.values, old.randomizer.values);
  assert.equal(body.randomize, true);
  assert.equal(body.sharedSeed, false);
  assert.notEqual(body.seeds.p1, body.seeds.p2);
  assert.ok(![old.randomizer.seeds.p1, old.randomizer.seeds.p2].includes(body.seeds.p1));
  assert.deepEqual(body.players, old.players);
  assert.deepEqual(body.buildFor, ['p1', 'p2']);
  assert.equal(body.gameId, 'pokemon-heartgold');
  assert.equal(body.hackId, 'definitive-heartgold');
  assert.equal(body.gameTitle, 'Definitive HG');
  assert.equal(body.name, 'Lou & Noa #2');
  assert.deepEqual(body.rules, { dupes: 'both' }, 'the live doc rules win over the manifest copy');
  assert.equal(body.runId, undefined, 'a new run, never a rebuild of the old one');
});

test('shared seed, rules fallback, slot of the joiner, no randomizer, no patch', () => {
  const shared = restartRequest({ ...old, randomizer: { ...old.randomizer, sharedSeed: true }, outputs: { p2: {} } }, { library, mySlot: 'p2', seed });
  assert.equal(shared.seeds.p1, shared.seeds.p2);
  assert.equal(shared.sharedSeed, true);
  assert.deepEqual(shared.rules, { dupes: 'off' });
  assert.deepEqual(shared.buildFor, ['p2']);
  assert.equal(shared.name, 'Lou & Noa');

  const plain = restartRequest({ ...old, patch: null, game: { id: 'pokemon-heartgold' }, randomizer: { enabled: false, values: {} } }, { library, seed });
  assert.equal(plain.patchId, null);
  assert.equal(plain.randomize, false);
  assert.equal(plain.hackId, null);
});

test('missing game or patch is reported, not silently swapped', () => {
  assert.throws(() => restartRequest(old, { library: { roms: [], patches: [] } }), { code: 'no-rom' });
  assert.throws(() => restartRequest(old, { library: { ...library, patches: [library.patches[0]] } }), { code: 'no-patch' });
});

test('a 3DS run (no CRC32) restarts and is joined with the same game – never just the first 3DS file', () => {
  const ctrRun = { ...old, base: { crc: null, name: 'X.3ds' }, patch: null, game: { id: 'pokemon-x', system: '3ds', code: 'EKJA', hackId: null },
    randomizer: { enabled: false, values: {}, seeds: { p1: '1', p2: '2' }, sharedSeed: false } };
  const roms = [{ id: 'gba', crc: '11111111', system: 'gba' }, { id: 'moon', crc: null, system: '3ds', gameId: 'pokemon-moon', code: 'BNEA' },
    { id: 'x', crc: null, system: '3ds', gameId: 'pokemon-x', code: 'EKJA' }];
  assert.deepEqual(baseRomsFor(ctrRun, roms).map((r) => r.id), ['x']);
  assert.equal(restartRequest(ctrRun, { library: { roms, patches: [] }, runs: [], seed }).romId, 'x');
  // the game gone, another 3DS game still there: reported, not swapped
  assert.throws(() => restartRequest(ctrRun, { library: { roms: roms.filter((r) => r.id !== 'x'), patches: [] }, runs: [], seed }), (e) => e.code === 'no-rom');
  // a game the catalog doesn't know: by its game code
  const unknown = { ...ctrRun, game: { id: null, system: '3ds', code: 'EKJA' } };
  assert.deepEqual(baseRomsFor(unknown, roms).map((r) => r.id), ['x']);
  // an old run without a CRC32 that isn't a 3DS one finds nothing
  assert.deepEqual(baseRomsFor({ base: { crc: null }, game: { system: 'nds' } }, roms), []);
});

test('run names count up from the base name', () => {
  assert.equal(baseName('Lou & Noa #3'), 'Lou & Noa');
  assert.equal(numberedName('Lou & Noa', [{ name: 'Lou & Noa' }, { name: 'Lou & Noa #3' }]), 'Lou & Noa #4');
  assert.equal(restartRequest({ ...old, name: 'Lou & Noa #2' }, { library, runs: [{ name: 'Lou & Noa' }, { name: 'Lou & Noa #2' }] }).name, 'Lou & Noa #3');
  assert.equal(numberedName('A (b)', [{ name: 'A (b)' }]), 'A (b) #2');
});

test('joining a plain run: any release of the same game fits, the exact one first; patched runs and one world for everyone need the exact one', async () => {
  const { needsIdenticalRom } = await import('../shared/restart.mjs');
  const rootOf = (id) => ({ 'pokemon-platinum-eu': 'pokemon-platinum', 'pokemon-platinum-de': 'pokemon-platinum' }[id] || id);
  const roms = [
    { id: 'rev1', crc: '69D628E8', gameId: 'pokemon-platinum' },
    { id: 'eu', crc: '71ACA63A', gameId: 'pokemon-platinum-eu' },
    { id: 'hack', crc: 'AAAAAAAA', gameId: 'pokemon-platinum', hackId: 'renegade-platinum' },
    { id: 'pearl', crc: 'BBBBBBBB', gameId: 'pokemon-pearl' },
    { id: 'rev0', crc: '9253921d', gameId: 'pokemon-platinum' },
  ];
  const plain = { base: { crc: '9253921D' }, game: { id: 'pokemon-platinum', system: 'nds' }, randomizer: { enabled: false }, patch: null };
  assert.equal(needsIdenticalRom(plain), false);
  assert.deepEqual(baseRomsFor(plain, roms, rootOf).map((r) => r.id), ['rev0', 'rev1', 'eu']);
  assert.deepEqual(baseRomsFor({ ...plain, base: { crc: '00000000' } }, roms, rootOf).map((r) => r.id), ['rev1', 'eu', 'rev0'], 'host’s release missing: the other ones');
  // randomized with one world for everyone: the exact release; with a world per player (the default): any release
  const randomized = { ...plain, randomizer: { enabled: true, sharedSeed: true } };
  assert.equal(needsIdenticalRom(randomized), true);
  assert.deepEqual(baseRomsFor(randomized, roms, rootOf).map((r) => r.id), ['rev0']);
  assert.deepEqual(baseRomsFor({ ...randomized, base: { crc: '00000000' } }, roms, rootOf), []);
  const ownWorlds = { ...plain, randomizer: { enabled: true, sharedSeed: false } };
  assert.deepEqual(baseRomsFor(ownWorlds, roms, rootOf).map((r) => r.id), ['rev0', 'rev1', 'eu']);
  assert.deepEqual(baseRomsFor({ ...ownWorlds, base: { crc: '00000000' } }, roms, rootOf).map((r) => r.id), ['rev1', 'eu', 'rev0']);
  assert.deepEqual(baseRomsFor(ownWorlds, roms).map((r) => r.id), ['rev0'], 'a restart: exact');
  const patched = { ...plain, patch: { name: 'Hack', sha1: 'x' } };
  assert.equal(needsIdenticalRom(patched), true);
  assert.deepEqual(baseRomsFor(patched, roms, rootOf).map((r) => r.id), ['rev0']);
  // without rootOf (restarting your own run) it stays exact
  assert.deepEqual(baseRomsFor(plain, roms).map((r) => r.id), ['rev0']);
});

test('joining a partner\'s new attempt from the play page (#69): the old game doesn\'t start again, no dialog stays stuck', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (p) => readFileSync(new URL(`../web/${p}`, import.meta.url), 'utf8');
  const offer = read('views/restart.mjs');
  const body = offer.slice(offer.indexOf('export function RestartOffer'), offer.indexOf('/** The run ran out of lives'));
  // the game closes first; then, before anything waits, off the play page – the page starts the run's game again
  // otherwise, and that game blocked the switch to the new run ("Your game is still running" + "Run failed" stacked)
  assert.match(body, /const join = \(\) => closeSession\(doJoin\);/);
  const doJoin = body.slice(body.indexOf('const doJoin = async'));
  assert.ok(doJoin.indexOf("if (route?.route === 'play') navigate('soullink'") < doJoin.indexOf('await '), 'leaves the play page before the first wait');
  // the server's answer is waited for at most JOIN_WAIT_MS – then the buttons work again with a message to retry
  assert.match(doJoin, /await within\(api\.post\('\/api\/runs\/import', \{ pack: offer\.pack \}\), JOIN_WAIT_MS\)/);
  assert.match(doJoin, /e\.code === 'timeout' \? t\('restart\.offerSlow'/);
  assert.match(doJoin, /setBusy\(false\);\n\s+\}\n\s+\};/);
  const JOIN_WAIT_MS = Number(/export const JOIN_WAIT_MS = (\d+);/.exec(offer)[1]);
  assert.ok(JOIN_WAIT_MS >= 10000 && JOIN_WAIT_MS <= 60000);

  const app = read('app.mjs');
  // a closed game is gone at once for whatever runs right after (the run switch) – not only at the next render
  assert.match(app, /const endSession = useCallback\(\(\) => \{[\s\S]{0,400}sessionRef\.current = null;\n\s+setSession\(null\);/);
  // closing the offer (joined, Later, ×) also closes the "run is over" notice it stood in for – no second dialog after
  assert.match(app, /const closeRestartOffer = useCallback\(\(\) => \{[\s\S]{0,400}sl-restart-seen-[\s\S]{0,200}setRunOver\(null\);/);
  assert.match(app, /<\$\{RestartOffer\} offer=\$\{restartOffer\} onClose=\$\{closeRestartOffer\} \/>/);
  // an error inside one of the app-wide dialogs closes it with a toast instead of leaving a modal that blocks the window
  assert.match(read('lib/ui.mjs'), /export function DialogBoundary\(\{ children, id, onError, toast \}\)/);
  for (const c of ['DeathAlert', 'RunOverNotice', 'RestartOffer']) {
    assert.ok(new RegExp(`<\\$\\{DialogBoundary\\} .*toast=\\$\\{toast\\}>\\n\\s+<\\$\\{${c}\\} `).test(app), `${c} has its boundary`);
  }
});
