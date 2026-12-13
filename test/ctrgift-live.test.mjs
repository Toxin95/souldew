// Gifts between two Ultra Sun / Ultra Moon games (3.0.2): the giver's 3DS player page (web/lib/ctrplayer.mjs) run for
// real with a stand-in host around it (as test/ctrbag-live) that answers WRITE the way native/ctr-host/ctrhost.c
// mem_write does – at most 256 bytes inside one 4 KB page of the game's heaps ('range' otherwise; the page refuses a
// longer write before it is sent), and only while the old bytes are still there ('changed'). In 3.0.1 the last one of a
// stack (any gift of a single item from the Items pocket) was taken out by moving the rest of the 427-slot pocket up in
// one write of up to 1.7 KB – refused every time, and the giver read "The game's memory couldn't be changed".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import { findEntry } from '../shared/live/parse.mjs';
import { bagItems, removeItem, bagRoom } from '../shared/live/cheats.mjs';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '/vendor/htm-preact.mjs') return next(ROOT + 'node_modules/htm/preact/standalone.module.js', ctx);
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { makeBag } = await import('../web/lib/together.mjs');
const { GiftDesk } = await import('../shared/together.mjs');

const WEB = new URL('../web/', import.meta.url);
const SHARED = new URL('../shared/', import.meta.url);
const TMP = mkdtempSync(join(tmpdir(), 'sls-ctrgift-'));
const timers = new Set();
const { setInterval: realInterval, setTimeout: realTimeout } = globalThis;
test.after(() => {
  for (const t of timers) clearInterval(t), clearTimeout(t);
  rmSync(TMP, { recursive: true, force: true });
});

const TABLE = JSON.parse(readFileSync(new URL('../shared/data/addresses.json', import.meta.url)));
const UM = findEntry(TABLE, { platform: '3ds', titleId: '00040000001B5100' });
const le32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const g7 = (id, qty, sort = 0, isNew = false) => (id | (qty << 10) | (sort << 20) | (isNew ? 0x40000000 : 0)) >>> 0;

// Ultra Moon's bag where 1.0 and 1.2 keep it, with the game's pocket table behind it, filled the way a bag looks a few
// hours in: Items (Poké Balls, Great Balls, an Escape Rope, a Nugget, a Quick Claw, Repels …), Medicine, Berries, a key
// item and a TM. Two games' heaps: the giver's (behind the real page) and the receiver's (the same model, below).
const HEAP = 0x33000000;
const BAG = 0x33011934;
const POCKET = { items: 0x000, medicine: 0xb74, berries: 0xc64, key: 0x6ac, tm: 0x9c4 };
function usumHeap({ items = [], medicine = [], berries = [], key = [], tm = [] } = {}) {
  const heap = new Uint8Array(0x20000);
  heap.set([0xb74, 0x000, 0x9c4, 0xc64, 0x6ac, 0xd70, 0xdfc].flatMap((o) => le32(BAG + o)), BAG + 0xe28 - HEAP);
  for (const [name, list] of Object.entries({ items, medicine, berries, key, tm })) list.forEach((v, i) => heap.set(le32(v), BAG + POCKET[name] + i * 4 - HEAP));
  return heap;
}
const GIVER_ITEMS = [g7(4, 10), g7(3, 5), g7(78, 2), g7(92, 1, 0, true), g7(217, 1), g7(79, 4), g7(76, 3), g7(81, 1), g7(88, 2), g7(108, 1)];
const heap = usumHeap({
  items: GIVER_ITEMS,
  medicine: [g7(17, 6), g7(18, 2), g7(28, 1)],
  berries: [g7(155, 1), g7(151, 3)],
  key: [g7(632, 1)],
  tm: [g7(328, 1)],
});
const slotAt = (h, pocket, i) => u32(h, BAG + POCKET[pocket] + i * 4 - HEAP);

/** ctrhost.c mem_write: "range" outside one page of the heaps or past 256 bytes, "changed" when the old bytes are gone. */
function hostWrite(h, addr, old, val) {
  const len = val.length;
  if (!len || len > 256 || (addr & 0xfff) + len > 0x1000 || addr < HEAP || addr + len > HEAP + h.length) return 'range';
  const at = addr - HEAP;
  if (!old.every((x, i) => h[at + i] === x)) return 'changed';
  h.set(val, at);
  return 'ok';
}

