// "Show what I'm playing on Discord" (Rich Presence): the IPC client (server/lib/discordipc.mjs) – frames, handshake,
// SET_ACTIVITY, where the socket can be, the quiet backoff while Discord isn't there, the 15 s gap; the server's check
// of the page's report (server/lib/discordactivity.mjs); the page's texts (web/lib/discordactivity.mjs) for the menus,
// a game, a Nuzlocke, a SoulLink, Play together and streamer mode; and the routes. Never the real Discord app: the
// sockets here are fakes, and a server started by a test doesn't touch Discord at all.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('/shared/')) return next(ROOT + spec.slice(1), ctx);
    if (spec === '/vendor/htm-preact.mjs') return next(`${ROOT}node_modules/htm/preact/standalone.module.js`, ctx);
    return next(spec, ctx);
  },
});

const DATA = mkdtempSync(join(tmpdir(), 'souldew-discord-'));
process.env.SLS_DATA_DIR = DATA;

const IPC = await import('../server/lib/discordipc.mjs');
const ACT = await import('../server/lib/discordactivity.mjs');
const WEB = await import('../web/lib/discordactivity.mjs');
const { OP, encodeFrame, frameDecoder, handshakePayload, activityPayload, pipeCandidates, backoffDelay, createDiscordIpc, MIN_GAP_MS } = IPC;
const { activityFromReport, createDiscordActivity, cleanText, partyId, DISCORD_CLIENT_ID, LARGE_IMAGE, ART_BASE, SOULDEW_URL, QUIET_MS } = ACT;
const { discordReport, discordGame, discordTitle, discordReporter } = WEB;

/** Fake timers on a fake clock: run(ms) moves the clock and fires what is due, in order. */
function fakeClock() {
  let now = 1_000_000;
  let id = 0;
  const jobs = new Map();
  const c = {
    now: () => now,
    setTimeout: (fn, ms) => { jobs.set(++id, { fn, at: now + ms }); return id; },
    clearTimeout: (i) => jobs.delete(i),
    setInterval: (fn, ms) => { jobs.set(++id, { fn, at: now + ms, every: ms }); return id; },
    clearInterval: (i) => jobs.delete(i),
    async run(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [i, j] = due;
        now = Math.max(now, j.at);
        if (j.every) j.at += j.every;
        else jobs.delete(i);
        j.fn();
        await flush();
      }
      now = end;
      await flush();
    },
    get pending() { return [...jobs.values()].map((j) => j.at - now); },
  };
  return c;
}
const flush = async () => {
  for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); // (connect, handshake, READY, answer: a few turns)
};

/** A fake Discord: sockets that connect (or fail), parse what souldew writes and answer like the Discord app. */
function fakeDiscord({ up = true, answerReady = true } = {}) {
  const d = { up, sockets: [], sent: [], connects: [] };
  d.connect = (path) => {
    d.connects.push(path);
    const s = new EventEmitter();
    const dec = frameDecoder();
    s.destroyed = false;
    s.write = (buf) => {
      for (const f of dec.push(buf)) {
        d.sent.push(f);
        if (f.op === OP.HANDSHAKE && answerReady) setImmediate(() => s.emit('data', encodeFrame(OP.FRAME, { cmd: 'DISPATCH', evt: 'READY', data: { v: 1, user: { id: '1' } } })));
        if (f.op === OP.FRAME && f.data?.cmd === 'SET_ACTIVITY') setImmediate(() => s.emit('data', encodeFrame(OP.FRAME, { cmd: 'SET_ACTIVITY', evt: null, nonce: f.data.nonce, data: f.data.args.activity ?? null })));
      }
      return true;
    };
    s.destroy = () => { if (!s.destroyed) { s.destroyed = true; setImmediate(() => s.emit('close')); } };
    s.end = (cb) => { s.destroy(); cb?.(); };
    s.removeAllListeners = EventEmitter.prototype.removeAllListeners.bind(s);
    d.sockets.push(s);
    setImmediate(() => (d.up ? s.emit('connect') : s.emit('error', Object.assign(new Error('ENOENT'), { code: 'ENOENT' }))));
    return s;
  };
  d.activities = () => d.sent.filter((f) => f.op === OP.FRAME && f.data?.cmd === 'SET_ACTIVITY').map((f) => f.data.args);
  return d;
}
const ENV = { TMPDIR: '/var/folders/x/T/' };
const firstPath = '/var/folders/x/T/discord-ipc-0';
const ipcWith = (d, clock, more = {}) => createDiscordIpc({
  clientId: DISCORD_CLIENT_ID, pid: 4242, platform: 'darwin', env: ENV, connect: d.connect, exists: (p) => p === firstPath, timers: clock, now: clock.now, ...more,
});

