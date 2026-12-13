// Encounter areas for Definitive HeartGold in progression order, with HGSS met-location IDs
// (research/hgss_locations_en.json) and boss milestones. Ace levels were read from the
// hack's trainer files (research/defhg_research.md) — Definitive HG has no built-in level caps,
// so these are the natural caps a Nuzlocke uses.

const A = (key, name, met = [], extra = {}) => ({ kind: 'area', key, name, met, ...extra });
const B = (key, name, cap, extra = {}) => ({ kind: 'boss', key, name, cap, ...extra });

/**
 * Ace levels of vanilla HeartGold/SoulSilver (the PROGRESSION caps are Definitive HG's). Falkner's ace is his Pidgeotto
 * at 13 (Gold/Silver/Crystal's was 9), the rival's at Azalea Town 18 (Serebii, PokémonDB).
 */
export const VANILLA_CAPS = {
  'rival-1': 5, falkner: 13, bugsy: 17, 'rival-2': 18, whitney: 19, morty: 25, chuck: 31, jasmine: 35, pryce: 34, 'rival-3': 32,
  clair: 41, 'rival-4': 38, will: 42, koga: 44, bruno: 46, karen: 47, lance: 50, 'kanto-leaders': 60, blue: 60, red: 88,
};

export const PROGRESSION = [
  A('starter', 'Starter', [], { region: 'Johto', special: 'starter', hint: 'Your first Pokémon from Prof. Elm' }),
  A('new-bark', 'New Bark Town', [126], { region: 'Johto', hint: 'Surf/fishing – only reachable later' }),
  A('route-29', 'Route 29', [177], { region: 'Johto' }),
  A('cherrygrove', 'Cherrygrove City', [127], { region: 'Johto' }),
  A('route-30', 'Route 30', [178], { region: 'Johto' }),
  A('route-31', 'Route 31', [179], { region: 'Johto' }),
  A('violet', 'Violet City', [128], { region: 'Johto' }),
  A('sprout-tower', 'Sprout Tower', [204], { region: 'Johto' }),
  B('rival-1', 'Rival (Cherrygrove)', 18, { optional: true }),
  B('falkner', 'Falkner', 15, { badge: 0 }),
  A('route-32', 'Route 32', [180], { region: 'Johto' }),
  A('ruins-of-alph', 'Ruins of Alph', [209], { region: 'Johto' }),
  A('union-cave', 'Union Cave', [210], { region: 'Johto' }),
  A('route-33', 'Route 33', [181], { region: 'Johto' }),
  A('azalea', 'Azalea Town', [129], { region: 'Johto' }),
  A('slowpoke-well', 'Slowpoke Well', [211], { region: 'Johto' }),
  B('bugsy', 'Bugsy', 20, { badge: 1 }),
  A('ilex-forest', 'Ilex Forest', [214], { region: 'Johto' }),
  B('rival-2', 'Rival (Azalea)', 26, { optional: true }),
  A('route-34', 'Route 34', [182], { region: 'Johto' }),
  A('goldenrod', 'Goldenrod City', [131, 215], { region: 'Johto' }),
  B('whitney', 'Whitney', 24, { badge: 2 }),
  A('route-35', 'Route 35', [183], { region: 'Johto' }),
  A('national-park', 'National Park', [207], { region: 'Johto' }),
  A('route-36', 'Route 36', [184], { region: 'Johto' }),
  A('route-37', 'Route 37', [185], { region: 'Johto' }),
  A('ecruteak', 'Ecruteak City', [133], { region: 'Johto' }),
  A('burned-tower', 'Burned Tower', [206], { region: 'Johto' }),
  B('morty', 'Morty', 30, { badge: 3 }),
  A('route-38', 'Route 38', [186], { region: 'Johto' }),
  A('route-39', 'Route 39', [187], { region: 'Johto' }),
  A('olivine', 'Olivine City', [132, 212], { region: 'Johto' }),
  A('route-40', 'Route 40', [188], { region: 'Johto' }),
  A('route-41', 'Route 41', [189], { region: 'Johto' }),
  A('whirl-islands', 'Whirl Islands', [218], { region: 'Johto' }),
  A('cianwood', 'Cianwood City', [130], { region: 'Johto' }),
  B('chuck', 'Chuck', 35, { badge: 4 }),
  A('route-47', 'Route 47', [195], { region: 'Johto' }),
  A('route-48', 'Route 48', [196], { region: 'Johto' }),
  A('cliff-cave', 'Cliff Cave', [228, 234], { region: 'Johto' }),
  A('safari-zone', 'Safari Zone', [202, 227], { region: 'Johto' }),
  B('jasmine', 'Jasmine', 35, { badge: 5 }),
  A('route-42', 'Route 42', [190], { region: 'Johto' }),
  A('mt-mortar', 'Mt. Mortar', [216], { region: 'Johto' }),
  A('mahogany', 'Mahogany Town', [134], { region: 'Johto' }),
  A('route-43', 'Route 43', [191], { region: 'Johto' }),
  A('lake-of-rage', 'Lake of Rage', [135], { region: 'Johto' }),
  A('rocket-hq', 'Team Rocket HQ', [213], { region: 'Johto' }),
  B('pryce', 'Pryce', 42, { badge: 6 }),
  B('rival-3', 'Rival (Radio Tower)', 40, { optional: true }),
  A('route-44', 'Route 44', [192], { region: 'Johto' }),
  A('ice-path', 'Ice Path', [217], { region: 'Johto' }),
  A('blackthorn', 'Blackthorn City', [136], { region: 'Johto' }),
  B('clair', 'Clair', 46, { badge: 7 }),
  A('dragons-den', "Dragon's Den", [222], { region: 'Johto' }),
  A('route-45', 'Route 45', [193], { region: 'Johto' }),
  A('route-46', 'Route 46', [194], { region: 'Johto' }),
  A('dark-cave', 'Dark Cave', [220], { region: 'Johto' }),
  A('route-27', 'Route 27', [175], { region: 'Johto' }),
  A('tohjo-falls', 'Tohjo Falls', [223], { region: 'Johto' }),
  A('route-26', 'Route 26', [174], { region: 'Johto' }),
  B('rival-4', 'Rival (Victory Road)', 50, { optional: true }),
  A('victory-road', 'Victory Road', [221], { region: 'Johto' }),
  B('will', 'Will (Elite Four)', 52),
  B('koga', 'Koga (Elite Four)', 54),
  B('bruno', 'Bruno (Elite Four)', 56),
  B('karen', 'Karen (Elite Four)', 58),
  B('lance', 'Lance (Champion)', 60),
  A('bell-tower', 'Bell Tower', [205, 230], { region: 'Johto', hint: 'Ho-Oh / Bell Tower' }),
  A('embedded-tower', 'Embedded Tower', [232], { region: 'Johto' }),
  A('ss-aqua', 'S.S. Aqua', [226], { region: 'Kanto' }),
  A('vermilion', 'Vermilion City', [143], { region: 'Kanto' }),
  A('route-6', 'Route 6', [154], { region: 'Kanto' }),
  A('saffron', 'Saffron City', [148], { region: 'Kanto' }),
  A('route-5', 'Route 5', [153], { region: 'Kanto' }),
  A('cerulean', 'Cerulean City', [141], { region: 'Kanto' }),
  A('route-24', 'Route 24', [172], { region: 'Kanto' }),
  A('route-25', 'Route 25', [173], { region: 'Kanto' }),
  A('route-9', 'Route 9', [157], { region: 'Kanto' }),
  A('rock-tunnel', 'Rock Tunnel', [200], { region: 'Kanto' }),
  A('route-10', 'Route 10', [158], { region: 'Kanto' }),
  A('power-plant', 'Power Plant', [201], { region: 'Kanto' }),
  A('lavender', 'Lavender Town', [142], { region: 'Kanto' }),
  A('route-8', 'Route 8', [156], { region: 'Kanto' }),
  A('route-7', 'Route 7', [155], { region: 'Kanto' }),
  A('celadon', 'Celadon City', [144], { region: 'Kanto' }),
  A('route-16', 'Route 16', [164], { region: 'Kanto' }),
  A('route-17', 'Route 17', [165], { region: 'Kanto' }),
  A('route-18', 'Route 18', [166], { region: 'Kanto' }),
  A('route-11', 'Route 11', [159], { region: 'Kanto' }),
  A('digletts-cave', "Diglett's Cave", [197], { region: 'Kanto' }),
  A('route-12', 'Route 12', [160], { region: 'Kanto' }),
  A('route-13', 'Route 13', [161], { region: 'Kanto' }),
  A('route-14', 'Route 14', [162], { region: 'Kanto' }),
  A('route-15', 'Route 15', [163], { region: 'Kanto' }),
  A('fuchsia', 'Fuchsia City', [145], { region: 'Kanto' }),
  A('route-2', 'Route 2', [150], { region: 'Kanto' }),
  A('viridian-forest', 'Viridian Forest', [224], { region: 'Kanto' }),
  A('pewter', 'Pewter City', [140], { region: 'Kanto' }),
  A('route-3', 'Route 3', [151], { region: 'Kanto' }),
  A('mt-moon', 'Mt. Moon', [198], { region: 'Kanto' }),
  A('route-4', 'Route 4', [152], { region: 'Kanto' }),
  A('viridian', 'Viridian City', [139], { region: 'Kanto' }),
  A('route-22', 'Route 22', [170], { region: 'Kanto' }),
  A('route-1', 'Route 1', [149], { region: 'Kanto' }),
  A('pallet', 'Pallet Town', [138], { region: 'Kanto' }),
  A('route-21', 'Route 21', [169], { region: 'Kanto' }),
  A('cinnabar', 'Cinnabar Island', [146], { region: 'Kanto' }),
  A('route-20', 'Route 20', [168], { region: 'Kanto' }),
  A('seafoam', 'Seafoam Islands', [203], { region: 'Kanto' }),
  A('route-19', 'Route 19', [167], { region: 'Kanto' }),
  B('kanto-leaders', 'Kanto Gym Leaders (Blaine 64)', 62, { badgesFrom: 8 }),
  B('blue', 'Blue', 70),
  A('route-28', 'Route 28', [176], { region: 'Kanto' }),
  A('mt-silver', 'Mt. Silver', [137, 219], { region: 'Kanto' }),
  A('cerulean-cave', 'Cerulean Cave', [199], { region: 'Kanto' }),
  B('red', 'Red', 88),
];

