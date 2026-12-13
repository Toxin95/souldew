// The Game Boy in the browser player (web/player.html) on mGBA: the model a cartridge runs on, and the cartridge clock
// (MBC3: Gold, Silver, Crystal) in the battery save. No imports – player.html loads this before EmulatorJS starts.
//
// souldew keeps a clock cartridge's battery save as the cartridge RAM plus the 48-byte clock footer VBA-M, mGBA and
// SameBoy write (shared/savefile.mjs, native/retro-host/retrohost.c): u32 seconds, minutes, hours, days, day high/flags,
// the same five latched, then the u64 Unix second they were taken at. mGBA's libretro core keeps exactly that record
// right behind the cartridge RAM (RETRO_MEMORY_RTC), and RetroArch keeps it as its own file next to the save (.rtc):
// the player writes the footer there before the core starts and hands it back with the save – so the clock goes on
// where it was, in this player and in the fast player alike.
//
// Until 3.0.1 the browser player ran Game Boy games on Gambatte. Gambatte's clock was only in the browser's own storage
// (its .rtc: the Unix second the clock read 0 at, u64 or u32) – gambatteClock turns it into the footer once, so a
// Gold/Silver/Crystal game played there keeps its time on mGBA.

export const GB_CLOCK = 48;
const DAY = 86400;
const MAX_DAYS = 0x1ff; // the clock's 9-bit day counter
const SANE_FROM = 852076800; // 1997-01-01: anything earlier is no clock record (an erased cartridge reads 0xFF / 0x00)
const SANE_TO = 2 ** 40;

/** Cartridge types with the MBC3 clock (ROM byte 0x147): MBC3+TIMER+BATTERY, MBC3+TIMER+RAM+BATTERY. */
export const hasClock = (header) => !!header && header.length > 0x147 && (header[0x147] === 0x0f || header[0x147] === 0x10);

/**
 * mGBA's "Game Boy Model" for a cartridge – as Gambatte's "Auto" picked it: a Game Boy Color for a game made for it
 * (Gold, Silver, Crystal, Yellow – CGB flag at 0x143), the original Game Boy for the rest (Red, Blue: in its grey
 * picture). mGBA's own "Autodetect" would run Red and Blue as a Super Game Boy (other colours, a frame around the picture).
 */
export function gbModel(header) {
  if (!header || header.length <= 0x143) return 'Autodetect';
  return header[0x143] & 0x80 ? 'Game Boy Color' : 'Game Boy';
}

const u32 = (u8, o) => (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) >>> 0;
const u64 = (u8, o) => u32(u8, o) + u32(u8, o + 4) * 2 ** 32;

/** Is `f` (48 bytes) a clock record: registers in range, a Unix second after 1997? */
export function saneClock(f) {
  if (!f || f.length !== GB_CLOCK) return false;
  const t = u64(f, 40);
  if (!(t >= SANE_FROM && t < SANE_TO)) return false;
  for (const base of [0, 20]) {
    if (u32(f, base) > 59 || u32(f, base + 4) > 59 || u32(f, base + 8) > 23 || u32(f, base + 12) > 0xff || u32(f, base + 16) > 0xff) return false;
  }
  return true;
}

/** The battery save without its clock footer, and the footer (null: none). Cartridge RAM sizes are multiples of 512. */
export function splitClock(bytes) {
  if (!bytes || bytes.length <= GB_CLOCK || bytes.length % 512 !== GB_CLOCK) return { sram: bytes, clock: null };
  const clock = bytes.slice(bytes.length - GB_CLOCK);
  return { sram: bytes.slice(0, bytes.length - GB_CLOCK), clock: saneClock(clock) ? clock : null };
}

/** The save as souldew keeps it: the cartridge RAM plus the footer (a clock record only). */
export function withClock(sram, clock) {
  if (!sram || !saneClock(clock)) return sram;
  const out = new Uint8Array(sram.length + GB_CLOCK);
  out.set(sram);
  out.set(clock, sram.length);
  return out;
}

/** A footer from the clock's registers [s, m, h, dayLow, dayHigh] read at `now` (Unix seconds); latched = the same. */
export function clockRecord(regs, now) {
  const out = new Uint8Array(GB_CLOCK);
  const dv = new DataView(out.buffer);
  regs.forEach((v, i) => {
    dv.setUint32(i * 4, v >>> 0, true);
    dv.setUint32(20 + i * 4, v >>> 0, true);
  });
  dv.setUint32(40, now % 2 ** 32, true);
  dv.setUint32(44, Math.floor(now / 2 ** 32), true);
  return out;
}

/** A clock at day 0, 0:00:00 from `now` on – for a clock cartridge's save that came without one (as the fast player does). */
export const freshClock = (now) => clockRecord([0, 0, 0, 0, 0], Math.floor(now));

/** The clock's registers `secs` seconds after it read 0 – as Gambatte's latch counts them (the day carry past 511 days). */
export function clockRegs(secs) {
  let t = Math.max(0, Math.floor(secs));
  let carry = 0;
  if (t > MAX_DAYS * DAY) {
    t %= MAX_DAYS * DAY;
    carry = 0x80;
  }
  const days = Math.floor(t / DAY);
  t %= DAY;
  return [t % 60, Math.floor(t / 60) % 60, Math.floor(t / 3600), days & 0xff, ((days >> 8) & 1) | carry];
}

/**
 * Gambatte's clock file (its .rtc: the Unix second the clock read 0 at – u64, or u32 in older builds) as the footer, the
 * time read at `now` (Unix seconds, the player's clock). null: not a Gambatte clock.
 */
export function gambatteClock(rtc, now) {
  if (!rtc || (rtc.length !== 8 && rtc.length !== 4)) return null;
  const base = rtc.length === 8 ? u64(rtc, 0) : u32(rtc, 0);
  now = Math.floor(now);
  if (!(base >= SANE_FROM - 600 * DAY && base <= now + DAY)) return null;
  return clockRecord(clockRegs(now - base), now);
}