// ---- frames ------------------------------------------------------------------------------------------------------
test('frames: opcode and length as 32-bit little-endian, then UTF-8 JSON – decoded across chunk borders', () => {
  const f = encodeFrame(OP.FRAME, { cmd: 'SET_ACTIVITY', s: 'Pokémon' });
  assert.equal(f.readInt32LE(0), 1);
  const body = Buffer.from(JSON.stringify({ cmd: 'SET_ACTIVITY', s: 'Pokémon' }), 'utf8');
  assert.equal(f.readInt32LE(4), body.length, 'the length counts bytes, not characters');
  assert.deepEqual(f.subarray(8), body);
  assert.deepEqual([...encodeFrame(OP.HANDSHAKE, { v: 1 }).subarray(0, 8)], [0, 0, 0, 0, 7, 0, 0, 0]); // {"v":1}

  const dec = frameDecoder();
  const two = Buffer.concat([encodeFrame(OP.PING, { a: 1 }), encodeFrame(OP.FRAME, { b: 'é' })]);
  const out = [];
  for (let i = 0; i < two.length; i += 3) out.push(...dec.push(two.subarray(i, i + 3))); // three bytes at a time
  assert.deepEqual(out, [{ op: OP.PING, data: { a: 1 } }, { op: OP.FRAME, data: { b: 'é' } }]);
  assert.deepEqual(frameDecoder().push(Buffer.concat([encodeFrame(1, {}), Buffer.from([1, 0])])), [{ op: 1, data: {} }], 'a partial header waits');

  const bad = frameDecoder();
  const huge = Buffer.alloc(8);
  huge.writeInt32LE(1, 0);
  huge.writeInt32LE(10 * 1024 * 1024, 4);
  assert.deepEqual(bad.push(huge), []);
  assert.equal(bad.bad, true, 'a length that cannot be Discord\'s');
  const notJson = Buffer.concat([Buffer.from([1, 0, 0, 0, 3, 0, 0, 0]), Buffer.from('abc')]);
  assert.deepEqual(frameDecoder().push(notJson), [{ op: 1, data: null }]);
});

test('payloads: the handshake carries the public client id, SET_ACTIVITY the process id (no activity = clear)', () => {
  assert.deepEqual(handshakePayload(DISCORD_CLIENT_ID), { v: 1, client_id: '1570874857993019533' });
  assert.deepEqual(activityPayload(77, { details: 'x' }, 'n1'), { cmd: 'SET_ACTIVITY', args: { pid: 77, activity: { details: 'x' } }, nonce: 'n1' });
  assert.deepEqual(activityPayload(77, null, 'n2'), { cmd: 'SET_ACTIVITY', args: { pid: 77 }, nonce: 'n2' });
  assert.match(activityPayload(1, null).nonce, /^[0-9a-f-]{36}$/);
});

test('pipes: Windows named pipes; elsewhere the temp folders with the Flatpak and Snap subfolders, 0–9 each', () => {
  const win = pipeCandidates({ platform: 'win32', env: {} });
  assert.equal(win.length, 10);
  assert.equal(win[0], '\\\\?\\pipe\\discord-ipc-0');
  assert.equal(win[9], '\\\\?\\pipe\\discord-ipc-9');

  const mac = pipeCandidates({ platform: 'darwin', env: { TMPDIR: '/var/folders/ab/T/' } });
  assert.equal(mac[0], '/var/folders/ab/T/discord-ipc-0', 'macOS: $TMPDIR first (no trailing slash doubled)');
  assert.ok(mac.includes('/tmp/discord-ipc-9'));

  const linux = pipeCandidates({ platform: 'linux', env: { XDG_RUNTIME_DIR: '/run/user/1000', TMPDIR: '/tmp', TMP: 'relative/nope' } });
  assert.equal(linux[0], '/run/user/1000/discord-ipc-0');
  assert.ok(linux.includes('/run/user/1000/app/com.discordapp.Discord/discord-ipc-0'), 'Flatpak');
  assert.ok(linux.includes('/run/user/1000/snap.discord/discord-ipc-3'), 'Snap');
  assert.ok(linux.includes('/tmp/app/com.discordapp.Discord/discord-ipc-9'));
  assert.equal(linux.length, new Set(linux).size, 'no path twice (/tmp named twice)');
  assert.equal(linux.length, 2 * 3 * 10);
  assert.ok(!linux.some((p) => p.startsWith('relative')), 'only absolute folders');
});

