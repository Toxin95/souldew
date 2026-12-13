// Identify a Game Boy / Game Boy Color / Game Boy Advance / Nintendo DS ROM from its header. Nintendo 3DS files are
// identified by shared/ctr.mjs (they are read in pieces, never whole).
import { CTR_EXTENSIONS } from './ctr.mjs';
import { baseCodeOf, hackProfile } from './hackprofiles.mjs';

export { CTR_EXTENSIONS };

const ascii = (u8, a, b) => {
  let s = '';
  for (let i = a; i < b; i++) {
    const c = u8[i];
    if (c === 0) break;
    s += c >= 0x20 && c < 0x7f ? String.fromCharCode(c) : '';
  }
  return s.trim();
};

export const SYSTEMS = {
  gb: { name: 'Game Boy', ext: ['gb', 'sgb'] },
  gbc: { name: 'Game Boy Color', ext: ['gbc'] },
  gba: { name: 'Game Boy Advance', ext: ['gba'] },
  nds: { name: 'Nintendo DS', ext: ['nds'] },
  '3ds': { name: 'Nintendo 3DS', ext: CTR_EXTENSIONS },
};

/**
 * ROMs the library reads whole (CRC32, inside .zip files too) – 3DS files are CTR_EXTENSIONS. A .sgb file (what some
 * cartridge readers name a Game Boy game that supports the Super Game Boy, Red and Blue for example) is a plain Game
 * Boy ROM and is handled like a .gb file everywhere.
 */
export const ROM_EXTENSIONS = ['gb', 'gbc', 'sgb', 'gba', 'nds'];
/** Is this file extension (lower case, no dot) a 3DS game file? */
export const isCtrExt = (ext) => CTR_EXTENSIONS.includes(String(ext || '').toLowerCase());
export const PATCH_EXTENSIONS = ['xdelta', 'vcdiff', 'xdelta3', 'bps', 'ips', 'ups'];

/**
 * The generation of a DS game by its game code – the first three letters are the same in every language and region
 * (IRBO Black USA/Europe, IRBF France, IRBJ Japan): Diamond ADA, Pearl APA, Platinum CPU, HeartGold IPK, SoulSilver IPG
 * are Gen 4; Black IRB, White IRA, Black 2 IRE, White 2 IRD are Gen 5. ROM hacks keep their base game's code – or have a
 * profile that names it (shared/hackprofiles.mjs: Boundless Black 2's IMWE is Black 2's IREO). → 4, 5 or null (another
 * code).
 */
export function dsGeneration(code) {
  const c = baseCodeOf(code).slice(0, 3);
  if (['IRB', 'IRA', 'IRE', 'IRD'].includes(c)) return 5;
  if (['ADA', 'APA', 'CPU', 'IPK', 'IPG'].includes(c)) return 4;
  return null;
}

/**
 * The generation of a game the catalog doesn't name (another language, a ROM hack), from its system and – for a DS game –
 * its game code (dsGeneration). An unknown DS code counts as Gen 4, a 3DS game as Gen 6 (both as before). → 1–6 or null.
 */
export function systemGeneration(system, code = '') {
  const s = String(system || '');
  if (s === 'nds') return dsGeneration(code) || 4;
  return { gb: 1, sgb: 1, gbc: 2, gba: 3, '3ds': 6 }[s] || null;
}

const NINTENDO_LOGO_START = [0xce, 0xed, 0x66, 0x66, 0xcc, 0x0d, 0x00, 0x0b];

/**
 * @param {Uint8Array} head  at least the first 0x200 bytes
 * @param {string} [ext]     file extension hint
 * @returns {{system, title, code, version}|null}
 */
