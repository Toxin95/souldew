// The profile pinboard in the app (souldew-accounts docs/HUB.md §14): what the page gets is rebuilt (texts cleaned like
// the service does – no controls, no bidi overrides, no zero-width spam – ASCII art keeps its whitespace, pictures are ids
// of the service only), what it sends is checked, pictures go through this server with a fixed type and a sandboxing
// CSP, and nothing in the page can turn a player's text into markup or a link.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('/shared/')) return next(ROOT + spec.slice(1), ctx);
    if (spec === '/vendor/htm-preact.mjs') return next(ROOT + 'node_modules/htm/preact/standalone.module.js', ctx);
    return next(spec, ctx);
  },
});

const C = await import('../server/lib/accounts/hub-clean.mjs');
const P = await import('../web/views/pinboard.mjs');
const id = (p) => `${p}_${'a'.repeat(22)}`;

test('pins from the service are rebuilt: controls, bidi overrides and zero-width characters go, ASCII keeps its spaces', () => {
  const t = C.cleanPin({ id: id('pin'), kind: 'text', text: 'hi\u202Egnp.exe\u0000 \u200Bthere\u2066x\u2069', state: 'visible' });
  assert.equal(t.text, 'hignp.exe therex');
  const a = C.cleanPin({ id: id('pin'), kind: 'ascii', text: '\n  /\\_/\\  \n ( o.o )\t|\n', state: 'visible' });
  assert.equal(a.text, '  /\\_/\\\n ( o.o )    |');
  assert.equal(C.cleanPin({ id: id('pin'), kind: 'text', text: `Z${'\u0301'.repeat(30)}` }).text, '\u0179\u0301\u0301'); // (NFC: Z + U+0301 is one letter)
  // markup stays text – the page renders it as text
  assert.equal(C.cleanPin({ id: id('pin'), kind: 'text', text: '<img src=x onerror=alert(1)>' }).text, '<img src=x onerror=alert(1)>');
});

test('pictures are ids of the service only: no URL, no other id, nothing for hidden or removed blocks', () => {
  assert.equal(C.cleanPin({ id: id('pin'), kind: 'image', text: 'cap', media: { id: 'https://evil.example/x.png', type: 'png' } }), null);
  assert.equal(C.cleanPin({ id: id('pin'), kind: 'image', media: { id: id('pmd'), type: 'svg' } }), null);
  const ok = C.cleanPin({ id: id('pin'), kind: 'gif', text: 'my gif', media: { id: id('pmd'), type: 'gif', width: 9999, height: 4, frames: 12, url: 'https://evil.example' } });
  assert.deepEqual(ok.media, { id: id('pmd'), type: 'gif', width: 1, height: 4, frames: 12, bytes: 0 });
  const gone = C.cleanPin({ id: id('pin'), kind: 'image', text: 'secret', state: 'removed', media: { id: id('pmd'), type: 'png' } });
  assert.deepEqual([gone.text, gone.media], ['', null]);
  assert.equal(C.cleanPin({ id: 'pin_../../x', kind: 'text', text: 'x' }), null);
  assert.equal(P.mediaSrc(id('pmd')), `/api/account/hub/media/${id('pmd')}`);
  for (const bad of ['https://evil.example/a.png', '../../etc', 'javascript:alert(1)', `${id('pmd')}?x=1`, null]) assert.equal(P.mediaSrc(bad), null, String(bad));
});

test('what the page sends is checked: kinds, text types, media ids, sizes', () => {
  assert.throws(() => C.pinBody({ kind: 'html', text: 'x' }), /kind/);
  assert.throws(() => C.pinBody({ kind: 'text', text: 42 }), /text/);
  assert.throws(() => C.pinBody({ kind: 'text' }), /text/);
  assert.throws(() => C.pinBody({ kind: 'image', media_id: 'https://evil.example/x.png' }), /media_id/);
  assert.throws(() => C.pinBody({ kind: 'text', text: 'x'.repeat(5000) }), /text/);
  assert.throws(() => C.pinBody({ kind: 'text', text: '\u200B\u202E' }), /text/);
  assert.deepEqual(C.pinBody({ kind: 'text', text: 'a\u202Eb', admin: true }), { kind: 'text', text: 'ab' }, 'unknown fields are not sent');
  assert.deepEqual(C.pinBody({ kind: 'image', media_id: id('pmd'), caption: 'my\nteam' }), { kind: 'image', media_id: id('pmd'), caption: 'my team' });
  assert.deepEqual(C.hubMeBody({ pinboard: 'public' }), { pinboard: 'public' });
  // Z3: accepting the rules carries the terms version the page showed; the answer passes the current version through
  assert.throws(() => C.hubMeBody({ accept_rules: true }), /terms_version/);
  assert.deepEqual(C.hubMeBody({ accept_rules: true, terms_version: '2026-12-04' }), { accept_rules: true, terms_version: '2026-12-04' });
  assert.deepEqual(C.cleanHubMe({ settings: {}, terms: { version: '2026-12-04', update: true } }).terms, { version: '2026-12-04', update: true });
  assert.deepEqual(C.cleanHubMe({ settings: {}, terms: { version: '<b>', update: 'x' } }).terms, { version: null, update: false });
  assert.throws(() => C.hubMeBody({ pinboard: 'everyone' }), /pinboard/);
});

test('the page checks a file before it uploads it; ASCII art size counts columns, not combining marks', () => {
  assert.equal(P.fileProblem(null, 'image'), 'none');
  assert.equal(P.fileProblem({ size: 3 * 1024 * 1024, type: 'image/png' }, 'image'), 'size');
  assert.equal(P.fileProblem({ size: 10, type: 'image/svg+xml' }, 'image'), 'type');
  assert.equal(P.fileProblem({ size: 10, type: 'text/html' }, 'image'), 'type');
  assert.equal(P.fileProblem({ size: 10, type: 'image/png' }, 'gif'), 'gif');
  assert.equal(P.fileProblem({ size: 10, type: 'image/webp' }, 'image'), null);
  assert.deepEqual(P.asciiSize('ab\ne\u0301fg'), { rows: 2, cols: 3 });
});

