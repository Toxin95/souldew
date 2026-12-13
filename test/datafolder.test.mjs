// Choosing the data folder (Settings › Games › Storage, tickets #38 and the "C: is full" requests): the pointer next to
// the standard folder (server/lib/datamove.mjs startMode), where picked data would go (targetFor), the whole move with a
// fake data folder – copy, byte-for-byte check, switch, a move cut off and resumed, no space, calling it off – removing
// the old copy, keys that stay the same after a move (server/lib/paths.mjs stableKey / currentPath: a library game's
// saves are filed by its path), and the storage overview with its clean-up (server/lib/storage.mjs, /api/storage).
// Every folder here is a fresh temporary one – never the real data folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, statSync, lstatSync, linkSync, symlinkSync, readlinkSync, chmodSync, utimesSync, readdirSync, truncateSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = mkdtempSync(join(tmpdir(), 'sls-datafolder-'));
test.after(() => rmSync(ROOT, { recursive: true, force: true }));

// The server part of this file runs on a data folder that was moved here from OLD (its history says so) – paths.mjs reads
// that at import, like the app does at start.
const OLD = join(ROOT, 'old place', 'SoulLink Studio');
const MOVED = join(ROOT, 'E-drive', 'souldew');
mkdirSync(join(MOVED, 'Library'), { recursive: true });
mkdirSync(join(MOVED, 'runs'), { recursive: true });
writeFileSync(join(MOVED, 'config.json'), '{}');
writeFileSync(join(MOVED, 'data-folder.json'), JSON.stringify({ origin: OLD, previous: [OLD] }));
writeFileSync(join(MOVED, 'Library', 'Pokemon Emerald.gba'), Buffer.alloc(4096, 7));
process.env.SLS_DATA_DIR = MOVED;

const D = await import('../server/lib/datamove.mjs');
const { stableKey, currentPath } = await import('../server/lib/paths.mjs');
const { partOf, storageReport, cleanStorage, ctrBuilds } = await import('../server/lib/storage.mjs');

const sha = (p) => createHash('sha1').update(readFileSync(p)).digest('hex');
let n = 0;
const fresh = (name) => {
  const d = join(ROOT, `${name}-${++n}`);
  mkdirSync(d, { recursive: true });
  return d;
};

/** A data folder as the app leaves it: library, runs (a 3DS game linked from the library), saves, the browser's storage and caches. */
function fakeData(dir) {
  const w = (rel, data) => {
    const p = join(dir, ...rel.split('/'));
    mkdirSync(join(p, '..'), { recursive: true });
    writeFileSync(p, data);
    return p;
  };
  w('config.json', JSON.stringify({ lang: 'de', libraryFolders: [join(dir, 'extra roms'), '/somewhere/else'] }));
  const rom = w('Library/Pokemon Sun.3ds', Buffer.alloc(300000, 3));
  w('Library/Pokemon Red.gb', Buffer.alloc(32768, 1));
  w('extra roms/Pokemon Blue.gb', Buffer.alloc(32768, 2));
  w('runs/abcd0001/run.json', JSON.stringify({ id: 'abcd0001', game: { system: '3ds' }, outputs: { p1: { rom: 'Ana - Sun.3ds' } } }));
  mkdirSync(join(dir, 'runs', 'abcd0001'), { recursive: true });
  linkSync(rom, join(dir, 'runs', 'abcd0001', 'Ana - Sun.3ds')); // (a 3DS game without the randomizer: linked, not copied)
  w('runs/abcd0001/doc.json', '{}');
  w('Saves/0123456789abcdef.sav', Buffer.alloc(8192, 9));
  w('Saves/states/0123456789abcdef-auto.state', Buffer.alloc(50000, 5));
  const acct = w('account.bin', 'secret');
  chmodSync(acct, 0o600);
  w('Local Storage/leveldb/000003.log', 'localStorage');
  w('IndexedDB/http_localhost_47390.indexeddb.leveldb/CURRENT', 'MANIFEST-000001');
  w('Cache/Cache_Data/data_0', Buffer.alloc(9000)); // the browser's cache: never copied
  w('GPUCache/data_1', Buffer.alloc(100));
  w('cache/tmp/half-unzipped.bin', Buffer.alloc(100)); // a work folder: never copied
  w('cache/romloc/abc.json', '{}');
  w('tools/emulators/mgba/mGBA.app/Contents/MacOS/mGBA', '#!/bin/sh');
  try {
    symlinkSync('mGBA', join(dir, 'tools', 'emulators', 'mgba', 'mGBA.app', 'Contents', 'MacOS', 'current'));
  } catch {
    // no links without extra rights (Windows)
  }
  const st = statSync(join(dir, 'Library', 'Pokemon Red.gb'));
  w('library-index.json', JSON.stringify({ [`${join(dir, 'Library', 'Pokemon Red.gb')}|${st.size}|${st.mtimeMs}`]: { crc: 'AAAA' }, '/somewhere/else/x.gb|1|2': { crc: 'BBBB' } }));
  return dir;
}
const filesOf = (dir) => {
  const out = [];
  const walk = (rel) => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r);
      else out.push(r);
    }
  };
  walk('');
  return out.sort();
};