// ---- the giver: the real 3DS player page ------------------------------------------------------------------------------
const any = () => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any()),
  apply: () => any(),
  construct: () => any(),
  set: () => true,
});
const msg = (type, payload) => {
  const b = new Uint8Array(8 + payload.length);
  const v = new DataView(b.buffer);
  v.setUint32(0, type, true);
  v.setUint32(4, payload.length, true);
  b.set(payload, 8);
  return b;
};
const event = (e) => msg(7, new TextEncoder().encode(JSON.stringify(e)));
const picture = (() => {
  const p = new Uint8Array(8 + 4);
  const v = new DataView(p.buffer);
  v.setUint16(0, 1, true);
  v.setUint16(2, 1, true);
  return msg(2, p);
})();
const host = { watch: [], writes: [], stream: null };
const mapped = (a, len) => a >= HEAP && a + len <= HEAP + heap.length;
function sendMem() {
  if (!host.stream) return;
  const parts = [le32(host.watch.length)];
  for (const { addr, len } of host.watch) {
    const ok = mapped(addr, len);
    parts.push(le32(addr), le32(ok ? len : 0));
    if (ok) parts.push([...heap.subarray(addr - HEAP, addr - HEAP + len)]);
  }
  host.stream.enqueue(msg(4, Uint8Array.from(parts.flat())));
}
function onCmd(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  for (let o = 0; o + 8 <= b.length; o += 8 + v.getUint32(o + 4, true)) {
    const type = v.getUint32(o, true);
    const p = o + 8;
    if (type === 5) {
      const n = v.getUint32(p, true);
      host.watch = Array.from({ length: n }, (_, i) => ({ addr: v.getUint32(p + 4 + i * 8, true), len: v.getUint32(p + 8 + i * 8, true) }));
      realTimeout(sendMem, 5);
    } else if (type === 9) {
      const [id, addr, len] = [v.getUint32(p, true), v.getUint32(p + 4, true), v.getUint32(p + 8, true)];
      const why = hostWrite(heap, addr, b.subarray(p + 12, p + 12 + len), b.subarray(p + 12 + len, p + 12 + 2 * len));
      host.writes.push({ addr, len, why });
      realTimeout(() => host.stream.enqueue(event({ event: 'written', id, ok: why === 'ok', why })), 5);
    }
  }
}
const json = (x) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } });
const page = new EventTarget();
Object.assign(globalThis, {
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  devicePixelRatio: 1,
  location: { search: '?rom=%2From.3ds&key=k', origin: 'http://127.0.0.1' },
  document: Object.assign(any(), { visibilityState: 'visible', getElementById: () => any(), createElement: () => any(), body: any(), documentElement: any() }),
  window: globalThis,
  parent: { postMessage() {}, __souldewPad: { mute: false } },
  addEventListener: page.addEventListener.bind(page),
  removeEventListener: page.removeEventListener.bind(page),
  dispatchEvent: page.dispatchEvent.bind(page),
  requestAnimationFrame: () => 0,
  ResizeObserver: class { observe() {} },
  AudioContext: undefined,
  setInterval: (...a) => { const t = realInterval(...a); timers.add(t); return t; },
  setTimeout: (...a) => { const t = realTimeout(...a); timers.add(t); return t; },
  fetch: async (url, opts = {}) => {
    const u = String(url);
    if (u.startsWith('/api/status')) return json({ config: { lang: 'en' } });
    if (u.startsWith('/api/ctr/start')) return json({ id: 's1' });
    if (u.startsWith('/shared/data/addresses.json')) return json(TABLE);
    if (u.startsWith('/api/ctr/stream')) {
      return new Response(new ReadableStream({
        start: (c) => {
          host.stream = c;
          c.enqueue(picture);
          c.enqueue(event({ event: 'loaded', memory: true }));
          c.enqueue(event({ event: 'title', titleId: '00040000001B5100' }));
          timers.add(realInterval(sendMem, 100));
        },
        pull: () => new Promise(() => {}),
      }));
    }
    if (u.startsWith('/api/ctr/cmd')) {
      onCmd(new Uint8Array(opts.body));
      return new Response(new Uint8Array(0));
    }
    return json({});
  },
});
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { language: 'en', getGamepads: () => [null, null, null, null] } });