test('backoff: 30 s, then every 60 s', () => {
  assert.deepEqual([0, 1, 2, 3, 10].map(backoffDelay), [30_000, 60_000, 60_000, 60_000, 60_000]);
});

// ---- the client --------------------------------------------------------------------------------------------------
test('client: handshake, READY, SET_ACTIVITY with the pid; the same activity is not sent twice; null clears and lets go', async () => {
  const d = fakeDiscord();
  const clock = fakeClock();
  const c = ipcWith(d, clock);
  const answers = [];
  c.onFrame((f) => answers.push(f));
  c.setActivity({ details: 'Pokémon Emerald' });
  await clock.run(10);
  assert.deepEqual(d.connects, [firstPath], 'only paths that exist are tried');
  assert.deepEqual(d.sent[0], { op: OP.HANDSHAKE, data: { v: 1, client_id: DISCORD_CLIENT_ID } });
  assert.deepEqual(d.activities(), [{ pid: 4242, activity: { details: 'Pokémon Emerald' } }]);
  assert.equal(c.connected, true);
  const reply = answers.find((f) => f.data?.cmd === 'SET_ACTIVITY');
  assert.equal(reply.data.evt, null, 'Discord\'s answer: evt null, cmd SET_ACTIVITY, with the data');
  assert.deepEqual(reply.data.data, { details: 'Pokémon Emerald' });

  c.setActivity({ details: 'Pokémon Emerald' });
  await clock.run(MIN_GAP_MS * 2);
  assert.equal(d.activities().length, 1, 'unchanged: nothing sent');

  c.setActivity(null);
  await clock.run(10);
  assert.deepEqual(d.activities().at(-1), { pid: 4242 }, 'cleared at once (no 15 s wait)');
  await clock.run(1500);
  assert.equal(c.connected, false, 'and the socket goes');
  assert.equal(d.sockets[0].destroyed, true);
});

test('client: at most one update per 15 s – the newest wins', async () => {
  const d = fakeDiscord();
  const clock = fakeClock();
  const c = ipcWith(d, clock);
  c.setActivity({ state: 'Route 101' });
  await clock.run(10);
  c.setActivity({ state: 'Route 102' });
  c.setActivity({ state: 'Route 103' });
  await clock.run(1000);
  assert.equal(d.activities().length, 1);
  await clock.run(MIN_GAP_MS);
  assert.deepEqual(d.activities().map((a) => a.activity.state), ['Route 101', 'Route 103']);
});

test('client: Discord not running – no error, quiet retries (30 s, 60 s …), picked up when Discord starts', async () => {
  const d = fakeDiscord({ up: false });
  const clock = fakeClock();
  const lines = [];
  const c = ipcWith(d, clock, { log: (l) => lines.push(l) });
  c.setActivity({ details: 'Pokémon Platinum' });
  await clock.run(10);
  assert.equal(d.connects.length, 1);
  assert.deepEqual(clock.pending.filter((ms) => ms > 20_000), [30_000]);
  await clock.run(30_000);
  assert.equal(d.connects.length, 2);
  await clock.run(59_000);
  assert.equal(d.connects.length, 2, 'then every 60 s');
  d.up = true; // Discord started
  await clock.run(1000);
  assert.equal(d.connects.length, 3);
  assert.equal(c.connected, true);
  assert.equal(d.activities()[0].activity.details, 'Pokémon Platinum');

  // no socket file at all (Discord never installed): nothing tried, still no error
  const none = createDiscordIpc({ clientId: 'x', platform: 'linux', env: {}, connect: () => assert.fail('nothing to connect to'), exists: () => false, timers: clock, now: clock.now });
  none.setActivity({ details: 'x' });
  await clock.run(200_000);
  // nothing to show any more: the retries stop
  c.setActivity(null);
  none.setActivity(null);
  const before = d.connects.length;
  await clock.run(10 * 60_000);
  assert.equal(d.connects.length, before);
  assert.deepEqual(clock.pending, []);
});