export const AREAS = PROGRESSION.filter((x) => x.kind === 'area');
export const BOSSES = PROGRESSION.filter((x) => x.kind === 'boss');

const MET_TO_AREA = new Map();
for (const a of AREAS) for (const id of a.met) if (!MET_TO_AREA.has(id)) MET_TO_AREA.set(id, a.key);

/** Map a met-location ID from the save file to an area key (null = unknown / special). */
export function areaForMetLocation(id) {
  return MET_TO_AREA.get(id) || null;
}

/**
 * Which curated caps a HeartGold/SoulSilver run has: 'vanilla' (the unmodified game: VANILLA_CAPS), 'definitive'
 * (Definitive HG – PROGRESSION's own) or null. Null for any other hack built on it (Sacred Gold, Storm Silver, one the
 * player only named …): its trainers are its own, and neither list fits them – no cap beats a wrong one. Definitive HG
 * is told by its catalog id (run created from it, or an already-patched ROM linked to it) or the patch's name (runs
 * from before patches carried an id; the known patch is named by its SHA-1: server/lib/roms.mjs KNOWN_PATCHES).
 */
export function hgssCaps(manifest) {
  const g = manifest?.game || {};
  const p = manifest?.patch || null;
  const dhg = 'definitive-heartgold';
  if (g.hackId === dhg || p?.hackId === dhg || /definitive\s*heart\s*gold/i.test(`${p?.name || ''} ${g.hackName || ''}`)) return 'definitive';
  return p || g.hackId || g.hackName ? null : 'vanilla';
}