const rewrite = (s) => s
  .replace(/from '\/lib\/([\w-]+\.mjs)'/g, (m, f) => `from '${new URL(`lib/${f}`, WEB).href}'`)
  .replace(/from '\/shared\/([\w/-]+\.mjs)'/g, (m, f) => `from '${new URL(f, SHARED).href}'`);
const file = join(TMP, 'ctrplayer.mjs');
writeFileSync(file, rewrite(readFileSync(new URL('lib/ctrplayer.mjs', WEB), 'utf8')));
await import(pathToFileURL(file).href);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, ms = 3000) {
  const t0 = Date.now();
  while (!what()) {
    if (Date.now() - t0 > ms) throw new Error('timed out');
    await sleep(10);
  }
}
const emu = () => globalThis.__emu;
const started = () => until(() => emu()?.ready && emu().read(BAG, 4));
const giverMem = () => ({ read: emu().read, write: emu().write, watch: emu().watch });

// ---- the receiver: the same page and host, as a model (a mirror read right away, a write answered later) ----------------
function modelPlayer(h) {
  const mirror = h.slice();
  return {
    heap: h,
    read: (a, len) => (a >= HEAP && a + len <= HEAP + mirror.length ? mirror.subarray(a - HEAP, a - HEAP + len) : null),
    write(addr, bytes) {
      // (web/lib/ctrplayer.mjs write: never sent past 256 bytes or across a page)
      if (!bytes.length || bytes.length > 256 || (addr & 0xfff) + bytes.length > 0x1000) return Promise.resolve(false);
      const old = mirror.slice(addr - HEAP, addr - HEAP + bytes.length);
      return new Promise((res) => realTimeout(() => {
        const why = hostWrite(h, addr, old, Uint8Array.from(bytes));
        if (why === 'ok') mirror.set(bytes, addr - HEAP);
        res(why === 'ok' ? true : { ok: false, why });
      }, 2));
    },
  };
}

test('Ultra Moon gift, the giver: the last one of a stack leaves the Items pocket in one small write – the id stays with count 0, as the game empties a slot', async () => {
  await started();
  const mem = giverMem();
  const state = { g67: 0 };
  assert.ok(bagItems(UM, mem.read, state).some((x) => x.item === 92 && x.count === 1 && x.pocket === 'items'));
  const n = host.writes.length;
  // the Nugget: 1 of 1, fourth slot of 427
  assert.deepEqual(await removeItem(UM, mem, state, 92, 1, { pocket: 'items' }), { ok: true, before: 1, after: 0, removed: 1 });
  assert.deepEqual(host.writes.slice(n).map((w) => [w.len, w.why]), [[4, 'ok']], 'one write of one slot');
  assert.equal(slotAt(heap, 'items', 3), 92, 'the Nugget’s id with count 0 – what Ultra Moon leaves when the last one is given to a Pokémon (#45)');
  GIVER_ITEMS.forEach((v, i) => i !== 3 && assert.equal(slotAt(heap, 'items', i), v, `slot ${i} untouched`));
  assert.ok(!bagItems(UM, mem.read, state).some((x) => x.item === 92), 'not offered any more');
  // part of a stack, and a Berries pocket stack that runs out
  assert.equal((await removeItem(UM, mem, state, 4, 3, { pocket: 'items' })).ok, true);
  assert.equal(slotAt(heap, 'items', 0), g7(4, 7));
  assert.equal((await removeItem(UM, mem, state, 155, 1, { pocket: 'berries' })).ok, true);
  assert.equal(slotAt(heap, 'berries', 0), 155);
  assert.equal(slotAt(heap, 'berries', 1), g7(151, 3));
  // a Medicine stack that runs out (the pocket fits one write anyway)
  assert.equal((await removeItem(UM, mem, state, 28, 1, { pocket: 'medicine' })).ok, true);
  assert.equal(slotAt(heap, 'medicine', 2), 28);
  assert.ok(host.writes.slice(n).every((w) => w.why === 'ok' && w.len === 4));
});