// ---- paths: keys that survive a move -----------------------------------------------------------------------------------

test('stableKey: a library game\'s key is the same before and after any move; currentPath reads an old path as the file now', () => {
  // (real absolute paths of this system: a Windows data folder always has its drive – C:\Users\… –, as the app's do)
  const P = (s) => (process.platform === 'win32' ? `C:${s.replaceAll('/', '\\')}` : s);
  const h = { origin: P('/Users/a/Library/Application Support/SoulLink Studio'), previous: [P('/Users/a/Library/Application Support/SoulLink Studio'), P('/Volumes/USB/souldew')] };
  const now = P('/Volumes/SSD/souldew');
  const old = P('/Users/a/Library/Application Support/SoulLink Studio/Library/Emerald.gba');
  assert.equal(stableKey(P('/Volumes/SSD/souldew/Library/Emerald.gba'), h, now), old);
  assert.equal(stableKey(`${P('/Volumes/USB/souldew/Library/Emerald.gba')}|patch1`, h, now), `${old}|patch1`);
  assert.equal(stableKey(old, h, now), old);
  assert.equal(stableKey('run-abcd0001-p1', h, now), 'run-abcd0001-p1');
  assert.equal(stableKey(P('/Users/a/ROMs/Emerald.gba'), h, now), P('/Users/a/ROMs/Emerald.gba'), 'a game outside the data folder keeps its key');
  assert.equal(stableKey(P('/Volumes/SSD/souldew/Library/x.gba'), { origin: null, previous: [] }, now), P('/Volumes/SSD/souldew/Library/x.gba'), 'a folder that never moved: unchanged');
  // (a folder whose name only starts the same is another folder)
  assert.equal(stableKey(P('/Volumes/USB/souldew2/Library/x.gba'), h, now), P('/Volumes/USB/souldew2/Library/x.gba'));
  assert.equal(currentPath(`${old}::inner.gba`, h, now), `${P('/Volumes/SSD/souldew/Library/Emerald.gba')}::inner.gba`);
  assert.equal(currentPath(P('/Volumes/USB/souldew/Library/a.nds'), h, now), P('/Volumes/SSD/souldew/Library/a.nds'));
  assert.equal(currentPath(P('/Users/a/ROMs/a.nds'), h, now), P('/Users/a/ROMs/a.nds'));
  if (process.platform === 'win32') {
    // Windows names ignore case and take either slash: the same folder however the page wrote it
    assert.equal(stableKey('c:/volumes/ssd/SOULDEW/Library/Emerald.gba', h, now), `${P('/Users/a/Library/Application Support/SoulLink Studio')}\\Library/Emerald.gba`);
  }
});

test('the server on a moved folder: saves, save states and the 3DS save folder of a library game stay where they were filed', async () => {
  const { librarySavePath, startServer } = await import('../server/app.mjs');
  const { saveDirFor } = await import('../server/lib/ctr.mjs');
  const { nativeSaveDir } = await import('../server/lib/native.mjs');
  const { resolveId } = await import('../server/lib/library.mjs');
  const oldId = join(OLD, 'Library', 'Pokemon Emerald.gba');
  const newId = join(MOVED, 'Library', 'Pokemon Emerald.gba');
  // the key the old folder filed the save under: sha1 of the path as it was there
  const before = createHash('sha1').update(oldId).digest('hex').slice(0, 16);
  assert.equal(librarySavePath(newId), join(MOVED, 'Saves', `${before}.sav`));
  assert.equal(librarySavePath(oldId), librarySavePath(newId), 'an id the page or a run still has from before');
  assert.equal(saveDirFor(newId), saveDirFor(oldId));
  assert.ok(saveDirFor(newId).endsWith(before));
  assert.equal(nativeSaveDir(newId), nativeSaveDir(oldId));
  // a library id from before the move is the file in its new place
  assert.equal(resolveId(oldId).abs, newId);
  assert.equal(resolveId(`${oldId}`).abs, resolveId(newId).abs);
  // and the page's save route finds the save under the old id
  mkdirSync(join(MOVED, 'Saves'), { recursive: true });
  writeFileSync(librarySavePath(newId), Buffer.alloc(128, 4));
  const { server, url } = await startServer({ port: 0, background: false });
  try {
    for (const id of [oldId, newId]) {
      const r = await fetch(`${url}/api/saves/solo?id=${encodeURIComponent(id)}`, { headers: { 'x-soullink': '1' } });
      assert.equal(r.status, 200, id);
      assert.equal(Buffer.from(await r.arrayBuffer()).length, 128);
    }
  } finally {
    server.close();
  }
});

// ---- the pointer ----------------------------------------------------------------------------------------------------