export function identifyRom(head, ext = '') {
  ext = ext.toLowerCase().replace(/^\./, '');
  // Nintendo DS: unit code at 0x12, ARM9 entry etc. – use the extension + header sanity.
  if (ext === 'nds' || (head.length >= 0x160 && head[0x15c] === 0x56 && head[0x15d] === 0xcf)) {
    return { system: 'nds', title: ascii(head, 0, 12), code: ascii(head, 0x0c, 0x10), version: head[0x1e] };
  }
  // GBA: fixed value 0x96 at 0xB2.
  if (ext === 'gba' || (head.length > 0xb2 && head[0xb2] === 0x96)) {
    return { system: 'gba', title: ascii(head, 0xa0, 0xac), code: ascii(head, 0xac, 0xb0), version: head[0xbc] };
  }
  // GB/GBC: Nintendo logo at 0x104.
  if (head.length > 0x150 && NINTENDO_LOGO_START.every((b, i) => head[0x104 + i] === b)) {
    const cgb = head[0x143];
    const system = cgb === 0x80 || cgb === 0xc0 ? 'gbc' : ext === 'gbc' ? 'gbc' : 'gb';
    // Newer carts use 0x13F–0x142 for a manufacturer code; older titles span to 0x143.
    const title = ascii(head, 0x134, cgb & 0x80 ? 0x13f : 0x144);
    const code = cgb & 0x80 ? ascii(head, 0x13f, 0x143) : '';
    return { system, title, code, version: head[0x14c] };
  }
  return null;
}

/**
 * What else a Game Boy header says about the cart (identifyRom leaves it out): its region (0x14A – 0 Japan, 1 anywhere
 * else) and global checksum (0x14E–0x14F, big-endian) – parse.mjs findEntry tells a Japanese cart and one that isn't the
 * English by them. null for anything but a Game Boy header.
 */
export function gbHeaderFacts(head) {
  if (!head || head.length <= 0x150 || !NINTENDO_LOGO_START.every((b, i) => head[0x104 + i] === b)) return null;
  return { region: head[0x14a], checksum: (head[0x14e] << 8) | head[0x14f] };
}

/**
 * The catalog ROM hack an identified ROM names in its header (`romTitle`, with the base game's code where the hack kept
 * it – `romCode`): Pokémon Quetzal says "PKM QUETZAL" and Emerald's BPEE in every version, so it is recognised without
 * a known checksum. → the hack or null.
 */
export function matchHackHeader(rom, catalog) {
  const title = String(rom?.title || '').trim().toUpperCase();
  const code = String(rom?.code || '').trim().toUpperCase();
  const byTitle = title && (catalog?.hacks || []).find((h) => h.romTitle && String(h.romTitle).toUpperCase() === title && (!rom.system || h.system === rom.system)
    && (!h.romCode || String(h.romCode).toUpperCase() === code));
  if (byTitle) return byTitle;
  // a hack that gave itself a game code of its own (shared/hackprofiles.mjs – Boundless Black 2's IMWE): that code alone
  const p = code ? hackProfile({ system: rom.system, code }) : null;
  return (p && (catalog?.hacks || []).find((h) => h.id === p.hackId)) || null;
}

/** Match an identified ROM against the catalog (by CRC first, then serial/title). */
export function matchCatalog(rom, catalog) {
  if (!catalog?.games) return null;
  if (rom.crc) {
    const byCrc = catalog.games.find((g) => (g.crc32 || []).map((c) => String(c).toUpperCase()).includes(rom.crc));
    if (byCrc) return { game: byCrc, exact: true };
  }
  const code = (rom.code || '').toUpperCase();
  const title = (rom.title || '').toUpperCase();
  const codes = (g) => [g.gameCode, g.serial, g.productCode].filter(Boolean).map((c) => String(c).toUpperCase());
  const bySerial = (rom.system === 'gba' || rom.system === 'nds' || rom.system === '3ds') && code && catalog.games.find((g) => g.system === rom.system && codes(g).includes(code));
  if (bySerial) return { game: bySerial, exact: false };
  // 3DS: the title ID (an update or a .cia whose content is encrypted carries no product code)
  const tid = String(rom.titleId || '').toUpperCase();
  if (rom.system === '3ds' && tid) {
    const byTid = catalog.games.find((g) => g.system === '3ds' && (g.titleIds || []).map((x) => String(x).toUpperCase()).includes(tid));
    if (byTid) return { game: byTid, exact: false };
  }
  const byTitle = catalog.games.find((g) => (g.system === rom.system || (g.system === 'gbc' && rom.system === 'gb')) && g.headerTitle && String(g.headerTitle).toUpperCase() === title);
  if (byTitle) return { game: byTitle, exact: false };
  return null;
}
