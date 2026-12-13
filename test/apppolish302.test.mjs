// 3.0.2 app polish: a 3DS game's save as a download (#66 – a zip of its save folder, `main` byte for byte, for PKHeX /
// Checkpoint, from the run's Files menu and the library), the Play together board's Files menu (#74 – "Last saved in
// the game" and "save in the game first"), the 3DS player without Vulkan (#72 – said, not a silent switch to Azahar),
// Shared World in a DS game of another language (said where the pair's chips are), the session entry of "Save
// diagnostics" (#56: the game file's SHA-1, whether "where you left off" was loaded) and the account at start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { cci } from './fixtures/ctr.mjs';

const DATA = mkdtempSync(join(tmpdir(), 'sls-apppolish-'));
process.env.SLS_DATA_DIR = DATA;
test.after(() => rmSync(DATA, { recursive: true, force: true }));
const { writeZip, listZip, readZipEntry } = await import('../server/lib/zip.mjs');
const I = await import('../server/lib/saveimport.mjs');
const { ctrImportFiles } = await import('../shared/savefile.mjs');
const { saveDirFor } = await import('../server/lib/ctr.mjs');
const { startServer } = await import('../server/app.mjs');
const PT = await import('../shared/playtogether.mjs');

const sha1 = (b) => createHash('sha1').update(b).digest('hex');
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
/** A save's bytes as the games write them: not blank (ctrImportFiles refuses an all-0xFF / all-0 `main`). */
const saveBytes = (n, seed = 1) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed + (i >> 7)) & 0xff);
/** The 3DS player's save folder of `key` with the game's save data folder (data/00000001) of title `low`. */
function ctrArchive(key, low) {
  const p = join(saveDirFor(key), 'Azahar', 'sdmc', 'Nintendo 3DS', '0'.repeat(32), '0'.repeat(32), 'title', '00040000', low, 'data', '00000001');
  mkdirSync(p, { recursive: true });
  return p;
}

test('writeZip: a stored zip that the app\'s own zip reader (and any tool) reads back byte for byte', () => {
  const big = saveBytes(0x65600);
  const zip = writeZip([{ path: 'souldew 2026-11-30 120000/main', bytes: big, mtime: Date.UTC(2026, 10, 30, 12) }, { path: 'Pokémon/ä.txt', bytes: new TextEncoder().encode('hi') }]);
  const f = join(DATA, 'w.zip');
  writeFileSync(f, zip);
  const list = listZip(f);
  assert.deepEqual(list.map((e) => [e.name, e.method, e.uncompSize]), [['souldew 2026-11-30 120000/main', 0, 0x65600], ['Pokémon/ä.txt', 0, 2]]);
  assert.equal(sha1(readZipEntry(f, list[0])), sha1(big));
  assert.equal(new TextDecoder().decode(readZipEntry(f, list[1])), 'hi');
});

test('#66 a 3DS save folder as a zip: one Checkpoint-style folder, `main` byte for byte, souldew\'s import takes it back', () => {
  const archive = ctrArchive('k-export', '00055d00');
  assert.equal(I.ctrSaveExport(null), null);
  assert.equal(I.ctrSaveExport(archive), null, 'a save folder without files: nothing to download');
  const main = saveBytes(0x65600, 7);
  writeFileSync(join(archive, 'main'), main);
  writeFileSync(join(archive, 'extra'), 'more');
  const at = new Date(2026, 10, 30, 14, 5, 9);
  utimesSync(join(archive, 'main'), at, at);
  utimesSync(join(archive, 'extra'), new Date(2026, 0, 1), new Date(2026, 0, 1));
  const out = I.ctrSaveExport(archive);
  assert.equal(out.files, 2);
  assert.equal(out.at, at.getTime(), 'the newest file says when the game saved');
  const f = join(DATA, 'export.zip');
  writeFileSync(f, out.bytes);
  const list = listZip(f);
  assert.deepEqual(list.map((e) => e.name), ['souldew 2026-11-30 140509/main', 'souldew 2026-11-30 140509/extra'], '`main` first, in one folder named after the save');
  assert.equal(sha1(readZipEntry(f, list[0])), sha1(main));
  const back = ctrImportFiles(list.map((e) => ({ path: e.name, bytes: readZipEntry(f, e) })));
  assert.deepEqual(back.files.map((x) => x.path), ['main', 'extra']);
  assert.equal(back.family, 'xy');
  assert.equal(sha1(back.main), sha1(main));
});