/**
 * Level cap = ace level of the next unbeaten mandatory boss. Badge-based: 0..7 Johto
 * gyms, then E4 (until 8 badges + champion), Kanto leaders, Blue, Red. A boss marked as defeated on the board counts
 * as beaten too – a gym leader as well, before the badge was read from the game (not playing right now, an older
 * savestate, a game whose badges aren't read): marking Falkner beaten moves the cap on to Bugsy.
 */
export function levelCapFor(badgeCount, defeated = {}, vanilla = false) {
  const mandatory = BOSSES.filter((b) => !b.optional).map((b) => (vanilla && VANILLA_CAPS[b.key] ? { ...b, cap: VANILLA_CAPS[b.key] } : b));
  const kanto = mandatory.findIndex((b) => b.badgesFrom !== undefined);
  for (const [i, b] of mandatory.entries()) {
    if (b.badge !== undefined) {
      if (badgeCount <= b.badge && !defeated[b.key]) return { boss: b, cap: b.cap };
      continue;
    }
    if (b.badgesFrom !== undefined) {
      // Blue's gym only opens with the other seven Kanto badges: at 15 badges the next boss is Blue.
      if (badgeCount < 15 && !defeated[b.key]) return { boss: b, cap: b.cap };
      continue;
    }
    // Kanto badges only come after the Elite Four: a 9th badge means everything before Kanto is beaten,
    // and the 16th badge is Blue's.
    if (kanto >= 0 && i < kanto && badgeCount > 8) continue;
    if (b.key === 'blue' && badgeCount >= 16) continue;
    if (!defeated[b.key]) return { boss: b, cap: b.cap };
  }
  return { boss: null, cap: 100 };
}

