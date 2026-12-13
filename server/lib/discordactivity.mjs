// "Show what I'm playing on Discord" (Settings › Online › Discord, config.discordActivity – on unless switched off):
// the page says what the player does (web/lib/discordactivity.mjs writes the texts, in the app language, with
// streamer mode applied), this module checks it and hands Discord the activity over the local IPC socket
// (server/lib/discordipc.mjs). Nothing goes over the internet from here – Discord shows it to the player's friends.
//
// Only short texts the page made (game, mode, area, badges), the console and the time the game started; never a file
// path, a run name, an invite code or a partner's name (the page leaves those out, and nothing here takes free-form
// fields beyond the few texts below). The page repeats its report every minute; three minutes without one (the page
// closed, crashed, a browser tab of `npm start` went away) clear the activity.
import { createHash } from 'node:crypto';
import { createDiscordIpc } from './discordipc.mjs';

/** The souldew Discord application (the bot's) – its client id is public: it names the app in "Playing souldew". */
export const DISCORD_CLIENT_ID = '1570874857993019533';
export const SOULDEW_URL = 'https://souldew.app';
/** The pictures, served by the souldew website (site/assets/img/discord/, published by .github/workflows/pages.yml). */
export const ART_BASE = 'https://souldew.app/assets/img/discord/';
export const LARGE_IMAGE = `${ART_BASE}souldew.png`;
/**
 * The small picture next to the logo: the console. (3.1's challenge modes can add their own keys here – the page then
 * sends `small: '<mode>'` with its own `smallText`; anything not listed is ignored.)
 */
export const SMALL_ART = {
  gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', nds: 'Nintendo DS', '3ds': 'Nintendo 3DS',
};
export const QUIET_MS = 3 * 60_000;
const MAX_TEXT = 128; // Discord's limit for details, state and the image texts
const MAX_BUTTON = 32;

/** A text for Discord: no control characters, one line, at most `max` characters; under 2 characters (Discord's minimum) → ''. */
export function cleanText(v, max = MAX_TEXT) {
  if (typeof v !== 'string') return '';
  const s = Array.from(v.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, max).join('').trim();
  return s.length >= 2 ? s : '';
}

/** A stand-in for the run in Discord's party (never the run's id itself): a short hash. */
export const partyId = (run) => `souldew-${createHash('sha256').update(`souldew-party:${run}`).digest('hex').slice(0, 16)}`;

/**
 * The page's report → the Discord activity, or null (nothing to show / not a report).
 * report: { details, state?, system?, small?, smallText?, start?, party?: { size, max }, run?, button? }
 */
export function activityFromReport(report, { now = Date.now() } = {}) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) return null;
  const details = cleanText(report.details);
  if (!details) return null;
  const a = { type: 0, details };
  const state = cleanText(report.state);
  if (state) a.state = state;
  const start = Number(report.start);
  // (a start from the future or from more than a week ago is a clock mix-up, not a session)
  if (Number.isFinite(start) && start <= now + 60_000 && start >= now - 7 * 86_400_000) a.timestamps = { start: Math.floor(start) };
  a.assets = { large_image: LARGE_IMAGE, large_text: 'souldew' };
  const small = typeof report.small === 'string' && Object.hasOwn(SMALL_ART, report.small) ? report.small
    : typeof report.system === 'string' && Object.hasOwn(SMALL_ART, report.system) ? report.system : null;
  if (small) {
    a.assets.small_image = `${ART_BASE}${small}.png`;
    a.assets.small_text = cleanText(report.smallText) || SMALL_ART[small] || small;
  }
  const size = Number(report.party?.size);
  const max = Number(report.party?.max);
  const run = typeof report.run === 'string' ? report.run.slice(0, 64) : '';
  if (run && Number.isInteger(size) && Number.isInteger(max) && max >= 2 && max <= 4 && size >= 1 && size <= max) {
    a.party = { id: partyId(run), size: [size, max] };
  }
  a.buttons = [{ label: cleanText(report.button, MAX_BUTTON) || 'Get souldew', url: SOULDEW_URL }];
  a.instance = false;
  return a;
}

/**
 * The server's side. `enabled()` reads the setting on every call (off → cleared at once). report(body): the page's
 * report ({ off: true } or null → nothing to show). `allowed`: false → the checks run, Discord is never contacted.
 * `ipc` / `timers` / `now` are for the tests.
 */
export function createDiscordActivity({ enabled = () => true, allowed = true, ipc = null, env = process.env, timers = globalThis, now = Date.now } = {}) {
  // not `allowed` (a server started by a test or a script) or SOULDEW_NO_DISCORD=1: the Discord app is never touched
  const off = !allowed || env.SOULDEW_NO_DISCORD === '1';
  let client = ipc;
  let quiet = null;
  const getClient = () => {
    if (!client && !off) client = createDiscordIpc({ clientId: DISCORD_CLIENT_ID });
    return client;
  };
  const clearQuiet = () => {
    if (quiet) timers.clearTimeout(quiet);
    quiet = null;
  };
  /** Nothing to show (any more): clears what Discord shows; doesn't open a connection just for that. */
  function clear() {
    clearQuiet();
    client?.setActivity(null);
  }
  function report(body) {
    const activity = enabled() && body && !body.off ? activityFromReport(body, { now: now() }) : null;
    if (!activity) {
      clear();
      return { shown: false };
    }
    clearQuiet();
    quiet = timers.setTimeout(clear, QUIET_MS);
    quiet?.unref?.();
    getClient()?.setActivity(activity);
    return { shown: !off };
  }
  return {
    report,
    clear,
    /** The app quits: clear and close – at most `ms`. */
    stop: (ms = 800) => {
      clearQuiet();
      return client ? client.stop(ms) : Promise.resolve();
    },
    get client() { return client; },
  };
}

/** The local server's instance (server/app.mjs; electron/main.mjs stops it on quit). */
let shared = null;
export function discordActivity(opts) {
  if (!shared || opts) shared = createDiscordActivity(opts);
  return shared;
}
export const stopDiscordActivity = (ms = 800) => (shared ? shared.stop(ms) : Promise.resolve());