test('no HTML sinks anywhere in the page code; the pinboard renders text nodes and a <pre>, never links', () => {
  const files = [];
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (n === 'vendor') continue; if (statSync(p).isDirectory()) walk(p); else if (/\.m?js$/.test(n)) files.push(p); } };
  walk(fileURLToPath(new URL('../web', import.meta.url)));
  // the OBS overlay page's widget module (3.1) is part of overlay.html, a page of its own for the streaming software: it
  // shows run data only – never hub content – and builds its markup from strings escaped with escHtml, like the page
  const OVERLAY = /[\\/]web[\\/]overlay-modes\.mjs$/;
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    if (OVERLAY.test(f)) {
      assert.ok(!/\bimport\b[^;]*(hub|pinboard|accounts)/i.test(src) && !/\/api\/(hub|accounts)/.test(src), 'the overlay widgets never touch hub data');
      continue;
    }
    assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML|document\.write)\b/.test(src), `HTML sink in ${f}`);
  }
  const pin = readFileSync(new URL('../web/views/pinboard.mjs', import.meta.url), 'utf8');
  assert.ok(/<pre class="pin-ascii"[^>]*>\$\{pin\.text\}<\/pre>/.test(pin), 'ASCII art as a text child of a <pre>');
  assert.ok(/<p class="pin-text">\$\{pin\.text\}<\/p>/.test(pin), 'text as a text child');
  assert.ok(!/href=\$\{[^}]*pin\./.test(pin), 'no link made from a pin');
  assert.ok(!/src=\$\{(?!src\b|mediaSrc)/.test(pin), 'pictures only through mediaSrc');
});

// ---- through the local server, against the fake service ----

const DATA = mkdtempSync(join(tmpdir(), 'souldew-pin-'));
process.env.SLS_DATA_DIR = DATA;
const { startFakeAccounts } = await import('./fixtures/fakeaccounts.mjs');
const { attachFakeHub } = await import('./fixtures/fakehub.mjs');
const fake = await startFakeAccounts();
const hubFake = attachFakeHub(fake);
process.env.SLS_ACCOUNTS_URL = fake.base;
process.env.SLS_ACCOUNTS_DEV_ENT_KEY = fake.ent.publicKey;
const { startServer } = await import('../server/app.mjs');
const robin = fake.addUser({ handle: 'robinpin', display_name: 'Robin' });
let server;
after(async () => {
  server?.close();
  await fake.close();
  rmSync(DATA, { recursive: true, force: true });
});
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000040000000408020000002693', 'hex');

test('pictures go through this server: checked by their bytes both ways, served with a fixed type and a sandboxing CSP', async () => {
  const started = await startServer({ port: 0, background: false });
  server = started.server;
  const base = `http://127.0.0.1:${started.port}`;
  const up = (body, headers = {}) => fetch(`${base}/api/account/hub/pinboard/media`, { method: 'POST', headers: { 'x-soullink': '1', 'content-type': 'application/octet-stream', ...headers }, body });
  assert.equal((await up(PNG)).status, 401, 'signed out: nothing is sent');
  const { url } = await (await fetch(`${base}/api/account/login`, { method: 'POST', headers: { 'x-soullink': '1' } })).json();
  fake.nextLogin = robin.id;
  await fake.browse(url);
  hubFake.setup(robin);
  assert.equal((await up(PNG, { 'x-soullink': '' })).status, 403, 'the CSRF header is needed');
  assert.equal((await up(Buffer.from('<svg onload=alert(1)>'))).status, 400, 'not a picture by its bytes: refused here already');
  assert.equal((await up(Buffer.alloc(2 * 1024 * 1024 + 1, 1))).status, 413);
  const ok = await up(PNG);
  assert.equal(ok.status, 201);
  const { media } = await ok.json();
  assert.match(media.id, /^pmd_/);
  const G = { headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'image' } };
  const img = await fetch(`${base}/api/account/hub/media/${media.id}`, G);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal(img.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(img.headers.get('content-security-policy'), "default-src 'none'; img-src 'self'; sandbox");
  assert.equal(img.headers.get('content-disposition'), 'inline; filename="pin.png"');
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), PNG);
  // the service answering something that isn't the picture it says: not served
  hubFake.mediaRaw = Buffer.from('<html><script>alert(1)</script></html>');
  assert.equal((await fetch(`${base}/api/account/hub/media/${media.id}`, G)).status, 404);
  hubFake.mediaRaw = null;
  hubFake.mediaType = 'text/html';
  assert.equal((await fetch(`${base}/api/account/hub/media/${media.id}`, G)).status, 404);
  hubFake.mediaType = null;
  assert.equal((await fetch(`${base}/api/account/hub/media/pmd_short`, G)).status, 400);
  assert.equal((await fetch(`${base}/api/account/hub/media/${media.id}?src=https://evil.example`, G)).status, 400);
  // a block, and the board as the page gets it
  const made = await fetch(`${base}/api/account/hub/pinboard`, { method: 'POST', headers: { 'x-soullink': '1', 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'image', media_id: media.id, caption: 'team\u202E' }) });
  assert.equal(made.status, 200);
  const board = await (await fetch(`${base}/api/account/hub/users/${robin.id}/pinboard`, G)).json();
  assert.equal(board.pins[0].text, 'team');
  assert.equal(board.pins[0].media.id, media.id);
});
