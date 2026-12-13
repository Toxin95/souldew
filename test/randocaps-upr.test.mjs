// Level caps of games randomized with the real randomizer (UPR ZX + SoulLinkBridge) – only with retail dumps at hand:
//   SOULDEW_TEST_ROMS=/folder/with/roms node --test test/randocaps-upr.test.mjs
// (never commit ROMs). For FireRed, Emerald, Black 2 (US) and HeartGold/SoulSilver found there: built like the run
// assistant builds them ("Nuzlocke hard mode" – extra boss Pokémon, other movesets – with +45 % trainer levels), the
// caps read from the randomized game must be the unmodified game's changed the way shared/caps.mjs uprLevel says, and
// the cap the run shows must be that one (#25, T94, the Black 2 screenshot). HeartGold/SoulSilver's trainers aren't read
// by the app (a curated list): their boss trainers are read here by number and must match the list changed by +45 %.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, openSync, readSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { registerHooks } from 'node:module';

const ROMS = process.env.SOULDEW_TEST_ROMS;
const DATA = mkdtempSync(join(tmpdir(), 'sls-randocaps-upr-'));
process.env.SLS_DATA_DIR = DATA;
const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { buildRun, runDir } = await import('../server/lib/build.mjs');
const { PRESETS, buildValues } = await import('../shared/randomizer-options.mjs');
const { romData } = await import('../server/lib/romloc.mjs');
const { uprLevel } = await import('../shared/caps.mjs');
const { VANILLA_CAPS } = await import('../shared/routes.mjs');
const { listNdsFiles, ndsFile, parseNarc } = await import('../shared/nds.mjs');
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');
test.after(() => rmSync(DATA, { recursive: true, force: true }));

const SHARED = new URL('../shared', import.meta.url).pathname;
const PCT = 45;
const CODES = {
  BPRE: ['pokemon-firered', 3, 'gba'], BPEE: ['pokemon-emerald', 3, 'gba'], IREO: ['pokemon-black-2', 5, 'nds'],
  IPKE: ['pokemon-heartgold', 4, 'nds'], IPGE: ['pokemon-soulsilver', 4, 'nds'],
};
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
    const code = codeOf(join(ROMS, f));
    if (CODES[code] && !found[code]) found[code] = join(ROMS, f);
  }
}

async function randomize(file, code) {
  const [gameId, gen] = CODES[code];
  const values = buildValues({ ...PRESETS.find((p) => p.id === 'hardcore').values, trainersLevelModified: true, trainersLevelModifier: PCT }, gen);
  const m = await buildRun({ romId: file, randomize: true, values, seeds: { p1: '424242' }, sharedSeed: false, players: { p1: { name: 'Lou' } }, mode: 'nuzlocke',
    buildFor: ['p1'], gameId, gameTitle: gameId, config: { libraryFolders: [ROMS] } });
  return { manifest: m, rom: new Uint8Array(readFileSync(join(runDir(m.id), m.outputs.p1.rom))) };
}

// HeartGold/SoulSilver's boss trainers by number (trdata a/0/5/5, trpoke a/0/5/6 – read from the US games: Falkner 20 …,
// the rival at Cherrygrove 2/3/265 and Azalea 1/266/269 by starter; Kanto's leaders 253–259, the cap their strongest)
const HGSS_TRAINERS = {
  'rival-1': [2, 3, 265], falkner: [20], bugsy: [21], 'rival-2': [1, 266, 269], whitney: [30], morty: [31], chuck: [34], jasmine: [33], pryce: [32],
  clair: [35], will: [245], koga: [247], bruno: [418], karen: [246], lance: [244], 'kanto-leaders': [253, 254, 255, 256, 257, 258, 259], blue: [261], red: [260],
};
function hgssAces(rom) {
  const files = listNdsFiles(rom);
  const data = parseNarc(ndsFile(rom, 'a/0/5/5', files));
  const parties = parseNarc(ndsFile(rom, 'a/0/5/6', files));
  const ace = (i) => {
    const d = data[i];
    const p = parties[i];
    const n = d[3];
    const base = 6 + (d[0] & 2 ? 2 : 0) + (d[0] & 1 ? 8 : 0);
    const size = [base, base + 2].find((sz) => p.length >= n * sz && p.length < n * sz + 4);
    let max = 0;
    for (let k = 0; k < n; k++) max = Math.max(max, p[k * size + 2] | (p[k * size + 3] << 8));
    return max;
  };
  return Object.fromEntries(Object.entries(HGSS_TRAINERS).map(([k, ids]) => [k, Math.max(...ids.map(ace))]));
}

