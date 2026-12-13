// The 3DS partners' video (T93, 3.1): the 3DS player's page (web/lib/ctrplayer.mjs) run for real with a stand-in page and
// host around it (as test/ctrbag-live) – the host sends 60 pictures a second. The video's canvas is drawn only at the
// stream's own frame rate (30 a second, not every game frame – here 20 to tell the two apart), not while its track is switched off, and
// it is let go once the track is stopped (lib/sync.mjs stops it when nobody has watched for a while) – until 3.1 it was
// drawn on every frame for the rest of the session once anybody had watched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const WEB = new URL('../web/', import.meta.url);
const SHARED = new URL('../shared/', import.meta.url);
const TMP = mkdtempSync(join(tmpdir(), 'sls-ctrstream-'));
const timers = new Set();
const { setInterval: realInterval, setTimeout: realTimeout } = globalThis;
test.after(() => {
  for (const t of timers) clearInterval(t), clearTimeout(t);
  rmSync(TMP, { recursive: true, force: true });
});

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
// a 400×480 picture (the 3DS's two screens, top above bottom) – the same bytes every time
const W = 400;
const H = 480;
const picture = (() => {
  const p = new Uint8Array(8 + W * H * 4);
  const v = new DataView(p.buffer);
  v.setUint16(0, W, true);
  v.setUint16(2, H, true);
  p.fill(0x40, 8);
  return msg(2, p);
})();

// the video's canvas: counts what is drawn, a capture stream whose frames the page asks for (requestFrame)
const made = [];
function videoCanvas() {
  const c = { width: 0, height: 0, draws: 0, ctx: null, streams: [] };
  c.getContext = () => (c.ctx ||= { drawImage: () => c.draws++, imageSmoothingEnabled: false });
  c.captureStream = (fps) => {
    const track = { kind: 'video', readyState: 'live', enabled: true, frames: 0, fps, requestFrame() { this.frames++; }, stop() { this.readyState = 'ended'; } };
    const s = { track, getVideoTracks: () => [track], getTracks: () => [track] };
    c.streams.push(s);
    return s;
  };
  made.push(c);
  return c;
}
/** An object with these members – anything else asked of it a harmless "anything" (any()). */
const withRest = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : any()), set: (t, k, v) => ((t[k] = v), true) });
const screen = withRest({ captureStream: () => ({}), getContext: () => any(), width: W, height: H });

const host = { stream: null, sending: false };
const json = (x) => new Response(JSON.stringify(x), { headers: { 'content-type': 'application/json' } });
const page = new EventTarget();
Object.assign(globalThis, {
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  devicePixelRatio: 1,
  location: { search: '?rom=%2From.3ds&key=k', origin: 'http://127.0.0.1' },
  document: withRest({
    visibilityState: 'visible',
    getElementById: (id) => (id === 'screen' ? screen : any()),
    createElement: (tag) => (tag === 'canvas' ? videoCanvas() : any()),
    body: any(),
    documentElement: any(),
  }),
  window: globalThis,
  parent: { postMessage() {}, __souldewPad: { mute: false } },
  addEventListener: page.addEventListener.bind(page),
  removeEventListener: page.removeEventListener.bind(page),
  dispatchEvent: page.dispatchEvent.bind(page),
  requestAnimationFrame: (f) => realTimeout(() => f(performance.now()), 1),
  ResizeObserver: class { observe() {} },
  AudioContext: undefined,
  setInterval: (...a) => { const t = realInterval(...a); timers.add(t); return t; },
  setTimeout: (...a) => { const t = realTimeout(...a); timers.add(t); return t; },
  fetch: async (url) => {
    const u = String(url);
    if (u.startsWith('/api/status')) return json({ config: { lang: 'en' } });
    if (u.startsWith('/api/ctr/start')) return json({ id: 's1' });
    if (u.startsWith('/api/ctr/stream')) {
      return new Response(new ReadableStream({
        start: (c) => {
          host.stream = c;
          c.enqueue(picture);
          c.enqueue(event({ event: 'loaded', memory: false }));
          // the game: 60 pictures a second
          timers.add(realInterval(() => host.sending && c.enqueue(picture), 1000 / 60));
        },
        pull: () => new Promise(() => {}),
      }));
    }
    if (u.startsWith('/api/ctr/cmd')) return new Response(new Uint8Array(0));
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

const sleep = (ms) => new Promise((r) => realTimeout(r, ms));
async function until(what, ms = 3000) {
  const t0 = Date.now();
  while (!what()) {
    if (Date.now() - t0 > ms) throw new Error('timed out');
    await sleep(10);
  }
}
const emu = () => globalThis.__emu;

test('T93: the 3DS video is drawn at its own rate (here 20 a second of 60 pictures), not while switched off, and let go once stopped', async () => {
  await until(() => emu()?.ready);
  host.sending = true;
  await sleep(300);
  assert.equal(made.length, 0, 'nobody watches: no video canvas, nothing drawn');
  const stream = emu().captureStream(20);
  assert.ok(stream?.track, 'a video');
  const c = made.at(-1);
  assert.equal(stream.track.fps, 0, 'frames only when the page draws one (requestFrame)');
  assert.deepEqual([c.width, c.height], [W, H], 'at the picture\'s own size');
  const d0 = c.draws;
  await sleep(1000);
  const drawn = c.draws - d0;
  assert.ok(drawn >= 12 && drawn <= 23, `≈20 pictures in a second, not 60 (${drawn})`);
  assert.equal(stream.track.frames, c.draws, 'one frame asked for per picture drawn');
  // switched off (nobody sees it right now): nothing drawn
  stream.track.enabled = false;
  await sleep(100);
  const d1 = c.draws;
  await sleep(400);
  assert.equal(c.draws, d1, 'not drawn while the track is off');
  // stopped (nobody watched for a while): the canvas goes
  stream.track.enabled = true;
  stream.track.stop();
  await sleep(200);
  assert.deepEqual([c.width, c.height], [0, 0], 'its pixels freed');
  const d2 = c.draws;
  await sleep(300);
  assert.equal(c.draws, d2, 'never drawn again');
  // watching again: a fresh video
  const again = emu().captureStream(20);
  assert.notEqual(again, stream);
  await sleep(300);
  assert.ok(made.at(-1).draws > 0);
  host.sending = false;
});
