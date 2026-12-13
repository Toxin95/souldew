// The game clock setting (3.0.2): a DS, GBA or Game Boy Color game's clock at the computer's time plus an offset – the
// seasons of Black/White 2, morning/day/night, the weekday events and the time-based evolutions come when the player
// wants them, not only when the computer's clock says so. One number: minutes on top of the computer's time (0: the
// computer's time, as before).
//
// Where it lives: a run's rules (`clock` – in a SoulLink the host's call, signed with the other rules, shared/
// hostrules.mjs: everybody's game runs on the same clock, and a link session's consoles get exactly that clock too –
// web/lib/linksession.mjs linkRtc), a game played on its own in this computer's preferences (web/lib/clock.mjs).
// How each player gets it: server/lib/native.mjs clockOptions (the fast player's cores, the souldew engine's --clock)
// and web/player.html (the browser emulator: the page's clock).
//
// Always "computer time + offset", never a fixed time: the clock keeps running, a save state from yesterday doesn't put
// it back, and "where you left off" comes up at the current time plus the offset.

/** The furthest the clock goes either way: 364 days and 23 hours (the DS core's limit for its own offset is a year). */
export const CLOCK_MAX_DAYS = 364;
export const CLOCK_MAX_HOURS = 23;
export const CLOCK_MAX = CLOCK_MAX_DAYS * 1440 + CLOCK_MAX_HOURS * 60 + 59;

/** A stored offset as minutes: a whole number within the limits, anything else 0 (the computer's time). */
export function clockMinutes(v) {
  const n = typeof v === 'string' && /^-?\d+$/.test(v.trim()) ? Number(v) : v;
  return Number.isInteger(n) && Math.abs(n) <= CLOCK_MAX ? n : 0;
}

/** Minutes → { days, hours, minutes }, every part with the offset's sign (-1 day -3 h, never -1 day +21 h). */
export function clockParts(v) {
  const m = clockMinutes(v);
  const a = Math.abs(m);
  const s = m < 0 ? -1 : 1;
  const z = (x) => (x === 0 ? 0 : s * x); // (no -0)
  return { days: z(Math.floor(a / 1440)), hours: z(Math.floor((a % 1440) / 60)), minutes: z(a % 60) };
}

/**
 * Days and hours (as the play menu sets them, any signs) → minutes within the limits: -1 day +5 h is -19 h. Past a
 * limit it stops there.
 */
export function clockFrom(days, hours = 0, minutes = 0) {
  const n = (x) => (Number.isFinite(Number(x)) ? Math.trunc(Number(x)) : 0);
  const m = n(days) * 1440 + n(hours) * 60 + n(minutes);
  return Math.max(-CLOCK_MAX, Math.min(CLOCK_MAX, m));
}

/** The offset in milliseconds. */
export const clockMs = (v) => clockMinutes(v) * 60000;

/**
 * A link session's shared start time (web/lib/linksession.mjs `go`): the run's clock – every console of the session gets
 * exactly this one (native/link-host `--rtc`), the one each player's game runs on alone too.
 */
export const linkRtc = (now, v) => Math.round(now) + clockMs(v);

/**
 * Does this game have a clock the setting can move? Every DS game (the console's clock); on the GBA Ruby, Sapphire and
 * Emerald (their cartridge clock – FireRed and LeafGreen have none); on the Game Boy Gold, Silver and Crystal (the
 * cartridge clock – Red, Blue and Yellow have none). `family`: shared/savefile.mjs familyOfGame of the game (or of a
 * hack's base game). The 3DS keeps its own system clock (not this setting).
 */
export function hasClock(system, family) {
  if (system === 'nds') return true;
  if (system === 'gba') return family === 'rs' || family === 'e';
  if (system === 'gb' || system === 'gbc') return family === 'gs' || family === 'crystal';
  return false;
}