/**
 * Vanilla level caps for games without a curated route list: ace level of the n-th gym leader, then the
 * champion (Gen 2: Kanto leaders, Blue, Red). Index = badges owned. These are the unmodified games – a randomizer's
 * trainer level change is applied on top by shared/caps.mjs (and in a randomized Gen 5 game the caps read from it win).
 */
const GYM_CAPS = {
  rb: { caps: [14, 21, 24, 29, 43, 43, 47, 50], after: [{ name: 'Champion', cap: 65 }] },
  yellow: { caps: [12, 21, 28, 32, 50, 50, 54, 55], after: [{ name: 'Champion', cap: 65 }] },
  // Kanto badges only come after the Elite Four, so a 9th badge means Lance is beaten.
  gs: { caps: [9, 16, 20, 25, 30, 35, 35, 40], after: [{ name: 'Lance', cap: 50, below: 9 }, { name: 'Blue', cap: 58, below: 16 }, { name: 'Red', cap: 81 }] },
  crystal: { caps: [9, 16, 20, 25, 30, 35, 35, 41], after: [{ name: 'Lance', cap: 50, below: 9 }, { name: 'Blue', cap: 58, below: 16 }, { name: 'Red', cap: 81 }] },
  // Gen 5 (Normal mode): no badge after the eighth, so the Elite Four's ace stays the cap from there (Black/White: N and
  // Ghetsis follow right after them, Black 2/White 2: Iris)
  bw: { caps: [14, 20, 23, 27, 31, 35, 39, 43], after: [{ name: 'Elite Four', cap: 50 }] },
  b2w2: { caps: [13, 18, 24, 30, 33, 39, 48, 51], after: [{ name: 'Elite Four', cap: 58 }] },
  // Gen 6 (Bulbapedia, each leader's first battle): the Elite Four's ace stays the cap after the eighth badge – the
  // champion follows right after them (X/Y: Diantha 68, ORAS: Steven 59)
  xy: { caps: [12, 25, 32, 34, 37, 42, 48, 59], leaders: ['Viola', 'Grant', 'Korrina', 'Ramos', 'Clemont', 'Valerie', 'Olympia', 'Wulfric'], after: [{ name: 'Elite Four', cap: 65 }] },
  oras: { caps: [14, 16, 21, 28, 30, 35, 45, 46], leaders: ['Roxanne', 'Brawly', 'Wattson', 'Flannery', 'Norman', 'Winona', 'Tate & Liza', 'Wallace'], after: [{ name: 'Elite Four', cap: 55 }] },
  // Gen 7 has no badges: the island challenge's trials and grand trials in story order (Bulbapedia: the totem's or the
  // kahuna's ace), counted by the trial Z-Crystals in the bag (TRIAL_CRYSTALS) – index = trials passed. Sun/Moon: Hapu's
  // grand trial comes before Vast Poni Canyon's Totem Kommo-o; Ultra Sun/Ultra Moon: Kommo-o, Mina's trial, then Hapu.
  // `kinds`: a totem's battle (the randomizer's totem level change applies – UPR ZX randomizeTotemPokemon, its allies
  // too), a kahuna's grand trial or Mina's trial (trainer battles: the trainer level change). Ilima's entry is his
  // trial's totem in Verdant Cavern, not the battle against Ilima in Hau'oli City before it (T95).
  sm: {
    trials: true, caps: [12, 15, 20, 22, 24, 27, 29, 33, 39, 48, 45],
    leaders: ['Ilima', 'Hala', 'Lana', 'Kiawe', 'Mallow', 'Olivia', 'Sophocles', 'Acerola', 'Nanu', 'Hapu', 'Vast Poni Canyon'],
    kinds: ['totem', 'grand', 'totem', 'totem', 'totem', 'grand', 'totem', 'totem', 'grand', 'grand', 'totem'],
    after: [{ name: 'Elite Four', cap: 55 }],
  },
  usum: {
    trials: true, caps: [12, 16, 20, 22, 24, 28, 33, 35, 44, 49, 55, 54],
    leaders: ['Ilima', 'Hala', 'Lana', 'Kiawe', 'Mallow', 'Olivia', 'Sophocles', 'Acerola', 'Nanu', 'Vast Poni Canyon', 'Mina', 'Hapu'],
    kinds: ['totem', 'grand', 'totem', 'totem', 'totem', 'grand', 'totem', 'totem', 'grand', 'totem', 'trial', 'grand'],
    after: [{ name: 'Elite Four', cap: 57 }],
  },
};

