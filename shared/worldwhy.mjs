// Why "Show partners in my game" can't be used right now (docs/MULTIPLAYER.md › 9): the switch is never hidden in a
// SoulLink or Play together run with partners – when Shared World can't work it stays visible, greyed, with the reason.
// One code per reason; the play view words it (web/lib/sharedworld.mjs worldWhyText). This module has no browser in it
// (tests: test/worldwhy.test.mjs).

/** Systems with a Shared World (Gen 1/2 on the Game Boy, Gen 3 on the GBA, Gen 4 on the DS). */
export const WORLD_SYSTEMS = ['gb', 'gbc', 'gba', 'nds'];

/**
 * Every reason, in the order they're checked: first this computer's game (the system, the generation, what the player
 * page found in the ROM, its self-check), then what goes on right now (a trade or battle), then the partners.
 *   ctr        a 3DS game – no Shared World there yet
 *   gen5       Black/White/Black 2/White 2 – not yet
 *   game       a game without a table (or a system without Shared World)
 *   language   the same game in another language: its RAM is elsewhere (the English – US – version has a table)
 *   hack       a ROM hack whose overworld isn't the base game's (or whose RAM moved beyond what souldew finds)
 *   browser    the browser player: no per-picture bytes (the fast player has them)
 *   sprites    the ROM's overworld sprites weren't found
 *   unsafe     the self-check failed: what souldew reads doesn't agree with itself (shared/worldcheck.mjs) – nothing
 *              is drawn rather than something in the wrong place
 *   link       a trade or a battle is running
 *   otherGame  every partner plays a game with other maps
 *   offline    every partner who could be seen is offline
 * 'checking' (the self-check hasn't passed yet) isn't a reason to grey the switch: it's said next to it.
 */
export const WORLD_WHY = ['ctr', 'gen5', 'game', 'language', 'hack', 'browser', 'sprites', 'unsafe', 'link', 'otherGame', 'offline'];
const PAGE_WHY = new Set(['game', 'language', 'hack', 'browser', 'sprites', 'unsafe']);

/**
 * The reason, or null when the switch can be used. `page`: what the player page said – null while it hasn't answered,
 * else { ok, why } (why: one of PAGE_WHY or 'checking'); `partners`: [{ slot, online, same }] – `same`: their game
 * shares this one's maps (true), doesn't (false), unknown (null: counts as maybe).
 */
export function worldWhy({ system, gen = null, page = null, linkBusy = false, partners = [] } = {}) {
  if (system === '3ds') return 'ctr';
  if (!WORLD_SYSTEMS.includes(system)) return 'game';
  if (system === 'nds' && gen === 5) return 'gen5';
  if (page && !page.ok) return PAGE_WHY.has(page.why) ? page.why : 'game';
  if (page?.why === 'unsafe') return 'unsafe';
  if (linkBusy) return 'link';
  const maybe = partners.filter((p) => p && p.same !== false);
  if (partners.length && !maybe.length) return 'otherGame';
  if (maybe.length && !maybe.some((p) => p.online)) return 'offline';
  return null;
}

/** The partners a reason is about (for the words: one name or "your partners"). */
export function worldWhySlots(why, partners = []) {
  if (why === 'otherGame') return partners.filter((p) => p && p.same === false).map((p) => p.slot);
  if (why === 'offline') return partners.filter((p) => p && p.same !== false && !p.online).map((p) => p.slot);
  return [];
}

/**
 * Why a ROM has no Shared World table, from what the player page found: `entry` (shared/live/parse.mjs findEntry, or
 * null), the header's game `code`, and whether the ROM is a known hack (`hack`). 'game' | 'language' | 'hack' | 'gen5'.
 * A DS or GBA game code ends in its region/language letter (E USA, P Europe, D German, F French, I Italian, S Spanish,
 * J Japanese, K Korean): a code whose first three letters are a known game's in another letter is that game in
 * another language. `known`: those first three letters of the games with a table.
 */
export function tableWhy({ system, entry = null, code = '', hack = false, known = [] } = {}) {
  const c = String(code || '').toUpperCase();
  if (hack || entry?.hack) return 'hack';
  if (system === 'nds' && entry?.gen === 5) return 'gen5';
  if (system === 'nds' && /^[A-Z0-9]{4}$/.test(c) && c[3] !== 'E' && (entry?.scanOnly || known.includes(c.slice(0, 3)))) return 'language';
  if (system === 'gba' && /^[A-Z0-9]{4}$/.test(c) && !entry?.world && known.includes(c.slice(0, 3))) return 'language';
  if (entry?.scanOnly) return 'language';
  return 'game';
}

/** The first three letters of the game codes of every entry with a Shared World table (tableWhy's `known`). */
export function worldCodes(addresses) {
  const out = new Set();
  for (const g of addresses?.games || []) {
    if (!g.world) continue;
    for (const c of [].concat(g.match?.gameCode || [])) if (typeof c === 'string' && c.length === 4) out.add(c.slice(0, 3).toUpperCase());
  }
  return [...out];
}
