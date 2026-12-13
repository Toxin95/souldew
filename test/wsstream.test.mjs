// The players' host streams over a WebSocket (#38, server/lib/wsstream.mjs + web/lib/hoststream.mjs). As one endless
// HTTP response, antivirus with HTTP scanning ("web shield") on Windows kept the 3DS player's whole stream in
// C:\Windows\Temp until the game was closed (~25 MB/s). Here: the frames, the page's "handled so far" holding a host
// back the way TCP did, the app server's checks on the upgrade, and the sessions taking the socket like a response.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { acceptStream, acceptKey, frameHeader, frameReader, WINDOW, PullStream } from '../server/lib/wsstream.mjs';
import { socketReader, openHostStream, pullReader, ACK_BYTES } from '../web/lib/hoststream.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'sls-wsstream-'));
process.env.SLS_DATA_DIR = join(TMP, 'data');
process.env.SLS_TOOLS_DIR = join(TMP, 'tools');
test.after(() => rmSync(TMP, { recursive: true, force: true }));

const until = async (fn, ms = 3000) => {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > ms) return false;
    await new Promise((r) => setTimeout(r, 5));
  }
  return true;
};

/** A server whose upgrades become StreamSockets (handed to `onStream`). */
async function wsServer(onStream, opts) {
  const server = createServer((req, res) => res.end('http'));
  server.on('upgrade', (req, socket) => {
    const s = acceptStream(req, socket, opts);
    if (s) onStream(s);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, url: `ws://127.0.0.1:${server.address().port}/s` };
}

test('wsstream: the handshake answer (RFC 6455\'s example) and frame headers of every length class', () => {
  assert.equal(acceptKey('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
  assert.deepEqual([...frameHeader(2, 5)], [0x82, 5]);
  assert.deepEqual([...frameHeader(2, 300)], [0x82, 126, 1, 44]);
  assert.deepEqual([...frameHeader(2, 0x10000)], [0x82, 127, 0, 0, 0, 0, 0, 1, 0, 0]);
  // the page's frames are masked; one in pieces still reads whole
  const got = [];
  const feed = frameReader((op, p) => got.push([op, [...p]]), () => got.push('error'));
  const mask = [1, 2, 3, 4];
  const payload = [10, 20, 30, 40, 50, 60, 70, 80];
  const frame = Buffer.from([0x82, 0x80 | 8, ...mask, ...payload.map((b, i) => b ^ mask[i & 3])]);
  feed(frame.subarray(0, 3));
  feed(frame.subarray(3));
  assert.deepEqual(got, [[2, payload]]);
  feed(Buffer.from([0x82, 4, 1, 2, 3, 4])); // unmasked from a client: refused
  assert.equal(got.at(-1), 'error');
});

test('wsstream: every host message arrives whole and in order; a page that stops reading holds the host back, reading on releases it', async () => {
  let stream = null;
  const { server, url } = await wsServer((s) => { stream = s; }, { window: 64 * 1024 });
  try {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    const reader = socketReader(ws);
    assert.ok(await until(() => stream));
    const msg = (n, size) => Buffer.alloc(size, n & 0xff);
    // within the window: write says "go on"
    assert.equal(stream.write(msg(1, 1000)), true);
    // a 3DS picture bigger than the whole window still goes out – then the host waits
    assert.equal(stream.write(msg(2, 200 * 1024)), false);
    let drained = false;
    stream.once('drain', () => { drained = true; });
    const a = await reader.read();
    const b = await reader.read();
    assert.equal(a.value.length, 1000);
    assert.equal(b.value[0], 2);
    assert.equal(b.value.length, 200 * 1024);
    assert.equal(drained, false, 'not before the page has said what it handled');
    // the next read says it (more than ACK_BYTES handed) – the host may write again
    const next = reader.read();
    assert.ok(await until(() => drained), 'drain once the page caught up');
    stream.write(msg(3, 10));
    assert.equal((await next).value[0], 3);
    // the page closes: the server side sees it
    let closed = false;
    stream.on('close', () => { closed = true; });
    await reader.cancel();
    assert.ok(await until(() => closed));
    assert.equal(stream.write(msg(4, 10)), false, 'nothing written after the end');
  } finally {
    server.close();
  }
  assert.ok(WINDOW >= 1024 * 1024 && WINDOW <= 8 * 1024 * 1024, 'about what the TCP buffers held');
  assert.ok(ACK_BYTES < WINDOW / 4, 'what isn\'t said yet never holds the host back');
});

test('wsstream: the server ends the stream (the game stopped) – the page reads to the end', async () => {
  let stream = null;
  const { server, url } = await wsServer((s) => { stream = s; });
  try {
    const reader = await openHostStream('/s', { where: { host: new URL(url).host, protocol: 'http:' } });
    assert.equal(reader.kind, 'ws');
    assert.ok(await until(() => stream));
    stream.write(Buffer.from([7, 7, 7]));
    stream.end();
    assert.deepEqual([...(await reader.read()).value], [7, 7, 7]);
    assert.equal((await reader.read()).done, true);
  } finally {
    server.close();
  }
});

test('hoststream: no WebSocket (refused, or none in this browser) – the HTTP stream as in 3.0.0', async () => {
  const body = new ReadableStream({ start(c) { c.enqueue(new Uint8Array([1, 2])); c.close(); } });
  const fetchFn = async (path) => ({ ok: path === '/api/ctr/stream?id=x', status: 200, body });
  const plain = await openHostStream('/api/ctr/stream?id=x', { WS: null, fetchFn, where: { host: 'localhost:1', protocol: 'http:' } });
  assert.equal(plain.kind, 'http');
  assert.deepEqual([...(await plain.read()).value], [1, 2]);
  // a server that refuses the upgrade (a plain HTTP server: 'upgrade' unanswered → the socket just closes)
  const server = createServer((req, res) => res.end());
  server.on('upgrade', (req, socket) => socket.destroy());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const body2 = new ReadableStream({ start(c) { c.enqueue(new Uint8Array([3])); c.close(); } });
    const r = await openHostStream('/x', { fetchFn: async () => ({ ok: true, status: 200, body: body2 }), where: { host: `127.0.0.1:${server.address().port}`, protocol: 'http:' } });
    assert.equal(r.kind, 'http');
    // no session: the HTTP answer's error, as before
    await assert.rejects(openHostStream('/x', { WS: null, fetchFn: async () => ({ ok: false, status: 404 }), where: {} }), /stream 404/);
  } finally {
    server.close();
  }
});

test('app server: the stream upgrade only for the app\'s own pages and a running session; the players use it', async () => {
  const { startServer } = await import('../server/app.mjs');
  const { server } = await startServer({ port: 0, background: false });
  const port = server.address().port;
  const open = (path, headers) => new Promise((resolve) => {
    // a raw upgrade request: the status line says what the server answered
    import('node:net').then(({ connect }) => {
      const s = connect(port, '127.0.0.1', () => {
        s.write([`GET ${path} HTTP/1.1`, `Host: localhost:${port}`, 'Upgrade: websocket', 'Connection: Upgrade', 'Sec-WebSocket-Version: 13', 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==', ...headers, '', ''].join('\r\n'));
      });
      let got = '';
      s.on('data', (d) => { got += d; if (got.includes('\r\n')) { s.destroy(); resolve(got.split('\r\n')[0]); } });
      s.on('error', () => resolve('error'));
      s.on('close', () => resolve(got.split('\r\n')[0] || 'closed'));
    });
  });
  try {
    const mine = `Origin: http://localhost:${port}`;
    assert.match(await open('/api/ctr/stream?id=nope', []), / 403 /, 'no Origin: not a page of the app');
    assert.match(await open('/api/ctr/stream?id=nope', ['Origin: https://evil.example']), / 403 /, 'another website');
    assert.match(await open('/api/native/stream?id=nope', [mine, 'Sec-Fetch-Site: cross-site']), / 403 /);
    assert.match(await open('/api/ctr/stream?id=nope', [mine]), / 404 /, 'no such game running');
    assert.match(await open('/api/native/stream?id=nope', [mine]), / 404 /);
    assert.match(await open('/api/runs', [mine]), / 404 /, 'nothing else upgrades');
  } finally {
    server.close();
  }
  // both players read their host through it
  for (const f of ['ctrplayer', 'nativeplayer']) {
    const src = readFileSync(new URL(`../web/lib/${f}.mjs`, import.meta.url), 'utf8');
    assert.match(src, /reader = await openHostStream\(`\/api\/(ctr|native)\/stream\?id=\$\{st\.id\}`(, [^)]*)?\);/, f);
    assert.doesNotMatch(src, /fetch\(`\/api\/(ctr|native)\/stream/, `${f}: no endless HTTP response any more`);
  }
  const ctr = readFileSync(new URL('../server/lib/ctr.mjs', import.meta.url), 'utf8');
  assert.match(ctr, /attachStream\(id, res\) \{\s*const s = this\.get\(id\);/);
});

// ---- ticket #77: a 3DS picture that never arrived on one Windows PC (security software), a stream that ended after
// 1.5 s while the game ran on – how a stream ended is kept, a page can open it again, and there is a fallback ----------

test('wsstream: how a stream ended is kept for "Save diagnostics" – the page\'s close code and reason, or the server\'s end', async () => {
  let stream = null;
  const { server, url } = await wsServer((s) => { stream = s; });
  try {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    assert.ok(await until(() => stream));
    stream.write(Buffer.alloc(100));
    let info = null;
    stream.on('close', (i) => { info = i; });
    ws.close(4001, 'test close');
    assert.ok(await until(() => info));
    assert.equal(info.kind, 'ws');
    assert.equal(info.by, 'page');
    assert.equal(info.code, 4001);
    assert.equal(info.reason, 'test close');
    assert.equal(info.sent, 100);
    // the server ends one: said so, normal close
    const ws2 = new WebSocket(url);
    ws2.binaryType = 'arraybuffer';
    const reader = await new Promise((r, j) => { ws2.onopen = () => r(socketReader(ws2)); ws2.onerror = j; });
    assert.ok(await until(() => stream && stream !== null && !stream.ended));
    let info2 = null;
    stream.on('close', (i) => { info2 = i; });
    stream.end();
    assert.equal((await reader.read()).done, true);
    assert.deepEqual(reader.closeInfo(), { code: 1000, reason: '', clean: true }, 'the page sees the code too');
    assert.ok(await until(() => info2));
    assert.equal(info2.by, 'server');
    assert.equal(info2.code, 1000);
    // the socket cut without a close frame (the page vanished, or something in between cut it)
    const ws3 = new WebSocket(url);
    await new Promise((r, j) => { ws3.onopen = r; ws3.onerror = j; });
    assert.ok(await until(() => !stream.ended));
    let info3 = null;
    stream.on('close', (i) => { info3 = i; });
    stream.socket.destroy();
    assert.ok(await until(() => info3));
    assert.equal(info3.by, 'network');
  } finally {
    server.close();
  }
});

/** A response for PullStream.serve: what it was answered with. */
function fakeRes() {
  const res = new (class extends (globalThis.EventTarget) {})();
  const listeners = {};
  return Object.assign(res, {
    status: 0, headers: null, body: null, destroyed: false,
    on: (ev, fn) => { (listeners[ev] ||= []).push(fn); return res; },
    emitClose: () => { res.destroyed = true; (listeners.close || []).forEach((f) => f()); },
    writeHead(status, headers) { res.status = status; res.headers = headers; },
    end(b) { res.body = Buffer.from(b || []); },
  });
}

test('pull fallback (server): what the host wrote comes back in complete responses; a slow page holds it back; an idle one has gone', async () => {
  const p = new PullStream('tok123', { window: 1000, waitMs: 40, idleMs: 120, maxBytes: 1500 });
  // nothing yet: the request waits, then comes back empty
  const r0 = fakeRes();
  p.serve(r0);
  assert.equal(r0.body, null);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(r0.status, 200);
  assert.equal(r0.body.length, 0);
  // a waiting request is answered as soon as the host writes
  const r1 = fakeRes();
  p.serve(r1);
  assert.equal(p.write(Buffer.alloc(300, 1)), true);
  assert.deepEqual([...r1.body.subarray(0, 2)], [1, 1]);
  // more than the window waits: write says so; a pull takes it (at most maxBytes, never half a message) → drain
  assert.equal(p.write(Buffer.alloc(800, 2)), true);
  assert.equal(p.write(Buffer.alloc(800, 3)), false);
  let drained = false;
  p.once('drain', () => { drained = true; });
  const r2 = fakeRes();
  p.serve(r2);
  assert.equal(r2.body.length, 800, 'one whole message – the next would pass maxBytes');
  assert.equal(drained, true);
  const r3 = fakeRes();
  p.serve(r3);
  assert.equal(r3.body[0], 3);
  // a request the page gave up on keeps nothing back
  const r4 = fakeRes();
  p.serve(r4);
  r4.emitClose();
  p.write(Buffer.alloc(10, 4));
  const r5 = fakeRes();
  p.serve(r5);
  assert.equal(r5.body[0], 4);
  // the end: what is left, then the end mark
  p.write(Buffer.alloc(5, 5));
  p.end();
  let info = null;
  p.on('close', (i) => { info = i; });
  const r6 = fakeRes();
  p.serve(r6);
  assert.equal(r6.body[0], 5);
  assert.equal(r6.headers['X-Stream-End'], '1');
  assert.equal(info.kind, 'pull');
  assert.equal(info.by, 'server');
  // a page that stops asking: closed after idleMs
  const q = new PullStream('tok456', { idleMs: 50 });
  let gone = null;
  q.on('close', (i) => { gone = i; });
  assert.ok(await until(() => gone, 1000));
  assert.equal(gone.by, 'page');
  assert.equal(q.write(Buffer.alloc(1)), false, 'nothing after the end');
});

test('pull fallback (page): pieces in order, a failed request tried again, the end mark and a missing session end it', async () => {
  const answers = [
    { ok: false, status: 503 }, // (blocked once: tried again)
    { ok: true, status: 200, body: [1, 2] },
    { ok: true, status: 200, body: [] }, // (nothing yet: asks again)
    { ok: true, status: 200, body: [3], end: true },
  ];
  const urls = [];
  const fetchFn = async (url, o) => {
    urls.push([url, o?.headers?.['x-soullink']]);
    const a = answers.shift();
    return { ok: a.ok, status: a.status, headers: { get: (k) => (k === 'x-stream-end' && a.end ? '1' : null) }, arrayBuffer: async () => new Uint8Array(a.body || []).buffer };
  };
  const r = await openHostStream('/api/ctr/stream?id=abc', { transport: 'pull', fetchFn });
  assert.equal(r.kind, 'pull');
  assert.deepEqual([...(await r.read()).value], [1, 2]);
  assert.deepEqual([...(await r.read()).value], [3]);
  assert.equal((await r.read()).done, true);
  assert.match(urls[0][0], /^\/api\/ctr\/pull\?id=abc&pull=[0-9a-f]{24}$/);
  assert.ok(urls.every(([u, h]) => u === urls[0][0] && h === '1'), 'one stream token, the app header');
  // the session is gone: 404 ends it at once
  const gone = pullReader('/api/ctr/pull?id=x', { fetchFn: async () => ({ ok: false, status: 404 }) });
  assert.equal((await gone.read()).done, true);
});

test('3DS sessions: a new stream replaces the old one, each end is kept; the pull fallback reads the same host messages', async () => {
  const { CtrSessions } = await import('../server/lib/ctr.mjs');
  const { EventEmitter } = await import('node:events');
  const child = Object.assign(new EventEmitter(), { stdout: Object.assign(new EventEmitter(), { pause() {}, resume() {} }), stderr: new EventEmitter(), stdin: { write() {}, end() {}, on() {} }, kill() {} });
  const c = new CtrSessions({ spawn: () => child });
  const id = c.launch('/x/ctrhost', ['--rom', 'game.3ds'], '/x/save');
  // the page's first stream: a WebSocket-like sink that ends after a moment (security software cut it)
  const ws = Object.assign(new EventEmitter(), { destroyed: false, writableEnded: false, info: () => ({ kind: 'ws', ms: 1500, sent: 10, handled: 10, by: 'network', code: null, reason: null, error: 'ECONNRESET' }), write: () => true, end() { this.writableEnded = true; } });
  c.attachStream(id, ws);
  ws.emit('close', ws.info());
  const st = c.status();
  assert.equal(st.streams.opened, 1);
  assert.equal(st.streams.attached, null);
  assert.equal(st.streams.ended[0].by, 'network');
  assert.equal(st.streams.ended[0].error, 'ECONNRESET');
  assert.equal(st.streams.ended[0].running, true, 'the game still ran');
  // the page opens it again – here the pull fallback: what the host writes comes back in a response
  const res = fakeRes();
  c.pull(id, 'pagetoken1', res);
  assert.equal(c.status().streams.attached, 'pull');
  const msg = Buffer.concat([Buffer.from([7, 0, 0, 0, 2, 0, 0, 0]), Buffer.from('{}')]);
  child.stdout.emit('data', msg);
  assert.ok(res.body?.equals(msg), 'the host message, whole');
  const res2 = fakeRes();
  c.pull(id, 'pagetoken1', res2); // (the same token: the same stream)
  assert.equal(c.status().streams.opened, 2);
  assert.throws(() => c.pull(id, 'x y', fakeRes()), { code: 'badRequest' });
  assert.throws(() => c.pull('nope', 'pagetoken1', fakeRes()), { code: 'noCtrSession' });
  c.stop();
});