/**
 * The bag's Z-Crystals (the Z-Crystal pocket's item ids, PKHeX ItemStorage7 ZCrystalKey) that mark a trial or grand
 * trial passed: each comes only from its trial (Bulbapedia) and stays in the bag when given to a Pokémon to hold. Not
 * the others the story hands out (Steelium Z from Molayne, Buginium Z from Guzma …) – nor Sun/Moon's Fairium Z, Mina's
 * gift without a trial there. Normalium Z 807, Firium 808, Waterium 809, Electrium 810, Grassium 811, Fightinium 813,
 * Groundium 815, Rockium 819, Ghostium 820, Dragonium 821, Darkinium 822, Fairium 824.
 */
export const TRIAL_CRYSTALS = Object.freeze({
  sm: Object.freeze([807, 813, 809, 808, 811, 819, 810, 820, 822, 815, 821]),
  usum: Object.freeze([807, 813, 809, 808, 811, 819, 810, 820, 822, 821, 824, 815]),
});

/** How many trials a Sun/Moon or Ultra Sun/Ultra Moon player passed, from the item ids in their Z-Crystal pocket. */
export function trialsPassed(family, zCrystals) {
  const set = TRIAL_CRYSTALS[family];
  if (!set || !Array.isArray(zCrystals)) return undefined;
  return set.filter((id) => zCrystals.includes(id)).length;
}