test('#66 the download routes: a 3DS run\'s "Save my save file" and the library\'s "Save game file" are the zip; a GBA game\'s SHA-1 for diagnostics', async () => {
  // a 3DS run (Pokémon X) whose player saved once, one that never did, and the same game in the library
  const mk = (id, outputs) => {
    mkdirSync(join(DATA, 'runs', id), { recursive: true });
    writeFileSync(join(DATA, 'runs', id, 'run.json'), JSON.stringify({ id, name: 'X run', mode: 'nuzlocke', players: { p1: { name: 'Ana' } }, game: { id: 'pokemon-x', system: '3ds' }, outputs, createdAt: '2026-11-01' }));
  };
  mk('c3d50001', { p1: { rom: 'Ana - X.3ds' } });
  mk('c3d50002', { p1: { rom: 'Ana - X.3ds' } });
  const main = saveBytes(0x65600, 3);
  writeFileSync(join(ctrArchive('run-c3d50001-p1', '00055d00'), 'main'), main);
  const lib = join(DATA, 'Library');
  mkdirSync(lib, { recursive: true });
  const rom = join(lib, 'Pokemon X.3ds');
  writeFileSync(rom, cci());
  const soloMain = saveBytes(0x65600, 9);
  writeFileSync(join(ctrArchive(rom, '00055d00'), 'main'), soloMain);
  // a GBA game, loose and in a zip, for the session's ROM hash
  const gba = saveBytes(0x40000, 5);
  writeFileSync(join(lib, 'Game.gba'), gba);
  writeFileSync(join(lib, 'Zipped.zip'), writeZip([{ path: 'Game.gba', bytes: gba }]));

  const { server, url } = await startServer({ port: 0, background: false });
  const get = (path, method = 'GET') => fetch(`${url}${path}`, { method, headers: { 'x-soullink': '1' } });
  const zipOf = async (res) => {
    const f = join(DATA, `dl-${Math.random().toString(16).slice(2)}.zip`);
    writeFileSync(f, Buffer.from(await res.arrayBuffer()));
    return listZip(f).map((e) => ({ name: e.name, bytes: readZipEntry(f, e) }));
  };
  try {
    const head = await get('/api/runs/c3d50001/download?what=save&slot=p1', 'HEAD');
    assert.equal(head.status, 200, 'the Files menu asks with HEAD whether there is a save');
    assert.ok(Date.parse(head.headers.get('last-modified')) > 0, '"Last saved in the game" comes from Last-Modified');
    const res = await get('/api/runs/c3d50001/download?what=save&slot=p1');
    assert.match(res.headers.get('content-disposition'), /Ana - X \(3DS save\)\.zip/);
    const files = await zipOf(res);
    assert.equal(files.length, 1);
    assert.match(files[0].name, /^souldew \d{4}-\d\d-\d\d \d{6}\/main$/);
    assert.equal(sha1(files[0].bytes), sha1(main), 'the exported main is the game\'s, byte for byte');
    assert.equal((await get('/api/runs/c3d50002/download?what=save&slot=p1')).status, 404, 'not saved in the game yet: no file (the menu says so)');
    assert.equal((await get('/api/runs/c3d50001/download?what=save&slot=p2')).status, 404, 'a seat without a game');

    const solo = await get(`/api/saves/solo/download?id=${encodeURIComponent(rom)}`);
    assert.equal(solo.status, 200);
    assert.match(solo.headers.get('content-disposition'), /Pokemon X \(3DS save\)\.zip/);
    assert.equal(sha1((await zipOf(solo))[0].bytes), sha1(soloMain));

    const h1 = await (await get(`/api/diagnostics/romhash?rom=${encodeURIComponent(`/api/library/rom?id=${encodeURIComponent(join(lib, 'Game.gba'))}`)}`)).json();
    assert.deepEqual(h1, { sha1: sha1(gba), size: gba.length });
    const h2 = await (await get(`/api/diagnostics/romhash?rom=${encodeURIComponent(`/api/library/rom?id=${encodeURIComponent(`${join(lib, 'Zipped.zip')}::Game.gba`)}`)}`)).json();
    assert.deepEqual(h2, { sha1: sha1(gba), size: gba.length }, 'a game inside a zip: the game\'s hash, not the zip\'s');
    const h3 = await (await get(`/api/diagnostics/romhash?rom=${encodeURIComponent(`/api/library/rom?id=${encodeURIComponent(rom)}`)}`)).json();
    assert.deepEqual(h3, { sha1: null, skipped: '3ds' }, 'a 3DS game (GBs): its own hashes are in the file report');
  } finally {
    server.close();
  }
});