test('Ultra Moon gift, the giver: an item given back (the receiver couldn’t take it) goes onto its emptied slot again, not into a second one', async () => {
  await started();
  const mem = giverMem();
  const state = { g67: 0 };
  const bag = makeBag(() => ({ entry: UM, state, mem, why: null }));
  assert.equal(slotAt(heap, 'items', 3), 92);
  assert.equal(bag.room(92, 1, 'items'), true);
  assert.deepEqual(await bag.add(92, 1, 'items'), { ok: true, before: 0, after: 1, added: 1 });
  assert.equal(slotAt(heap, 'items', 3), g7(92, 1), 'back in its own slot');
  assert.equal(slotAt(heap, 'items', GIVER_ITEMS.length), 0, 'no second Nugget slot');
  assert.equal(bag.has(92, 1, 'items'), true);
});

test('Ultra Moon gift end to end: Sam gives Tim his only Nugget – out of Sam’s game, into Tim’s, both read back', async () => {
  await started();
  const now = () => Date.now();
  const tim = modelPlayer(usumHeap({ items: [g7(4, 3), g7(2, 1)], medicine: [g7(17, 1)] }));
  const state = { sam: { g67: 0 }, tim: { g67: 0 } };
  const bags = {
    p1: makeBag(() => ({ entry: UM, state: state.sam, mem: giverMem(), why: null })),
    p2: makeBag(() => ({ entry: UM, state: state.tim, mem: tim, why: null })),
  };
  const ledger = () => {
    const decided = new Map();
    return { sent() {}, done() {}, returned() {}, decided: (id) => decided.get(id) || null, decide: (id, o) => decided.set(id, o), open: () => [] };
  };
  const desks = {};
  const wire = [];
  for (const me of ['p1', 'p2']) desks[me] = new GiftDesk({ me, now, bag: bags[me], ledger: ledger(), send: (m) => wire.push({ ...m, from: me }) });
  const flush = async () => {
    for (let k = 0; k < 50 && wire.length; k++) {
      const m = wire.shift();
      await desks[m.to].receive(m);
    }
  };
  const g = desks.p1.offer('p2', { item: 92, n: 1, pocket: 'items' });
  assert.ok(g.id, JSON.stringify(g));
  await flush();
  assert.equal(desks.p2.answer(g.id, true), true);
  await flush();
  assert.equal(desks.p1.gifts.get(g.id).phase, 'done', `the giver’s card: ${desks.p1.gifts.get(g.id).phase} ${desks.p1.gifts.get(g.id).why || ''}`);
  assert.equal(desks.p2.gifts.get(g.id).phase, 'done');
  assert.equal(slotAt(heap, 'items', 3), 92, 'out of Sam’s bag (id kept, count 0)');
  assert.equal(slotAt(tim.heap, 'items', 2), g7(92, 1, 0, true), 'into Tim’s first free Items slot, marked NEW');
  assert.equal(bagRoom(UM, tim.read, state.tim, 92, 1, { pocket: 'items' }), true);
});

test('a gift’s bag write that is refused: the real answer goes into the diagnostics, the card says it in words', async () => {
  const { diagDump } = await import('../web/lib/diag.mjs');
  const { giftWhyText } = await import('../web/views/together.mjs');
  const h = usumHeap({ items: [g7(4, 3)] });
  const tim = { ...modelPlayer(h), write: () => Promise.resolve({ ok: false, why: 'range' }) };
  const bag = makeBag(() => ({ entry: UM, state: { g67: 0 }, mem: tim, why: null }));
  assert.deepEqual(await bag.remove(4, 1, 'items'), { error: 'write', why: 'range' });
  assert.deepEqual(await bag.add(2, 1, 'items'), { error: 'write', why: 'range' });
  const log = (diagDump().logs.gift || []).slice(-2).map(({ t: _t, ...x }) => x);
  assert.deepEqual(log, [
    { type: 'remove', game: 'usum', item: 4, n: 1, pocket: 'items', ok: false, error: 'write', why: 'range' },
    { type: 'add', game: 'usum', item: 2, n: 1, pocket: 'items', ok: false, error: 'write', why: 'range' },
  ]);
  // the codes a gift can end with that had no words of their own in 3.0.1
  assert.match(giftWhyText('changed', 'Tim'), /changed the bag just then/);
  assert.match(giftWhyText('notFound', 'Tim'), /couldn’t find the bag/);
  assert.equal(giftWhyText('missing', 'Tim'), giftWhyText('short', 'Tim'));
  assert.equal(giftWhyText('max', 'Tim'), giftWhyText('full', 'Tim'));
  assert.equal(giftWhyText('range', 'Tim'), giftWhyText('write', 'Tim'), 'anything else: the memory couldn’t be changed');
});