test('client: Discord closed later → reconnects with the backoff and shows the activity again; pings answered', async () => {
  const d = fakeDiscord();
  const clock = fakeClock();
  const c = ipcWith(d, clock);
  c.setActivity({ details: 'SoulLink · Pokémon Emerald' });
  await clock.run(10);
  d.sockets[0].emit('data', encodeFrame(OP.PING, { n: 5 }));
  await flush();
  assert.deepEqual(d.sent.find((f) => f.op === OP.PONG), { op: OP.PONG, data: { n: 5 } });
  d.up = false;
  d.sockets[0].destroy(); // Discord quit
  await clock.run(10);
  assert.equal(c.connected, false);
  await clock.run(30_000);
  assert.equal(d.connects.length, 2, 'tried again after 30 s');
  d.up = true;
  await clock.run(60_000);
  assert.equal(c.connected, true);
  assert.equal(d.activities().length, 2, 'the activity is sent again on the new connection');

  // Discord closes the connection itself (op CLOSE, e.g. a bad client id): dropped, tried again later – never thrown
  d.sockets.at(-1).emit('data', encodeFrame(OP.CLOSE, { code: 4000, message: 'Invalid Client ID' }));
  await clock.run(10);
  assert.equal(c.connected, false);
  await c.stop();
});

test('client: no READY within 10 s → dropped and retried; stop() on quit clears and closes', async () => {
  const d = fakeDiscord({ answerReady: false });
  const clock = fakeClock();
  const c = ipcWith(d, clock);
  c.setActivity({ details: 'x' });
  await clock.run(10_500);
  assert.equal(d.sockets[0].destroyed, true);
  assert.deepEqual(d.activities(), []);

  const d2 = fakeDiscord();
  const c2 = ipcWith(d2, clock);
  c2.setActivity({ details: 'x' });
  await clock.run(10);
  await c2.stop();
  assert.deepEqual(d2.activities().at(-1), { pid: 4242 }, 'cleared before closing');
  assert.equal(d2.sockets[0].destroyed, true);
  await c.stop();
});

// ---- the server's check of the page's report -------------------------------------------------------------------
test('activity: the page\'s texts checked, the pictures and the button the server\'s own', () => {
  const now = 2_000_000_000_000;
  const a = activityFromReport({
    details: 'SoulLink · Pokémon Emerald', state: 'Route 104 · 3 badges', system: 'gba', smallText: 'Game Boy Advance',
    start: now - 60_000, party: { size: 2, max: 3 }, run: 'a1b2c3d4', button: 'Get souldew',
  }, { now });
  assert.deepEqual(a, {
    type: 0, details: 'SoulLink · Pokémon Emerald', state: 'Route 104 · 3 badges', timestamps: { start: now - 60_000 },
    assets: { large_image: LARGE_IMAGE, large_text: 'souldew', small_image: `${ART_BASE}gba.png`, small_text: 'Game Boy Advance' },
    party: { id: partyId('a1b2c3d4'), size: [2, 3] }, buttons: [{ label: 'Get souldew', url: SOULDEW_URL }], instance: false,
  });
  assert.equal(LARGE_IMAGE, 'https://souldew.app/assets/img/discord/souldew.png');
  assert.ok(!a.party.id.includes('a1b2c3d4'), 'the party id is a hash, never the run id');

  // menus: just the line and the button
  assert.deepEqual(activityFromReport({ details: 'In the menus', button: 'souldew holen' }, { now }),
    { type: 0, details: 'In the menus', assets: { large_image: LARGE_IMAGE, large_text: 'souldew' }, buttons: [{ label: 'souldew holen', url: SOULDEW_URL }], instance: false });

  // junk
  assert.equal(activityFromReport(null), null);
  assert.equal(activityFromReport({ details: 'x' }), null, 'under Discord\'s 2 characters');
  assert.equal(activityFromReport([]), null);
  const j = activityFromReport({ details: 'A\nB\u0000C'.padEnd(300, 'x'), state: 5, system: 'wii', small: '../evil', start: now + 3_600_000, party: { size: 5, max: 4 }, run: 'r', button: 'x'.repeat(80), url: 'https://evil.example' }, { now });
  assert.equal(j.details.length, 128);
  assert.ok(!j.details.includes('\n') && !j.details.includes('\u0000'));
  assert.equal(j.state, undefined);
  assert.equal(j.assets.small_image, undefined, 'only known pictures');
  assert.equal(j.timestamps, undefined, 'a start in the future is ignored');
  assert.equal(j.party, undefined);
  assert.equal(j.buttons[0].label.length, 32);
  assert.equal(j.buttons[0].url, SOULDEW_URL, 'the page cannot choose the link');
  // the 3.1 hook: a small picture of its own, only when listed
  assert.equal(activityFromReport({ details: 'ok ok', small: 'gbc', system: 'gba' }, { now }).assets.small_image, `${ART_BASE}gbc.png`);
  assert.equal(cleanText('  a  '), '');
  assert.equal(cleanText('Pokémon   Emerald'), 'Pokémon Emerald');
});

