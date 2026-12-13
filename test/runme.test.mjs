// Ticket #58 (29.11.): a run folder copied from a Mac to a fresh Windows install "loses all progress". Which player
// plays on a computer lived only in the page's storage (sl-me-<run>): the new install guessed p1 (p2 for a joined run)
// and showed – and played – another player's save. Now the choice is kept in the run folder too, per installation (two
// computers sharing a folder never take each other's), and a run that doesn't know asks "Which player are you?" –
// offering the player the other computer played as – instead of guessing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, cpSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerHooks } from 'node:module';

const DATA = mkdtempSync(join(tmpdir(), 'sls-runme-'));
process.env.SLS_DATA_DIR = DATA;
test.after(() => rmSync(DATA, { recursive: true, force: true }));
const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('/shared/')) return next(ROOT + spec.slice(1), ctx);
    return next(spec, ctx);
  },
});
const { writeManifest, runDir, readManifest } = await import('../server/lib/build.mjs');
const { installId, myRunSlot, setMyRunSlot, INSTALL_ID_FILE } = await import('../server/lib/runme.mjs');
const { knownSlotIn, likelySlotIn, mySlotIn } = await import('../web/lib/restart.mjs');
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

const PAIR = { id: 'abcd0001', name: 'Cert & seb', mode: 'soullink', players: { p1: { name: 'Cert' }, p2: { name: 'seb' } } };
const MAC = 'install-of-the-mac-0001';
const WIN = 'install-of-windows-0002';

test('an installation id: made once, kept in the data folder', () => {
  const id = installId();
  assert.match(id, /^[A-Za-z0-9_-]{16,64}$/);
  assert.equal(installId(), id);
  assert.equal(readFileSync(INSTALL_ID_FILE, 'utf8').trim(), id);
  const other = join(DATA, 'other-id.txt');
  assert.notEqual(installId({ file: other }), id, 'another installation: another id');
});

test('the run folder keeps which player plays on which installation – a copy on a new computer knows only the old one', () => {
  writeManifest(PAIR);
  assert.deepEqual(myRunSlot(PAIR, { install: MAC }), { slot: null, others: [] }, 'nothing recorded yet');
  assert.deepEqual(setMyRunSlot(PAIR.id, 'p2', { install: MAC, now: 1000 }), { slot: 'p2', others: [] });
  assert.ok(existsSync(join(runDir(PAIR.id), 'me.json')), 'in the run folder (copied with it)');
  // the folder on Windows: unknown there – but it says who the Mac played
  assert.deepEqual(myRunSlot(PAIR, { install: WIN }), { slot: null, others: [{ slot: 'p2', at: 1000 }] });
  // two computers sharing the folder: each its own choice
  setMyRunSlot(PAIR.id, 'p1', { install: WIN, now: 2000 });
  assert.equal(myRunSlot(PAIR, { install: MAC }).slot, 'p2');
  assert.equal(myRunSlot(PAIR, { install: WIN }).slot, 'p1');
  assert.deepEqual(myRunSlot(PAIR, { install: 'a-third-computer-03' }).others.map((o) => o.slot), ['p1', 'p2'], 'newest first');
  // a slot the run doesn't have (fewer players after a rebuild) counts as unknown; one can't be set
  assert.equal(myRunSlot({ ...PAIR, mode: 'nuzlocke' }, { install: MAC }).slot, null);
  assert.throws(() => setMyRunSlot(PAIR.id, 'p4', { install: MAC }), (e) => e.code === 'badSlot');
  assert.throws(() => setMyRunSlot('ffff0000', 'p1', { install: MAC }), (e) => e.code === 'runNotFound');
  // a damaged file: nothing known, the next choice writes a good one
  cpSync(new URL('../package.json', import.meta.url), join(runDir(PAIR.id), 'me.json'));
  assert.deepEqual(myRunSlot(PAIR, { install: MAC }), { slot: null, others: [] });
  assert.equal(setMyRunSlot(PAIR.id, 'p2', { install: MAC }).slot, 'p2');
  assert.equal(readManifest(PAIR.id).me, undefined, 'never in the manifest (the invite pack carries the manifest to the others)');
});