test('startMode: no pointer = the standard folder; a chosen folder; a move first; a missing folder is asked about, never started empty', () => {
  const appData = fresh('appdata');
  const def = join(appData, 'SoulLink Studio');
  assert.deepEqual(D.startMode({ appData, defaultDir: def }).dir, def);
  // a pointer that can't be read (cut off by a power cut, edited by hand): asked about – never a quiet start from the
  // standard folder while the data may be elsewhere
  for (const junk of ['{ not json', '', 'null', '[]', JSON.stringify({ dir: 'relative/dir' }), JSON.stringify({ dir: null, move: { from: 'a', to: 'b' } })]) {
    writeFileSync(join(appData, D.POINTER_FILE), junk);
    assert.deepEqual([D.startMode({ appData, defaultDir: def }).mode, D.startMode({ appData, defaultDir: def }).broken], ['missing', true], junk);
  }
  D.writePointer(appData, { dir: null });
  assert.deepEqual([D.startMode({ appData, defaultDir: def }).mode, D.startMode({ appData, defaultDir: def }).dir], ['normal', def], 'a pointer that says "the standard folder"');
  assert.deepEqual(readdirSync(appData), [D.POINTER_FILE], 'written whole, no temporary file left');
  const ext = fresh('ext');
  writeFileSync(join(ext, 'config.json'), '{}');
  D.writePointer(appData, { dir: ext });
  assert.deepEqual([D.startMode({ appData, defaultDir: def }).mode, D.startMode({ appData, defaultDir: def }).dir], ['normal', ext]);
  // the drive isn't plugged in
  D.writePointer(appData, { dir: join(ROOT, 'unplugged', 'souldew') });
  assert.equal(D.startMode({ appData, defaultDir: def }).mode, 'missing');
  // an empty folder there (the drive is back, the folder was emptied by hand) is no data folder either
  const empty = fresh('emptied');
  D.writePointer(appData, { dir: empty });
  assert.equal(D.startMode({ appData, defaultDir: def }).mode, 'missing');
  D.writePointer(appData, { dir: ext, move: { from: ext, to: join(ROOT, 'x'), at: 1 } });
  assert.equal(D.startMode({ appData, defaultDir: def }).mode, 'move');
});

// ---- where the data goes --------------------------------------------------------------------------------------------

test('targetFor: an empty or new folder takes the data itself, one with files gets a "souldew" folder; no nesting, no network, souldew data is offered', () => {
  const from = fakeData(fresh('data'));
  const empty = fresh('empty');
  writeFileSync(join(empty, '.DS_Store'), 'x'); // (the system's own bits don't count)
  assert.deepEqual(D.targetFor({ from, picked: empty }), { ok: true, to: empty, reason: null });
  assert.equal(D.targetFor({ from, picked: join(empty, 'new folder') }).to, join(empty, 'new folder'));
  const busy = fresh('games');
  writeFileSync(join(busy, 'notes.txt'), 'mine');
  assert.deepEqual(D.targetFor({ from, picked: busy }), { ok: true, to: join(busy, 'souldew'), reason: null });
  mkdirSync(join(busy, 'souldew'));
  writeFileSync(join(busy, 'souldew', 'other.txt'), 'x');
  assert.equal(D.targetFor({ from, picked: busy }).reason, 'notEmpty');
  assert.equal(D.targetFor({ from, picked: from }).reason, 'same');
  assert.equal(D.targetFor({ from, picked: join(from, 'Library') }).reason, 'inside');
  assert.equal(D.targetFor({ from, picked: join(from, 'newsub') }).reason, 'inside');
  assert.equal(D.targetFor({ from, picked: join(from, '..') }).reason, null, 'its parent with files: a souldew folder next to it');
  const other = fresh('otherdata');
  writeFileSync(join(other, 'config.json'), '{}');
  assert.equal(D.targetFor({ from, picked: other }).reason, 'hasData');
  writeFileSync(join(other, D.MOVED_AWAY_FILE), JSON.stringify({ to: from, at: 1 }));
  assert.equal(D.targetFor({ from, picked: other }).reason, 'oldCopy');
  assert.equal(D.targetFor({ from, picked: '\\\\server\\share\\souldew', platform: 'win32' }).reason, 'network');
  assert.equal(D.targetFor({ from, picked: 'relative' }).reason, 'notWritable');
  assert.equal(D.isFsRoot('/'), true);
  assert.equal(D.isFsRoot(from), false);
});

// ---- the move -------------------------------------------------------------------------------------------------------