/** Does this vanilla cap family count trials (Gen 7) rather than badges? */
export const capsByTrials = (family) => !!GYM_CAPS[family]?.trials;

export function gymCapsFamily(gameId = '') {
  // (a catalog game of another release: "pokemon-black-kr", "pokemon-platinum-eu" – the same curated caps)
  const id = String(gameId).replace(/-(de|jp|fr|es|it|kr|eu)$/, '');
  return {
    'pokemon-red': 'rb', 'pokemon-blue': 'rb', 'pokemon-green': 'rb', 'pokemon-yellow': 'yellow', 'pokemon-gold': 'gs', 'pokemon-silver': 'gs', 'pokemon-crystal': 'crystal',
    'pokemon-black': 'bw', 'pokemon-white': 'bw', 'pokemon-black-2': 'b2w2', 'pokemon-white-2': 'b2w2',
    'pokemon-x': 'xy', 'pokemon-y': 'xy', 'pokemon-omega-ruby': 'oras', 'pokemon-alpha-sapphire': 'oras',
    'pokemon-sun': 'sm', 'pokemon-moon': 'sm', 'pokemon-ultra-sun': 'usum', 'pokemon-ultra-moon': 'usum',
  }[id] || null;
}

/**
 * { cap, boss: { key, badge?, leader?, name? } } for a vanilla game by badge count (Gen 7: trials passed – the boss
 * then is { key: 'trial<n>', name, trial: 'totem' | 'grand' | 'trial' }, no badge), or null when unknown.
 */
export function vanillaCapFor(family, badgeCount) {
  const f = GYM_CAPS[family];
  if (!f || badgeCount === undefined || badgeCount === null) return null;
  if (badgeCount < f.caps.length) {
    const leader = f.leaders?.[badgeCount];
    if (f.trials) return { cap: f.caps[badgeCount], boss: { key: `trial${badgeCount + 1}`, name: leader, trial: f.kinds?.[badgeCount] || 'trial' } };
    return { cap: f.caps[badgeCount], boss: { key: `gym${badgeCount + 1}`, badge: badgeCount, ...(leader ? { leader } : {}) } };
  }
  for (const a of f.after) if (!a.below || badgeCount < a.below) return { cap: a.cap, boss: { key: a.name.toLowerCase(), name: a.name } };
  const last = f.after.at(-1);
  return { cap: last.cap, boss: { key: last.name.toLowerCase(), name: last.name } };
}

/**
 * The cap with `badges` from the caps read from the game's own trainers (shared/live/romcaps.mjs: { caps, leaders,
 * final }, filed per player as `romcaps:<slot>` by the play view): the ace of the leader of badge n + 1, after the last
 * badge the champion's. → { cap, boss: { key, badge?, leader?, name? } } or null (no caps, badges unknown, nothing after
 * the last badge).
 */
export function romCapFor(rc, badges) {
  if (!Array.isArray(rc?.caps) || !rc.caps.length || !Number.isInteger(badges) || badges < 0) return null;
  if (badges < rc.caps.length) {
    const cap = rc.caps[badges];
    return Number.isInteger(cap) ? { cap, boss: { key: `gym${badges + 1}`, badge: badges, leader: typeof rc.leaders?.[badges] === 'string' ? rc.leaders[badges] : null } } : null;
  }
  const f = rc.final;
  return f && Number.isInteger(f.cap) ? { cap: f.cap, boss: { key: f.name === 'Champion' ? 'champion' : 'elite four', name: f.name } } : null;
}

/** A trainer name as the game writes it, for display: "BROCK" → "Brock", "LT. SURGE" → "Lt. Surge" (mixed case stays). */
export const prettyTrainer = (s) => (s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.&-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : s || '');
