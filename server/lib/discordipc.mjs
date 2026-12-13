// Discord Rich Presence over the Discord app's local IPC socket – "Playing souldew" in the player's Discord status
// (server/lib/discordactivity.mjs decides what it says, Settings › Online › Discord switches it).
//
// No dependency and nothing over the internet: the Discord desktop app listens on a local socket (a named pipe on
// Windows), souldew connects, says hello with the public client id of the souldew Discord application and sends
// SET_ACTIVITY with its own process id. Discord clears the activity by itself when the socket closes (souldew quits or
// crashes). Discord not running, closed later, a Flatpak / Snap install without the socket: nothing happens for the
// player – no error, no log line – the client tries again quietly (30 s, then every 60 s) while there is something to
// show, and picks the activity up again when Discord starts.
//
// Frames (both ways): an 8-byte header – opcode and payload length, each a 32-bit little-endian integer – then the
// payload, UTF-8 JSON.
import net from 'node:net';
import { existsSync } from 'node:fs';
// posix: these candidates are Unix socket paths (never used on Windows) – the same strings whatever the host's separator
import { posix } from 'node:path';
import { randomUUID } from 'node:crypto';

export const OP = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, PING: 3, PONG: 4 };
const MAX_PAYLOAD = 64 * 1024; // Discord's answers are small; anything bigger is not Discord
export const RETRY_FIRST_MS = 30_000;
export const RETRY_MAX_MS = 60_000;
/** Discord allows 5 activity updates per 20 s – souldew sends at most one every 15 s (the newest wins). */
export const MIN_GAP_MS = 15_000;
const CONNECT_TIMEOUT_MS = 3000;
const READY_TIMEOUT_MS = 10_000;

/** One frame: header (opcode, length – int32 LE) + the JSON payload. */
export function encodeFrame(op, payload) {
  const body = Buffer.from(JSON.stringify(payload ?? {}), 'utf8');
  const head = Buffer.alloc(8);
  head.writeInt32LE(op, 0);
  head.writeInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

/**
 * Collects the socket's chunks and hands out whole frames – { op, data } (data: the parsed JSON, or null when it
 * isn't JSON). A frame may arrive in pieces or several in one chunk. A length that can't be Discord's → `bad` is set.
 */
export function frameDecoder() {
  let buf = Buffer.alloc(0);
  return {
    bad: false,
    push(chunk) {
      buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk);
      const out = [];
      while (buf.length >= 8) {
        const op = buf.readInt32LE(0);
        const len = buf.readInt32LE(4);
        if (len < 0 || len > MAX_PAYLOAD) {
          this.bad = true;
          buf = Buffer.alloc(0);
          break;
        }
        if (buf.length < 8 + len) break;
        const raw = buf.subarray(8, 8 + len).toString('utf8');
        buf = buf.subarray(8 + len);
        let data = null;
        try {
          data = JSON.parse(raw);
        } catch {
          data = null;
        }
        out.push({ op, data });
      }
      return out;
    },
  };
}

/** The handshake: protocol version 1 and the application's (public) client id. */
export const handshakePayload = (clientId) => ({ v: 1, client_id: String(clientId) });

/** SET_ACTIVITY for this process – `activity` null clears it. */
export const activityPayload = (pid, activity, nonce = randomUUID()) => ({
  cmd: 'SET_ACTIVITY', args: activity ? { pid, activity } : { pid }, nonce,
});

/**
 * Where the Discord app's socket can be: discord-ipc-0 … 9 – on Windows the named pipes, elsewhere in
 * $XDG_RUNTIME_DIR, $TMPDIR, $TMP, $TEMP and /tmp, each also in the Flatpak (app/com.discordapp.Discord) and Snap
 * (snap.discord) subfolders.
 */
export function pipeCandidates({ platform = process.platform, env = process.env } = {}) {
  const ids = [...Array(10).keys()];
  if (platform === 'win32') return ids.map((i) => `\\\\?\\pipe\\discord-ipc-${i}`);
  const bases = [env.XDG_RUNTIME_DIR, env.TMPDIR, env.TMP, env.TEMP, '/tmp']
    .filter((d) => typeof d === 'string' && d.startsWith('/'))
    .map((d) => d.replace(/\/+$/, '') || '/');
  const dirs = [];
  for (const b of [...new Set(bases)]) dirs.push(b, posix.join(b, 'app', 'com.discordapp.Discord'), posix.join(b, 'snap.discord'));
  const out = [];
  for (const d of dirs) for (const i of ids) out.push(posix.join(d, `discord-ipc-${i}`));
  return [...new Set(out)];
}

/** The wait before the n-th retry (0-based): 30 s, then 60 s for good. */
export const backoffDelay = (n) => Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** Math.max(0, n));

/**
 * The client. setActivity(activity | null) – the newest wins; while there is an activity souldew stays connected (and
 * reconnects with the backoff above), null clears it and lets the socket go. stop() clears and closes at once (quit).
 * `connect`, `exists`, `timers`, `now` and `log` are for the tests; `log` gets short lines (never the activity).
 */