test('the page: the run folder\'s choice first, then its own storage – unknown asks (no guess), with the other computer\'s player offered', () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  try {
    assert.equal(knownSlotIn({ ...PAIR, me: { slot: 'p2', others: [] } }), 'p2');
    store.set(`sl-me-${PAIR.id}`, JSON.stringify('p1'));
    assert.equal(knownSlotIn({ ...PAIR, me: { slot: 'p2', others: [] } }), 'p2', 'the run folder wins');
    assert.equal(knownSlotIn({ ...PAIR, me: { slot: null, others: [] } }), 'p1', 'a run from before 3.0.2: the page’s storage');
    store.clear();
    // the copied folder on a fresh install: not known – the player the Mac played is offered
    const copied = { ...PAIR, me: { slot: null, others: [{ slot: 'p2', at: 1 }] } };
    assert.equal(knownSlotIn(copied), null);
    assert.equal(likelySlotIn(copied), 'p2');
    assert.equal(mySlotIn(copied), 'p2', 'lists of runs: the likely one');
    // nothing recorded anywhere: the old guess is only offered
    assert.equal(knownSlotIn(PAIR), null);
    assert.equal(likelySlotIn(PAIR), 'p1');
    assert.equal(likelySlotIn({ ...PAIR, imported: true }), 'p2');
    // a solo run never asks
    assert.equal(knownSlotIn({ id: 'solo0001', mode: 'nuzlocke', players: { p1: { name: 'Lou' } } }), 'p1');
  } finally {
    delete globalThis.localStorage;
  }
});

test('the server hands out and keeps the choice: GET /api/runs/:id has `me`, PUT /api/runs/:id/me sets it, the run list has it', async () => {
  const { startServer } = await import('../server/app.mjs');
  const { server, url } = await startServer({ port: 0, background: false });
  const call = (method, path, body) => fetch(`${url}${path}`, { method, headers: { 'content-type': 'application/json', 'x-soullink': '1' }, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json() }));
  try {
    const m2 = { ...PAIR, id: 'abcd0002' };
    writeManifest(m2);
    assert.deepEqual((await call('GET', `/api/runs/${m2.id}`)).body.me, { slot: null, others: [] });
    assert.equal((await call('PUT', `/api/runs/${m2.id}/me`, { slot: 'p2' })).body.slot, 'p2');
    assert.equal((await call('GET', `/api/runs/${m2.id}`)).body.me.slot, 'p2');
    assert.equal((await call('GET', '/api/status')).body.runs.find((r) => r.id === m2.id).me.slot, 'p2');
    assert.equal((await call('PUT', `/api/runs/${m2.id}/me`, { slot: 'p3' })).status, 400);
  } finally {
    server.close();
  }
});

test('the app asks "Which player are you?" for an open run that doesn\'t know – and keeps a choice in the run folder too', () => {
  const app = read('web/app.mjs');
  assert.match(app, /const known = knownSlotIn\(m\);\n\s+setMeState\(known \|\| likelySlotIn\(m\)\);\n\s+setAskMe\(known \? null : m\);/);
  assert.match(app, /api\.put\(`\/api\/runs\/\$\{id\}\/me`, \{ slot \}\)/, 'setMe writes to the run folder');
  assert.match(app, /<\$\{WhoAmI\} manifest=/);
  const view = read('web/views/whoami.mjs');
  assert.match(view, /open=\$\{!!manifest && slots\.length > 1\}/, 'a solo run never asks');
  for (const lang of ['en', 'de', 'fr', 'es', 'it']) {
    const j = JSON.parse(read(`web/i18n/${lang}.json`));
    for (const k of ['who.title', 'who.text', 'who.before', 'who.later']) assert.ok(j[k] && j[k].trim(), `${lang}: ${k}`);
  }
});