const doc = () => {
  const d = new RunDoc('t');
  d._persistSoon = () => {};
  return d;
};
const skip = (code) => !found[code] && 'set SOULDEW_TEST_ROMS (a folder with the US game)';

for (const code of ['BPRE', 'BPEE', 'IREO']) {
  test(`real randomizer, ${CODES[code][0]} +${PCT} %: the caps read from the randomized game are the unmodified game's changed by UPR's formula – and the run shows them`, { skip: skip(code), timeout: 900000 }, async () => {
    const vanillaRom = new Uint8Array(readFileSync(found[code]));
    const vanilla = romData(vanillaRom, SHARED).caps;
    assert.ok(vanilla?.caps?.length === 8, 'the retail game\'s caps');
    const { manifest, rom } = await randomize(found[code], code);
    const d = romData(rom, SHARED);
    assert.ok(d.caps, `caps read from the randomized game (${d.capsWhy})`);
    assert.deepEqual(d.caps.caps, vanilla.caps.map((c) => uprLevel(c, PCT)));
    assert.equal(d.caps.final.cap, uprLevel(vanilla.final.cap, PCT));
    // the run: the caps read win (Black 2's table would say 13 for Cheren)
    const rd = doc();
    rd.set('romcaps:p1', { caps: d.caps.caps, leaders: d.caps.leaders, final: d.caps.final });
    for (const badges of [0, 3, 7, 8]) {
      rd.set('live:p1', { badges, badgesRead: true, at: Date.now() });
      const c = R.levelCap(rd, manifest, 'p1');
      assert.equal(c.source, 'rom');
      assert.equal(c.cap, badges < 8 ? d.caps.caps[badges] : d.caps.final.cap, `${badges} badges`);
    }
    // Black 2 before its caps arrive: the table changed by +45 % – the same as what the game has
    if (code === 'IREO') {
      rd.set('romcaps:p1', null);
      for (const badges of [0, 3, 7]) {
        rd.set('live:p1', { badges, badgesRead: true, at: Date.now() });
        const c = R.levelCap(rd, manifest, 'p1');
        assert.deepEqual([c.source, c.cap], ['scaled', d.caps.caps[badges]], `${badges} badges, estimated`);
      }
      // the same game unrandomized: the table, unchanged
      rd.set('romcaps:p1', { caps: vanilla.caps, leaders: vanilla.leaders, final: vanilla.final });
      const plain = { ...manifest, randomizer: { ...manifest.randomizer, enabled: false } };
      assert.deepEqual([R.levelCap(rd, plain, 'p1').source, R.levelCap(rd, plain, 'p1').cap], ['table', 51]);
    }
  });
}

for (const code of ['IPKE', 'IPGE']) {
  test(`real randomizer, ${CODES[code][0]} +${PCT} % (#25): the bosses' teams are the curated caps changed by UPR's formula – the cap the run shows`, { skip: skip(code), timeout: 900000 }, async () => {
    const plain = hgssAces(new Uint8Array(readFileSync(found[code])));
    // the curated list is the unmodified game's – but for "Kanto Gym Leaders", which is 60 (Blue's) where the seven
    // leaders before him have 59 at most (Blaine)
    for (const [k, ace] of Object.entries(plain)) assert.equal(ace, k === 'kanto-leaders' ? 59 : VANILLA_CAPS[k], `the unmodified game: ${k}`);
    const { manifest, rom } = await randomize(found[code], code);
    const aces = hgssAces(rom);
    for (const [k, ace] of Object.entries(aces)) assert.equal(ace, uprLevel(plain[k], PCT), k);
    assert.equal(aces.falkner, 19, 'Falkner\'s team at 19 (#25: his Staryu)');
    const rd = doc();
    rd.set('live:p1', { badges: 0, at: Date.now() });
    assert.deepEqual([R.levelCap(rd, manifest, 'p1').cap, R.levelCap(rd, manifest, 'p1').source], [19, 'scaled']);
  });
}