test('the move: every file copied and checked, the browser\'s caches left out, links kept, then the pointer switches – the old folder untouched', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  const before = Object.fromEntries(filesOf(from).map((f) => [f, sha(join(from, f))]));
  const to = join(fresh('drive'), 'souldew');
  D.writePointer(appData, { move: { from, to, at: 1 } });
  const phases = new Set();
  const r = await D.performMove({ appData, defaultDir: from, from, to, onProgress: (p) => phases.add(p.phase) });
  assert.deepEqual([...phases].filter((p) => p !== 'plan'), ['copy', 'verify', 'finish']);
  // the switch
  assert.deepEqual(D.readPointer(appData), { dir: to, previous: from, move: null, broken: false });
  assert.equal(D.startMode({ appData, defaultDir: from }).dir, to);
  // every file of the data folder, byte for byte – not the caches
  for (const [f, h] of Object.entries(before)) {
    if (/^(Cache\/Cache_Data|GPUCache)\//i.test(f) || /^cache\/tmp\//i.test(f)) {
      assert.ok(!existsSync(join(to, f)), `${f} not copied`);
      continue;
    }
    if (f === 'library-index.json' || f === 'config.json') continue; // (rewritten for the new place, below)
    assert.equal(sha(join(to, f)), h, f);
  }
  // the library's 3DS game and its run's copy are still one file (no second 3 GB)
  assert.equal(statSync(join(to, 'Library', 'Pokemon Sun.3ds')).ino, statSync(join(to, 'runs', 'abcd0001', 'Ana - Sun.3ds')).ino);
  assert.equal(r.bytes < Object.keys(before).length * 400000, true);
  if (process.platform !== 'win32') assert.equal(statSync(join(to, 'account.bin')).mode & 0o777, 0o600, 'a private file stays private');
  // the folder's history, the list of copied files, the old folder's note
  assert.deepEqual(JSON.parse(readFileSync(join(to, D.HISTORY_FILE), 'utf8')).origin, from);
  assert.ok(JSON.parse(readFileSync(join(to, D.MOVED_FILE), 'utf8')).files.some(([rel]) => rel === 'Saves/0123456789abcdef.sav'));
  assert.equal(D.movedAway(from).to, to);
  // the library index and the included folder inside the data folder follow it
  const idx = JSON.parse(readFileSync(join(to, 'library-index.json'), 'utf8'));
  assert.ok(Object.keys(idx).some((k) => k.startsWith(`${join(to, 'Library', 'Pokemon Red.gb')}|32768|`)), Object.keys(idx).join(', '));
  assert.ok('/somewhere/else/x.gb|1|2' in idx);
  assert.deepEqual(JSON.parse(readFileSync(join(to, 'config.json'), 'utf8')).libraryFolders, [join(to, 'extra roms'), '/somewhere/else']);
  // the old folder is as it was (plus its note)
  for (const [f, h] of Object.entries(before)) assert.equal(sha(join(from, f)), h, `old ${f}`);
  assert.ok(!existsSync(join(to, D.MOVE_MARK)));
  // a second move's history keeps the first place as the origin
  const third = join(fresh('drive3'), 'souldew');
  await D.performMove({ appData, defaultDir: from, from: to, to: third });
  const h3 = JSON.parse(readFileSync(join(third, D.HISTORY_FILE), 'utf8'));
  assert.equal(h3.origin, from);
  assert.deepEqual(h3.previous, [from, to], 'every earlier place: ids from any of them still resolve');
  assert.equal(D.readPointer(appData).dir, third);
});

test('a move cut off halfway goes on where it was; a copy that went wrong is found by the check and copied again', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  const to = join(fresh('drive'), 'souldew');
  D.writePointer(appData, { move: { from, to, at: 1 } });
  // the app (or the computer) stops after a few files
  const ac = new AbortController();
  let copied = 0;
  await assert.rejects(D.performMove({ appData, defaultDir: from, from, to, signal: ac.signal, onProgress: (p) => {
    if (p.phase === 'copy' && ++copied >= 2) ac.abort();
  } }), { code: 'cancelled' });
  assert.equal(D.readPointer(appData).move.to, to, 'still a move to finish – the next start does it');
  assert.equal(D.startMode({ appData, defaultDir: from }).mode, 'move');
  // a file that was copied wrong but kept its size and time (a flaky drive): the check catches it
  const plan = await D.planCopy(from);
  assert.ok(await D.presentBytes(plan, to) > 0, 'part of it is there already');
  const sav = join(to, 'Saves', '0123456789abcdef.sav');
  if (!existsSync(sav)) {
    mkdirSync(join(to, 'Saves'), { recursive: true });
    writeFileSync(sav, Buffer.alloc(8192, 9));
  }
  const st = statSync(join(from, 'Saves', '0123456789abcdef.sav'));
  writeFileSync(sav, Buffer.alloc(8192, 0)); // same size, other bytes
  utimesSync(sav, st.atime, st.mtime);
  await D.performMove({ appData, defaultDir: from, from, to });
  assert.equal(sha(sav), sha(join(from, 'Saves', '0123456789abcdef.sav')));
  assert.equal(D.readPointer(appData).dir, to);
});

test('no space: nothing is copied and the old folder stays in use; calling a move off removes only what it copied', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  const to = join(fresh('drive'), 'souldew');
  D.writePointer(appData, { move: { from, to, at: 1 } });
  await assert.rejects(D.performMove({ appData, defaultDir: from, from, to, free: () => 1000 }), (e) => e.code === 'space' && e.need > 300000 && e.free === 1000);
  assert.ok(!existsSync(to));
  // half copied, then called off ("Keep the old folder")
  const ac = new AbortController();
  await assert.rejects(D.performMove({ appData, defaultDir: from, from, to, signal: ac.signal, onProgress: (p) => p.phase === 'copy' && ac.abort() }), { code: 'cancelled' });
  writeFileSync(join(to, 'my own file.txt'), 'not souldew\'s'); // (something the player put there meanwhile)
  await D.cancelMove({ appData, from, to });
  assert.deepEqual(D.readPointer(appData), { dir: null, previous: null, move: null, broken: false });
  assert.deepEqual(filesOf(to), ['my own file.txt'], 'only souldew\'s files went');
  assert.equal(D.startMode({ appData, defaultDir: from }).dir, from);
  // a folder without this move's mark is never touched
  assert.equal(await D.discardCopy({ from, to: fresh('unmarked') }), false);
});