export function createDiscordIpc({
  clientId, pid = process.pid, platform = process.platform, env = process.env,
  connect = (path) => net.createConnection(path), exists = existsSync, timers = globalThis, now = Date.now, log = () => {},
} = {}) {
  let want = null; // the activity souldew wants Discord to show (null: none)
  let shown; // what Discord was last sent (undefined: nothing sent on this connection)
  let sock = null;
  let ready = false;
  let retries = 0;
  let retryTimer = null;
  let sendTimer = null;
  let lastSent = 0;
  let connecting = false;
  const listeners = new Set(); // (frame) → void, for tests and the live check

  const clearTimer = (t) => { if (t) timers.clearTimeout(t); return null; };
  const later = (fn, ms) => {
    const t = timers.setTimeout(fn, ms);
    t?.unref?.();
    return t;
  };

  function drop() {
    const s = sock;
    sock = null;
    ready = false;
    shown = undefined;
    connecting = false;
    if (s) {
      try {
        s.removeAllListeners('data');
        s.destroy();
      } catch {
        // gone already
      }
    }
  }

  function scheduleRetry() {
    if (want === null || retryTimer) return;
    const ms = backoffDelay(retries++);
    retryTimer = later(() => {
      retryTimer = null;
      open();
    }, ms);
  }

  function write(op, payload) {
    if (!sock) return false;
    try {
      sock.write(encodeFrame(op, payload));
      return true;
    } catch {
      return false;
    }
  }

  /** Send `want` now, or as soon as the 15 s gap allows (only the newest goes out). */
  function flush() {
    if (!ready) return;
    if (want === null) {
      // cleared (the setting went off, the app is idle): right away, not after the gap – then the socket goes
      sendTimer = clearTimer(sendTimer);
      if (shown === undefined || shown === null) {
        drop();
        return;
      }
      if (write(OP.FRAME, activityPayload(pid, null))) {
        shown = null;
        lastSent = now();
      }
      later(() => { if (want === null) drop(); }, 1000); // (Discord answers first; a new activity keeps the socket)
      return;
    }
    if (sendTimer) return;
    if (shown !== undefined && JSON.stringify(want) === JSON.stringify(shown)) return;
    const wait = lastSent ? lastSent + MIN_GAP_MS - now() : 0;
    if (wait > 0) {
      sendTimer = later(() => {
        sendTimer = null;
        flush();
      }, wait);
      return;
    }
    if (write(OP.FRAME, activityPayload(pid, want))) {
      shown = want;
      lastSent = now();
    }
  }

  async function open() {
    if (sock || connecting || want === null) return;
    connecting = true;
    const paths = pipeCandidates({ platform, env }).filter((p) => platform === 'win32' || exists(p));
    for (const path of paths) {
      if (want === null) break;
      const s = await tryConnect(path);
      if (s) {
        attach(s);
        return;
      }
    }
    connecting = false;
    scheduleRetry();
  }

  function tryConnect(path) {
    return new Promise((resolve) => {
      let done = false;
      let s;
      const finish = (ok) => {
        if (done) return;
        done = true;
        timers.clearTimeout(t);
        if (!ok) {
          try { s?.destroy(); } catch { /* nothing to close */ }
        }
        resolve(ok ? s : null);
      };
      const t = timers.setTimeout(() => finish(false), CONNECT_TIMEOUT_MS);
      t?.unref?.();
      try {
        s = connect(path);
      } catch {
        finish(false);
        return;
      }
      s.once('connect', () => finish(true));
      s.once('error', () => finish(false));
    });
  }

  function attach(s) {
    sock = s;
    connecting = false;
    const dec = frameDecoder();
    const readyTimer = later(() => { if (sock === s && !ready) { drop(); scheduleRetry(); } }, READY_TIMEOUT_MS);
    s.on('error', () => {}); // (the close below handles it)
    s.on('close', () => {
      timers.clearTimeout(readyTimer);
      if (sock !== s) return;
      drop();
      log('discord: socket closed');
      scheduleRetry();
    });
    s.on('data', (chunk) => {
      if (sock !== s) return;
      for (const f of dec.push(chunk)) {
        for (const fn of listeners) fn(f);
        if (f.op === OP.PING) write(OP.PONG, f.data);
        else if (f.op === OP.CLOSE) {
          log(`discord: closed by Discord (${f.data?.code ?? '?'})`);
          drop();
          scheduleRetry();
          return;
        } else if (f.op === OP.FRAME && f.data?.cmd === 'DISPATCH' && f.data?.evt === 'READY') {
          timers.clearTimeout(readyTimer);
          ready = true;
          retries = 0;
          log('discord: ready');
          flush();
        } else if (f.op === OP.FRAME && f.data?.evt === 'ERROR') {
          log(`discord: ${f.data?.cmd || 'command'} refused (${f.data?.data?.code ?? '?'})`);
        }
      }
      if (dec.bad) {
        drop();
        scheduleRetry();
      }
    });
    write(OP.HANDSHAKE, handshakePayload(clientId));
  }

  return {
    /** What Discord should show now (null: nothing). Never throws, never waits. */
    setActivity(activity) {
      want = activity || null;
      if (want === null) {
        retryTimer = clearTimer(retryTimer);
        retries = 0;
        if (!ready) {
          if (!connecting) drop(); // (a connection on its way sees `want` and lets go once Discord is ready)
          return;
        }
      }
      if (ready) flush();
      else if (want !== null && !retryTimer) open();
    },
    /**
     * Clear and close (the app quits). Resolves after at most `ms`. (A quit called off: the next activity connects again.)
     */
    stop(ms = 800) {
      want = null;
      retries = 0;
      retryTimer = clearTimer(retryTimer);
      sendTimer = clearTimer(sendTimer);
      if (!ready || shown === undefined || shown === null) {
        drop();
        return Promise.resolve();
      }
      write(OP.FRAME, activityPayload(pid, null));
      return new Promise((resolve) => {
        const t = timers.setTimeout(() => { drop(); resolve(); }, ms);
        t?.unref?.();
        const s = sock;
        s?.end?.(() => { timers.clearTimeout(t); drop(); resolve(); });
      });
    },
    /** Frames from Discord (the live check, tests). → unsubscribe */
    onFrame(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get connected() { return ready; },
    get wanted() { return want; },
  };
}