test('server side: setting off → cleared at once and nothing shown; quiet page → cleared after 3 minutes', async () => {
  const calls = [];
  const fakeIpc = { setActivity: (a) => calls.push(a), stop: async () => calls.push('stop') };
  const clock = fakeClock();
  let on = true;
  const s = createDiscordActivity({ enabled: () => on, ipc: fakeIpc, env: {}, timers: clock, now: clock.now });
  assert.deepEqual(s.report({ details: 'Pokémon Red' }), { shown: true });
  assert.equal(calls.at(-1).details, 'Pokémon Red');
  on = false;
  assert.deepEqual(s.report({ details: 'Pokémon Red' }), { shown: false });
  assert.equal(calls.at(-1), null, 'off: cleared');
  on = true;
  s.report({ details: 'Pokémon Red' });
  s.clear(); // the config route: switched off
  assert.equal(calls.at(-1), null);
  s.report({ details: 'Pokémon Red' });
  s.report({ off: true });
  assert.equal(calls.at(-1), null, 'the page says off');
  s.report({ details: 'Pokémon Blue' });
  await clock.run(QUIET_MS - 1000);
  assert.equal(calls.at(-1).details, 'Pokémon Blue');
  await clock.run(2000);
  assert.equal(calls.at(-1), null, 'three minutes without a report');
  await s.stop();
  assert.equal(calls.at(-1), 'stop');

  // a server a test started (not `allowed`) or SOULDEW_NO_DISCORD=1: never a client
  for (const opts of [{ allowed: false, env: {} }, { env: { SOULDEW_NO_DISCORD: '1' } }]) {
    const off = createDiscordActivity({ ...opts, timers: clock, now: clock.now });
    assert.deepEqual(off.report({ details: 'Pokémon Red' }), { shown: false });
    assert.equal(off.client, null);
  }
});