test('removing the old copy: only the files the move copied, only unchanged ones; the folder goes when nothing else is in it', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  const to = join(fresh('drive'), 'souldew');
  await D.performMove({ appData, defaultDir: from, from, to });
  const info = D.oldCopyInfo(to);
  assert.equal(info.from, from);
  assert.ok(info.bytes > 300000);
  // something of the player's in the old folder, and a file changed after the move
  writeFileSync(join(from, 'Library', 'notes.txt'), 'mine');
  writeFileSync(join(from, 'Saves', '0123456789abcdef.sav'), Buffer.alloc(100));
  const r = await D.removeOldCopy({ dataDir: to, appData });
  assert.equal(r.kept, 1);
  assert.equal(r.folderGone, false);
  assert.deepEqual(filesOf(from), ['Library/notes.txt', 'Saves/0123456789abcdef.sav']);
  assert.equal(D.readPointer(appData).previous, null);
  assert.equal(D.oldCopyInfo(to), null);
  await assert.rejects(D.removeOldCopy({ dataDir: to, appData }), { code: 'noOldCopy' });
  // the new folder is whole
  assert.equal(sha(join(to, 'Saves', '0123456789abcdef.sav')), createHash('sha1').update(Buffer.alloc(8192, 9)).digest('hex'));
  // a clean old folder goes completely – caches and all
  const appData2 = fresh('appdata');
  const from2 = fakeData(join(appData2, 'SoulLink Studio'));
  const to2 = join(fresh('drive'), 'souldew');
  await D.performMove({ appData: appData2, defaultDir: from2, from: from2, to: to2 });
  const r2 = await D.removeOldCopy({ dataDir: to2, appData: appData2 });
  assert.equal(r2.kept, 0);
  assert.equal(r2.folderGone, true);
  assert.ok(!existsSync(from2));
  assert.ok(existsSync(join(appData2, D.POINTER_FILE)), 'the pointer next to it stays');
  // a hand-edited list that points at the new folder itself is refused
  writeFileSync(join(to2, D.MOVED_FILE), JSON.stringify({ from: to2, files: [['config.json', 1]] }));
  await assert.rejects(D.removeOldCopy({ dataDir: to2 }), { code: 'noOldCopy' });
  writeFileSync(join(to2, D.MOVED_FILE), JSON.stringify({ from: join(to2, 'Library'), files: [['x', 1]] }));
  await assert.rejects(D.removeOldCopy({ dataDir: to2 }), { code: 'noOldCopy' });
  assert.ok(existsSync(join(to2, 'config.json')));
});

// ---- storage ---------------------------------------------------------------------------------------------------------

test('storage: each part of the data folder, a linked 3DS game counted once, ended runs\' 3DS games; the cache and deleted runs cleaned up', async () => {
  const dir = fakeData(fresh('data'));
  const runsDir = join(dir, 'runs');
  mkdirSync(join(runsDir, '.trash', 'dead0001-2026'), { recursive: true });
  writeFileSync(join(runsDir, '.trash', 'dead0001-2026', 'game.cxi'), Buffer.alloc(70000));
  mkdirSync(join(runsDir, 'abcd0002'), { recursive: true });
  writeFileSync(join(runsDir, 'abcd0002', 'Tim - UM.cxi'), Buffer.alloc(120000));
  const runs = [
    { id: 'abcd0001', game: { system: '3ds' }, outputs: { p1: { rom: 'Ana - Sun.3ds' } }, ended: false },
    { id: 'abcd0002', game: { system: '3ds' }, outputs: { p1: { rom: 'Tim - UM.cxi' }, p2: { rom: '../../config.json' } }, ended: true },
  ];
  assert.deepEqual(ctrBuilds(runs, dir, runsDir).map((b) => b.rel), ['runs/abcd0001/Ana - Sun.3ds', 'runs/abcd0002/Tim - UM.cxi']);
  assert.equal(partOf('runs/.trash/x/run.json'), 'trash');
  assert.equal(partOf('ctr/saves/abc/x'), 'saves');
  assert.equal(partOf('Local Storage/leveldb/1.log'), 'other');
  const r = await storageReport({ dataDir: dir, runsDir, runs });
  assert.equal(r.parts.library, 300000 + 32768);
  assert.equal(r.parts.builds3ds, 120000, 'the linked Sun counts once (in the library)');
  assert.equal(r.sharedBuilds3ds, 300000);
  assert.equal(r.endedBuilds3ds, 120000);
  assert.equal(r.parts.trash, 70000);
  assert.equal(r.parts.saves, 8192 + 50000);
  assert.equal(r.parts.cache, 100 + 2);
  assert.equal(r.total, Object.values(r.parts).reduce((a, b) => a + b, 0));
  const c = await cleanStorage(['cache', 'trash', 'Library'], { dataDir: dir, runsDir, cacheDir: join(dir, 'cache'), runs });
  assert.equal(c.freed, 70000 + 102);
  assert.ok(existsSync(join(dir, 'cache')) && existsSync(join(runsDir, '.trash')), 'the folders stay');
  assert.equal(c.report.parts.cache + c.report.parts.trash, 0);
  assert.ok(existsSync(join(dir, 'Library', 'Pokemon Red.gb')), 'never anything but the cache and the deleted runs');
});