test('#66/#74 the Files menus: the 3DS save in the run and the library, the Play together board, "save in the game first"', () => {
  const board = src('web/views/board.mjs');
  assert.match(board, /export function FilesMenu\(\{ together = false \}\)/);
  assert.match(board, /board\.fileSaveAt/);
  assert.match(board, /board\.fileSaveHint/);
  assert.match(board, /board\.fileSave3ds/);
  const pt = src('web/views/playtogether.mjs');
  assert.match(pt, /import \{[^}]*FilesMenu[^}]*\} from '\.\/board\.mjs'/);
  assert.match(pt, /<\$\{FilesMenu\} together \/>/, 'the Play together board has the Files menu');
  assert.match(src('web/views/library.mjs'), /saveLink\(rom\.id, save, g\.system\)/);
  assert.doesNotMatch(src('web/views/saveimport.mjs'), /!isCtr && last\?\.hasSave/, 'the import dialog offers "Save a copy first" for 3DS too');
});

test('#72 no Vulkan: the start says why, the play view says it where Azahar opens, "Save diagnostics" notes it', () => {
  const app = src('server/app.mjs');
  assert.match(app, /tools\.missing === 'vulkan'\) throw httpError\(409, 'Your graphics driver has no Vulkan', 'ctrNoVulkan'\)/);
  assert.match(src('server/lib/ctr.mjs'), /missing: 'moltenvk'/, 'macOS: a damaged install, not the graphics driver');
  const play = src('web/views/play.mjs');
  assert.match(play, /noVulkan=\$\{status\?\.ctr\?\.missing === 'vulkan' && status\?\.config\?\.emulatorFor\?\.\['3ds'\] !== 'azahar'\}/);
  assert.match(play, /function NoVulkanNote/);
  assert.match(src('web/lib/ui.mjs'), /missing === 'vulkan'\) notes\.push\('3ds: no Vulkan/);
  for (const lang of ['en', 'de', 'fr', 'es', 'it']) {
    const d = JSON.parse(src(`web/i18n/${lang}.json`));
    for (const k of ['err.ctrNoVulkan', 'ctr.noVulkanTitle']) assert.match(d[k] || '', /Vulkan/, `${lang} ${k}`);
    for (const k of ['err.ctrNoVulkan', 'ctr.noVulkanText']) assert.match(d[k] || '', /NVIDIA, AMD/, `${lang} ${k}: where the driver comes from`);
  }
});

test('Shared World in a DS game of another language: the pair\'s chips say no, with the reason – trades and battles stay', () => {
  const g = (code, id = 'pokemon-platinum') => ({ id, root: id, gen: 4, system: 'nds', hack: null, code, quetzal: false });
  assert.deepEqual(PT.linkWith(g('CPUE'), g('CPUE')), { trade: true, battle: true, world: true, why: null });
  assert.deepEqual(PT.linkWith(g('CPUF'), g('CPUF')), { trade: true, battle: true, world: false, why: null, worldWhy: 'language' }, 'two French Platinums (the report: Route 202, nobody seen)');
  assert.equal(PT.linkWith(g('CPUE'), g('CPUD')).worldWhy, 'language', 'one of them is enough');
  assert.equal(PT.linkWith(g('CPUP'), g('CPUE')).world, false, 'English (Europe) has no Shared World addresses either');
  assert.equal(PT.linkWith(g('IPKD', 'pokemon-heartgold'), g('IPGE', 'pokemon-soulsilver')).worldWhy, 'language');
  assert.equal(PT.linkWith(g('CPUF'), g('IPKF', 'pokemon-heartgold')).worldWhy, undefined, 'other maps: the usual reason');
  assert.equal(PT.linkWith({ ...g(null), code: null }, g('CPUE')).world, true, 'no code known (an older partner): not held against it');
  assert.equal(PT.linkWith({ id: 'pokemon-ruby', root: 'pokemon-ruby', gen: 3, system: 'gba', code: 'AXVD' }, { id: 'pokemon-sapphire', root: 'pokemon-sapphire', gen: 3, system: 'gba', code: 'AXPE' }).world, true, 'only the DS');
  assert.match(src('web/views/playtogether.mjs'), /c\.worldWhy === 'language'/);
});

test('#56 the session entry of "Save diagnostics": the game file\'s SHA-1 and whether "where you left off" was loaded', () => {
  const play = src('web/views/play.mjs');
  assert.match(play, /resumed = 'loaded'/);
  assert.match(play, /\/api\/diagnostics\/romhash\?rom=/);
  assert.match(play, /diag\('session', \{ \.\.\.session, romSha1: h\?\.sha1 \|\| null, romSize: h\?\.size \?\? null \}\)/);
  assert.match(play, /run: !!isRun, resumed \}/);
});

test('account at start: "Find a partner" waits until the saved sign-in is read – no "Sign in" for a moment', () => {
  assert.match(src('web/views/findpartner.mjs'), /if \(!acct\.known\) return null;/);
});
