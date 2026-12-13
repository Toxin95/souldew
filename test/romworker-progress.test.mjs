// Ticket #52: on a weak laptop with the game running, the ROM data scan of a 32 MB hack (Unbound) took longer than the
// time limit, was given up – and the play view read the hack as the FireRed it was built from: no team, the place sign
// "Pallet Town", every feature "no". The limit is for progress now: the worker reports each part of the scan it
// finished, and only a part that takes longer than the limit ends it. A scan that fails still says which game it was and
// whether the file is a retail ROM (romLight), and why it failed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const DATA = mkdtempSync(join(tmpdir(), 'sls-romprogress-'));
process.env.SLS_DATA_DIR = DATA;
process.env.SLS_ROMDATA_TEST_STEP_DELAY_MS = '150'; // every part of a scan takes a while (romdata-worker.mjs)
test.after(() => rmSync(DATA, { recursive: true, force: true }));

const { romDataFor, ROMDATA_NONE } = await import('../server/lib/romloc.mjs');
const { SHARED_DIR, CACHE_DIR } = await import('../server/lib/paths.mjs');

function writeRom(name, fill) {
  const dir = join(DATA, 'roms');
  mkdirSync(dir, { recursive: true });
  const rom = new Uint8Array(0x40000).fill(fill);
  rom[3] = 0xea;
  rom[0xb2] = 0x96;
  rom.set([...'BPRE'].map((c) => c.charCodeAt(0)), 0xac);
  rom.set([...'POKEMON FIRE'].map((c) => c.charCodeAt(0)), 0xa0);
  writeFileSync(join(dir, name), rom);
  return join(dir, name);
}

test('a scan that keeps making progress may take longer than the limit as a whole', async () => {
  const file = writeRom('slow-but-going.gba', 2);
  const t0 = Date.now();
  // (8 parts × 150 ms = 1.2 s, the limit 600 ms)
  const r = await romDataFor({ file }, { sharedDir: SHARED_DIR, cacheDir: CACHE_DIR, timeoutMs: 600 });
  assert.ok(Date.now() - t0 > 600, 'took longer than the limit');
  assert.equal(r.failed, null);
  assert.equal(r.header.system, 'gba');
  assert.equal(r.header.code, 'BPRE');
  assert.equal(r.vanilla, false);
});

test('a part of the scan that takes longer than the limit fails it – with the header, "not retail" and why', async () => {
  const file = writeRom('stuck.gba', 3);
  const r = await romDataFor({ file }, { sharedDir: SHARED_DIR, cacheDir: CACHE_DIR, timeoutMs: 100 });
  assert.deepEqual(Object.keys(r).sort(), Object.keys(ROMDATA_NONE).sort());
  assert.equal(r.failed, 'timeout');
  assert.deepEqual(r.header, { system: 'gba', code: 'BPRE', title: 'POKEMON FIRE' });
  assert.equal(r.vanilla, false);
  assert.equal(r.species, null);
});

test('the play view: a failed scan is asked again even when it knows the header; romFeatures reads nothing of a modified ROM it failed on', async () => {
  const { watchRomData } = await import('../web/lib/romdata.mjs');
  const { romFeatures } = await import('../shared/live/features.mjs');
  const { readFileSync } = await import('node:fs');
  const addresses = JSON.parse(readFileSync(new URL('../shared/data/addresses.json', import.meta.url), 'utf8'));
  const header = { system: 'gba', code: 'BPRE', title: 'POKEMON FIRE' };
  const failed = { ...ROMDATA_NONE, header, vanilla: false, failed: 'timeout' };
  const good = { ...ROMDATA_NONE, header, vanilla: false, data: { gen: 3 }, species: { engine: 'expanded', map: [0, 1] } };
  const answers = [failed, failed, good];
  const applied = [];
  let asked = 0;
  await watchRomData('src', (j) => applied.push(j), { retry: [1, 1, 1], wait: async () => {}, get: async () => answers[asked++] });
  assert.equal(asked, 3, 'asked again after each failed scan');
  assert.deepEqual(applied.map((j) => j.failed), ['timeout', 'timeout', null]);
  // the Unbound player of ticket #52: every feature "no" – not FireRed's team and places read from a hack
  assert.ok(Object.values(romFeatures(failed, addresses)).every((v) => v === 'no'));
  // a retail ROM whose scan failed is still read with the app's own tables
  const retail = romFeatures({ ...failed, vanilla: true }, addresses);
  assert.equal(retail.party, 'yes');
  assert.equal(retail.types, 'yes');
});