test('/api/storage: the parts and the free space; cleaning up takes only the cache and deleted runs', async () => {
  const { startServer } = await import('../server/app.mjs');
  mkdirSync(join(MOVED, 'cache', 'sprites'), { recursive: true });
  writeFileSync(join(MOVED, 'cache', 'sprites', '1.png'), Buffer.alloc(2048));
  const { server, url } = await startServer({ port: 0, background: false });
  const h = { 'content-type': 'application/json', 'x-soullink': '1' };
  try {
    const r = await (await fetch(`${url}/api/storage?fresh=1`, { headers: h })).json();
    assert.equal(r.dataDir, MOVED);
    assert.ok(r.parts.library >= 4096 && r.parts.cache >= 2048, JSON.stringify(r.parts));
    assert.deepEqual(r.cleanable, ['cache', 'trash']);
    assert.equal(typeof r.free, 'number');
    const bad = await fetch(`${url}/api/storage/clean`, { method: 'POST', headers: h, body: JSON.stringify({ what: ['Library'] }) });
    assert.equal(bad.status, 400);
    const c = await (await fetch(`${url}/api/storage/clean`, { method: 'POST', headers: h, body: JSON.stringify({ what: ['cache'] }) })).json();
    assert.ok(c.freed >= 2048);
    assert.equal(c.parts.cache, 0);
    assert.ok(existsSync(join(MOVED, 'Library', 'Pokemon Emerald.gba')));
  } finally {
    server.close();
  }
});

// ---- review round: what a careful move also has to get right ----------------------------------------------------------

test('removing the old copy keeps a file that changed after the move (same size), and one the new folder no longer has', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  mkdirSync(join(from, 'runs', 'abcd0003'), { recursive: true });
  writeFileSync(join(from, 'runs', 'abcd0003', 'Ana - Red.sav'), Buffer.alloc(32768, 1));
  const to = join(fresh('drive'), 'souldew');
  await D.performMove({ appData, defaultDir: from, from, to });
  const moved = JSON.parse(readFileSync(join(to, D.MOVED_FILE), 'utf8'));
  const entry = moved.files.find(([rel]) => rel === 'Saves/0123456789abcdef.sav');
  assert.equal(typeof entry[2], 'number', 'its time');
  assert.match(entry[3], /^[0-9a-f]{40}$/, 'its SHA-1 (a small file)');
  // the old folder's battery save played on afterwards (an older souldew, "Use the standard folder"): same size, new time
  const sav = join(from, 'Saves', '0123456789abcdef.sav');
  writeFileSync(sav, Buffer.alloc(8192, 0x42));
  // the same size AND its old time, other bytes: the SHA-1 catches it
  const state = join(from, 'Saves', 'states', '0123456789abcdef-auto.state');
  const st = statSync(state);
  writeFileSync(state, Buffer.alloc(50000, 0x43));
  utimesSync(state, st.atime, st.mtime);
  // a run the new folder doesn't have at all any more (folder and file gone there): its old file stays too
  rmSync(join(to, 'runs', 'abcd0003'), { recursive: true });
  // a file the app rotated away in the new folder (its folder is still there): that one may go
  rmSync(join(to, 'Local Storage', 'leveldb', '000003.log'));
  const r = await D.removeOldCopy({ dataDir: to, appData });
  assert.equal(r.kept, 3);
  assert.equal(r.folderGone, false);
  assert.deepEqual(filesOf(from), ['Saves/0123456789abcdef.sav', 'Saves/states/0123456789abcdef-auto.state', 'runs/abcd0003/Ana - Red.sav']);
  assert.equal(readFileSync(sav)[0], 0x42);
});

test('links inside the data folder: a folder link stays a folder link, one into the old folder leads into the new one', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  const elsewhere = fresh('roms-on-another-drive');
  writeFileSync(join(elsewhere, 'Pokemon Gold.gbc'), Buffer.alloc(2048, 6));
  try {
    symlinkSync(elsewhere, join(from, 'More games'), 'dir');
    symlinkSync(join(from, 'Library', 'Pokemon Red.gb'), join(from, 'runs', 'abcd0001', 'red-link.gb'));
    symlinkSync('../../Library/Pokemon Red.gb', join(from, 'runs', 'abcd0001', 'red-rel.gb'));
  } catch {
    return; // no links without extra rights here (Windows without developer mode)
  }
  const to = join(fresh('drive'), 'souldew');
  await D.performMove({ appData, defaultDir: from, from, to });
  assert.ok(lstatSync(join(to, 'More games')).isSymbolicLink());
  assert.ok(statSync(join(to, 'More games')).isDirectory(), 'still a folder behind it');
  assert.deepEqual(readdirSync(join(to, 'More games')), ['Pokemon Gold.gbc']);
  assert.equal(readlinkSync(join(to, 'runs', 'abcd0001', 'red-link.gb')), join(to, 'Library', 'Pokemon Red.gb'), 'absolute into the old folder → the new one');
  // (relative, as it was – Windows reads it back with its own separators)
  assert.equal(readlinkSync(join(to, 'runs', 'abcd0001', 'red-rel.gb')), join('..', '..', 'Library', 'Pokemon Red.gb'));
  assert.equal(readFileSync(join(to, 'runs', 'abcd0001', 'red-rel.gb')).length, 32768);
  // removing the old copy takes the links, never what they lead to
  await D.removeOldCopy({ dataDir: to, appData });
  assert.ok(!existsSync(from));
  assert.deepEqual(readdirSync(elsewhere), ['Pokemon Gold.gbc']);
  assert.equal(readFileSync(join(to, 'runs', 'abcd0001', 'red-link.gb')).length, 32768, 'the link works without the old folder');
  assert.equal(readFileSync(join(to, 'runs', 'abcd0001', 'red-rel.gb')).length, 32768);
  assert.equal(D.linkTarget({ target: '/x/y' }, from, to), '/x/y');
  assert.equal(D.linkTarget({ target: from }, from, to), to);
});