// ---- the page's texts --------------------------------------------------------------------------------------------
const emerald = { title: 'Pokémon Emerald', known: true };
test('texts: menus, a game, a Nuzlocke, a SoulLink with its players online, Play together', () => {
  assert.deepEqual(discordReport(null), { details: 'In the menus', button: 'Get souldew' });

  const solo = discordReport({ system: 'gba', game: emerald, mode: 'solo', area: 'Route 104', badges: 3, start: 123 });
  assert.deepEqual(solo, { details: 'Pokémon Emerald', state: 'Route 104 · 3 badges', button: 'Get souldew', system: 'gba', smallText: 'Game Boy Advance', start: 123 });

  const nuz = discordReport({ system: 'gba', game: emerald, mode: 'nuzlocke', area: 'Route 104', badges: 1, run: 'abcd1234', players: 1 });
  assert.equal(nuz.details, 'Pokémon Emerald');
  assert.equal(nuz.state, 'Nuzlocke · Route 104 · 1 badge');
  assert.equal(nuz.party, undefined, 'a Nuzlocke has no party');

  const sl = discordReport({ system: 'nds', game: { title: 'Pokémon Platinum', known: true }, mode: 'soullink', area: 'Route 201', badges: 0, online: 1, players: 3, run: 'abcd1234' });
  assert.equal(sl.details, 'SoulLink · Pokémon Platinum');
  assert.equal(sl.state, 'Route 201', 'no "0 badges"');
  assert.deepEqual(sl.party, { size: 2, max: 3 });
  assert.equal(sl.run, 'abcd1234');
  assert.equal(sl.smallText, 'Nintendo DS');

  const pt = discordReport({ system: '3ds', game: { title: 'Pokémon X', known: true }, mode: 'together', area: null, badges: null, online: 9, players: 2, run: 'r' });
  assert.equal(pt.details, 'Play together · Pokémon X');
  assert.equal(pt.state, undefined);
  assert.deepEqual(pt.party, { size: 2, max: 2 }, 'never more than the run has');
});

test('texts: "Show the area" off, streamer mode, an unknown game, the 3.1 challenge hook', () => {
  const play = { system: 'gba', game: emerald, mode: 'nuzlocke', area: 'Route 104', badges: 3 };
  assert.equal(discordReport(play, { area: false }).state, 'Nuzlocke · 3 badges');
  assert.equal(discordReport(play, { streamer: true }).state, 'Nuzlocke · Route 104 · 3 badges', 'areas are shown on stream anyway');
  const unknown = { system: 'gba', game: { title: 'my rom final v2', known: false }, mode: 'solo' };
  assert.equal(discordReport(unknown).details, 'my rom final v2');
  assert.equal(discordReport(unknown, { streamer: true }).details, 'A Game Boy Advance game', 'streamer mode: no title that may be a file name');
  assert.equal(discordReport({ system: 'gb', game: { title: '', known: false }, mode: 'solo' }).details, 'A Game Boy game');
  const ch = discordReport({ ...play, challenges: ['Hardcore', '', 3], small: 'hardcore', smallText: 'Hardcore mode' });
  assert.equal(ch.state, 'Nuzlocke · Hardcore · Route 104 · 3 badges');
  assert.equal(ch.small, 'hardcore');
  assert.equal(ch.smallText, 'Hardcore mode');
  // nothing about the run's name, the partners or the files ever: the report has no field for them
  const keys = Object.keys(discordReport({ ...play, mode: 'soullink', run: 'r', players: 2, online: 1, name: 'x', partners: ['Kim'], rom: '/Users/x/a.gba' }));
  assert.deepEqual(keys.sort(), ['button', 'details', 'party', 'run', 'smallText', 'state', 'system']);
});

test('game names: hacks by their name, catalog titles shortened, file names stripped', () => {
  const lookup = {
    gameById: (id) => ({ 'pokemon-emerald': { title: 'Pokémon Emerald Version' }, 'pokemon-black-2': { title: 'Pokémon Black Version 2' } }[id] || null),
    hackById: (id) => (id === 'radical-red' ? { name: 'Radical Red' } : null),
    gameTitle: (g) => g.title,
  };
  assert.equal(discordTitle('Pokémon Emerald Version'), 'Pokémon Emerald');
  assert.equal(discordTitle('Pokémon Black Version 2'), 'Pokémon Black 2');
  assert.equal(discordTitle('Pokémon Yellow Version: Special Pikachu Edition'), 'Pokémon Yellow');
  assert.equal(discordTitle('Pokémon Smaragd-Edition'), 'Pokémon Smaragd-Edition');
  const run = (game) => ({ target: { kind: 'run', gameId: game.id, title: 'POKEMON EMER', label: 'my run.gba' }, manifest: { id: 'abcd1234', game } });
  assert.deepEqual(discordGame(run({ id: 'pokemon-emerald' }), lookup), { title: 'Pokémon Emerald', known: true });
  assert.deepEqual(discordGame(run({ id: 'pokemon-firered', hackId: 'radical-red' }), lookup), { title: 'Radical Red', known: true });
  assert.deepEqual(discordGame(run({ id: 'x', hackName: 'Emerald Kaizo.gba' }), lookup), { title: 'Emerald Kaizo', known: true });
  assert.deepEqual(discordGame(run({ id: 'unknown' }), lookup), { title: 'POKEMON EMER', known: false }, 'never the run\'s name');
  assert.deepEqual(discordGame({ target: { kind: 'solo', gameId: 'pokemon-black-2', label: 'Pokémon Black Version 2' } }, lookup), { title: 'Pokémon Black 2', known: true });
  assert.deepEqual(discordGame({ target: { kind: 'solo', gameId: 'pokemon-emerald', label: 'My Hack', params: { patch: 'p1' } } }, lookup), { title: 'My Hack', known: false });
  assert.deepEqual(discordGame({ target: { kind: 'solo', gameId: null, label: 'cool rom.gba' } }, lookup), { title: 'cool rom', known: false });
});