test('a target that is the data folder through a link is refused – by where the names really lead, not only by name', async () => {
  const from = fakeData(fresh('data'));
  const alias = join(fresh('alias'), 'same');
  try {
    symlinkSync(from, alias, 'dir');
  } catch {
    return;
  }
  assert.equal(D.nesting(from, alias), 'same');
  assert.equal(D.nesting(from, join(alias, 'Library', 'x')), 'inside');
  assert.equal(D.targetFor({ from, picked: join(alias, 'sub') }).reason, 'inside');
  await assert.rejects(D.performMove({ appData: fresh('appdata'), defaultDir: from, from, to: join(alias, 'new') }), { code: 'target' });
  assert.equal(D.nesting(from, fresh('other')), null);
});

test('a copy that went wrong in a file with two names: the check copies the whole group again, both names one good file', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  const to = join(fresh('drive'), 'souldew');
  const ac = new AbortController();
  await assert.rejects(D.performMove({ appData, defaultDir: from, from, to, signal: ac.signal, onProgress: (p) => p.phase === 'verify' && ac.abort() }), { code: 'cancelled' });
  // the library's 3DS game (first name) went wrong but kept its size and time – its run copy is a second name of it
  const first = join(to, 'Library', 'Pokemon Sun.3ds');
  const st = statSync(join(from, 'Library', 'Pokemon Sun.3ds'));
  rmSync(join(to, 'runs', 'abcd0001', 'Ana - Sun.3ds'));
  writeFileSync(first, Buffer.alloc(300000, 0));
  utimesSync(first, st.atime, st.mtime);
  linkSync(first, join(to, 'runs', 'abcd0001', 'Ana - Sun.3ds'));
  await D.performMove({ appData, defaultDir: from, from, to });
  const want = sha(join(from, 'Library', 'Pokemon Sun.3ds'));
  assert.equal(sha(first), want);
  assert.equal(sha(join(to, 'runs', 'abcd0001', 'Ana - Sun.3ds')), want);
  assert.equal(statSync(first).ino, statSync(join(to, 'runs', 'abcd0001', 'Ana - Sun.3ds')).ino);
});

test('A → B → C: the old copies of both earlier places are offered and removed', async () => {
  const appData = fresh('appdata');
  const a = fakeData(join(appData, 'SoulLink Studio'));
  const b = join(fresh('driveB'), 'souldew');
  const c = join(fresh('driveC'), 'souldew');
  await D.performMove({ appData, defaultDir: a, from: a, to: b });
  await D.performMove({ appData, defaultDir: a, from: b, to: c });
  const info = D.oldCopyInfo(c);
  assert.deepEqual(info.froms, [b, a]);
  assert.ok(info.bytes > 2 * 300000);
  const r = await D.removeOldCopy({ dataDir: c, appData });
  assert.equal(r.kept, 0);
  assert.equal(r.folderGone, true);
  assert.ok(!existsSync(a) && !existsSync(b));
  assert.equal(D.oldCopyInfo(c), null);
  assert.equal(sha(join(c, 'Saves', '0123456789abcdef.sav')), createHash('sha1').update(Buffer.alloc(8192, 9)).digest('hex'));
});

test('removing the old copy: the browser\'s Cache_Data goes in every spelling of its folder (Linux: "Cache" next to souldew\'s "cache") – a player\'s file there stays, a linked cache folder is never followed', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  // (on a disk that tells case apart – Linux – these are folders of their own next to "cache"; elsewhere the same one)
  mkdirSync(join(from, 'CACHE', 'upr-work'), { recursive: true });
  writeFileSync(join(from, 'CACHE', 'upr-work', 'half.bin'), Buffer.alloc(10));
  mkdirSync(join(from, 'Cache', 'tmp'), { recursive: true });
  writeFileSync(join(from, 'Cache', 'tmp', 'part.bin'), Buffer.alloc(10));
  const to = join(fresh('drive'), 'souldew');
  await D.performMove({ appData, defaultDir: from, from, to });
  assert.deepEqual(filesOf(to).filter((f) => /cache_data|upr-work|^cache\/tmp\//i.test(f)), [], 'never copied');
  assert.ok(existsSync(join(to, 'cache', 'romloc', 'abc.json')), 'souldew\'s own cache is copied');
  writeFileSync(join(from, 'Cache', 'mine.txt'), 'mine'); // (put there after the move: never copied, so never removed)
  const r = await D.removeOldCopy({ dataDir: to, appData });
  assert.equal(r.folderGone, false);
  assert.deepEqual(filesOf(from), ['Cache/mine.txt'], 'the browser\'s cache and the work folders went, whatever they were spelled');
  // a cache folder that is a link to somewhere else: what is behind it is never touched
  const old = fresh('old-linked-cache');
  const outside = fresh('outside');
  mkdirSync(join(outside, 'Cache_Data'));
  writeFileSync(join(outside, 'Cache_Data', 'keep.bin'), 'x');
  try {
    symlinkSync(outside, join(old, 'Cache'), process.platform === 'win32' ? 'junction' : 'dir');
  } catch {
    return;
  }
  const now = fresh('new');
  writeFileSync(join(now, D.MOVED_FILE), JSON.stringify({ from: old, files: [] }));
  const r2 = await D.removeOldCopy({ dataDir: now });
  assert.equal(r2.folderGone, false);
  assert.ok(existsSync(join(outside, 'Cache_Data', 'keep.bin')));
});

test('a move whose drive is gone (unplugged, an unmounted mount point) makes nothing; a FAT32 drive is said before copying', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  const drive = fresh('usb');
  const to = join(drive, 'souldew');
  const entry = D.moveEntry(from, to);
  assert.equal(entry.anchor, drive);
  assert.ok(entry.dev);
  D.writePointer(appData, { move: entry });
  assert.deepEqual(D.readPointer(appData).move, entry, 'kept in the pointer');
  // the drive was a different one when the move was asked for (now an empty mount point on the system drive)
  await assert.rejects(D.performMove({ appData, defaultDir: from, from, to, anchor: drive, dev: '12345' }), { code: 'gone' });
  rmSync(drive, { recursive: true });
  await assert.rejects(D.performMove({ appData, defaultDir: from, from, to, anchor: drive, dev: entry.dev }), { code: 'gone' });
  assert.ok(!existsSync(to), 'nothing made');
  // FAT32: no file over 4 GB – a big game in the library is said before anything is copied
  const big = join(from, 'Library', 'Pokemon Ultra Moon.3ds');
  writeFileSync(big, '');
  truncateSync(big, D.FAT_MAX + 1); // (sparse: nothing is written)
  const to2 = join(fresh('fat'), 'souldew');
  await assert.rejects(D.performMove({ appData, defaultDir: from, from, to: to2, fat: () => true, free: () => 1e15 }), (e) => e.code === 'tooBig');
  assert.ok(!existsSync(to2));
  rmSync(big);
  // what the system says about the drive
  const mount = { stdout: '/dev/disk3s5 on /System/Volumes/Data (apfs, local)\n/dev/disk4s1 on /Volumes/USB STICK (msdos, local, nodev)\n' };
  assert.equal(D.onFatDrive('/Volumes/USB STICK/games', { platform: 'darwin', run: () => mount }), true);
  assert.equal(D.onFatDrive('/System/Volumes/Data/x', { platform: 'darwin', run: () => mount }), false);
  assert.equal(D.onFatDrive('E:\\souldew', { platform: 'win32', run: () => ({ stdout: 'Volume Name : USB\nFile System Name : FAT32\n' }) }), true);
  assert.equal(D.onFatDrive('E:\\souldew', { platform: 'win32', run: () => ({ stdout: 'File System Name : NTFS\n' }) }), false);
  assert.equal(D.onFatDrive('/media/usb', { platform: 'linux', statfs: () => ({ type: 0x4d44 }) }), true);
  assert.equal(D.onFatDrive('/media/usb', { platform: 'linux', statfs: () => ({ type: 0xef53 }) }), false);
});

test('every copied file is flushed to the disk before the switch; the pointer is written whole', async () => {
  const appData = fresh('appdata');
  const from = fakeData(join(appData, 'SoulLink Studio'));
  const to = join(fresh('drive'), 'souldew');
  const synced = [];
  let pointerAtSync = null;
  await D.performMove({ appData, defaultDir: from, from, to, sync: async (p) => {
    synced.push(p);
    pointerAtSync ??= D.readPointer(appData);
  } });
  const plan = await D.planCopy(from);
  for (const f of plan.files.filter((x) => !x.hard && x.rel !== D.MOVED_AWAY_FILE)) assert.ok(synced.includes(join(to, ...f.rel.split('/'))), f.rel);
  assert.equal(pointerAtSync.dir, null, 'flushed while the old folder was still the one in use');
  assert.equal(D.readPointer(appData).dir, to);
  D.writeFileDurable(join(appData, 'x.json'), '{"a":1}');
  assert.equal(readFileSync(join(appData, 'x.json'), 'utf8'), '{"a":1}');
  assert.deepEqual(readdirSync(appData).sort(), [D.POINTER_FILE, 'SoulLink Studio', 'x.json'].sort());
});