test('reporter: nothing before the setting is known; on every change and every minute; off → one { off: true }', async () => {
  const sent = [];
  const clock = fakeClock();
  const r = discordReporter({ send: (x) => sent.push(x), timers: clock });
  r.setPlay(null);
  assert.deepEqual(sent, [], 'the config isn\'t known yet');
  r.setPrefs({ on: true });
  assert.deepEqual(sent, [{ details: 'In the menus', button: 'Get souldew' }]);
  r.setPlay({ system: 'gba', game: emerald, mode: 'solo', area: 'Route 104', badges: 3, start: 5 });
  assert.equal(sent.at(-1).details, 'Pokémon Emerald');
  r.setPlay({ system: 'gba', game: emerald, mode: 'solo', area: 'Route 104', badges: 3, start: 5 });
  assert.equal(sent.length, 2, 'the same again: nothing new');
  await clock.run(3 * 60_000);
  assert.equal(sent.length, 5, 'the report again every minute (the server clears after 3 quiet minutes)');
  r.setPrefs({ on: true, area: false });
  assert.equal(sent.at(-1).state, '3 badges');
  r.setPrefs({ on: false });
  assert.deepEqual(sent.at(-1), { off: true });
  const n = sent.length;
  r.setPrefs({ on: false });
  r.setPlay(null);
  await clock.run(5 * 60_000);
  assert.equal(sent.length, n, 'one off, nothing after it');
  r.setPrefs({ on: true });
  assert.equal(sent.at(-1).details, 'In the menus');
});

// ---- the routes --------------------------------------------------------------------------------------------------
let app;
let starting;
before(() => (starting = (async () => {
  mkdirSync(DATA, { recursive: true });
  writeFileSync(join(DATA, 'config.json'), JSON.stringify({ onboarded: true }));
  const { startServer } = await import('../server/app.mjs');
  app = await startServer({ port: 0, background: false }); // (no `discord`: this server never touches the Discord app)
})()));
after(async () => {
  await starting?.catch(() => {});
  app?.server?.closeAllConnections?.();
  app?.server?.close();
  rmSync(DATA, { recursive: true, force: true });
});
const call = async (method, path, body) => {
  const r = await fetch(`${app.url}${path}`, { method, headers: { 'x-soullink': '1', 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
};

test('routes: both switches on by default, saved as booleans; /api/discord/activity answers without touching Discord', async () => {
  await starting;
  const cfg = (await call('GET', '/api/status')).body.config;
  assert.equal(cfg.discordActivity, true);
  assert.equal(cfg.discordArea, true);
  await call('POST', '/api/config', { discordActivity: false, discordArea: 'junk' });
  const after1 = (await call('GET', '/api/status')).body.config;
  assert.equal(after1.discordActivity, false);
  assert.equal(after1.discordArea, true, 'anything but false is on');
  const r = await call('POST', '/api/discord/activity', { details: 'Pokémon Emerald' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { shown: false });
  await call('POST', '/api/config', { discordActivity: true, discordArea: false });
  assert.equal((await call('GET', '/api/status')).body.config.discordArea, false);
  assert.deepEqual((await call('POST', '/api/discord/activity', { details: 'Pokémon Emerald' })).body, { shown: false }, 'a test\'s server never shows anything');
});
