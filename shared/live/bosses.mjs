// Which trainers are bosses – gym leaders, the Elite Four, the champion – for Boss sudden death (shared/modes.mjs): a
// faint in their battle ends the run. Only for the games where both halves are known for sure (BOSS_GAMES there):
//
//  - the trainer of the running battle: shared/live/raidhp.mjs battleTrainerId (the raid reader's addresses, checked in
//    the running games)
//  - who is a boss:
//    Red/Blue (US) by trainer class (pokered constants/trainer_constants.asm), each checked against the ROM: the
//      classes' first parties in TrainerDataPointers (0x39D3B) are the leaders' and the Elite Four's (Brock: Geodude
//      12, Onix 14 …). Giovanni is a boss only as Viridian City's leader – his third party; his first two are the
//      Rocket Hideout's and Silph Co.'s. The champion is the rival's third class (RIVAL3).
//    Crystal (US) by trainer class, checked against the ROM's class names (0x2C1EF: "LEADER" 1–8, 17–19, 21, 26, 35, 46,
//      64; "ELITE FOUR" 11, 13–15; "CHAMPION" 16)
//    FireRed/LeafGreen and Emerald (US) by the class of the battle's trainer in the ROM's trainer table (romBosses below
//      – a randomizer renames classes, but keeps them): FireRed/LeafGreen LEADER 84, ELITE FOUR 87, CHAMPION 90 (the
//      Hoenn classes 23/24/30 left in the ROM belong to no battle); Emerald ELITE FOUR 31, LEADER 32, CHAMPION 38 –
//      checked against the class names in both ROMs (romcaps.mjs gen3Classes).

import { gen3Trainers } from './romcaps.mjs';

const GB_BOSS_CLASSES = {
  // pokered: BRUNO 33, BROCK 34 … SABRINA 40, RIVAL3 43, LORELEI 44, AGATHA 46, LANCE 47 – GIOVANNI 29 only as no. 3
  red: { classes: new Set([33, 34, 35, 36, 37, 38, 39, 40, 43, 44, 46, 47]), only: new Map([[29, new Set([3])]]) },
  // pokecrystal
  crystal: { classes: new Set([1, 2, 3, 4, 5, 6, 7, 8, 11, 13, 14, 15, 16, 17, 18, 19, 21, 26, 35, 46, 64]), only: new Map() },
};
const GB_GAMES = { red_us: 'red', blue_us: 'red', crystal_us: 'crystal' };

/** The boss classes of the Gen 3 games by their game code (romBosses). */
export const GEN3_BOSS_CLASSES = { BPRE: [84, 87, 90], BPGE: [84, 87, 90], BPEE: [31, 32, 38] };

/**
 * The bosses of a GBA ROM (FireRed/LeafGreen/Emerald by their game code – a randomized one too): the ids of every
 * trainer whose class is a boss's, from the ROM's trainer table. → { ids: [...] } or null (another game, no table).
 */
export function romBosses(rom, table) {
  if (!rom || rom.length < 0x200) return null;
  const code = String.fromCharCode(...rom.subarray(0xac, 0xb0));
  const classes = GEN3_BOSS_CLASSES[code];
  if (!classes) return null;
  const tr = gen3Trainers(rom, table);
  if (!tr) return null;
  const ids = tr.list.filter((t) => t.n > 0 && classes.includes(t.cls)).map((t) => t.id);
  return ids.length ? { ids } : null;
}

/**
 * Is the battle's trainer `trainerId` (battleTrainerId) a boss in game `gameId`? `rom`: the ROM's bosses (romBosses –
 * the play view has them from the server's ROM scan) for the GBA games. false when it can't be told.
 */
export function isBossTrainer(gameId, trainerId, rom = null) {
  if (!Number.isInteger(trainerId) || trainerId <= 0) return false;
  const gb = GB_BOSS_CLASSES[GB_GAMES[gameId]];
  if (gb) {
    const cls = trainerId >> 8;
    const no = trainerId & 0xff;
    return gb.classes.has(cls) || !!gb.only.get(cls)?.has(no);
  }
  if (['firered_us', 'leafgreen_us', 'emerald_us'].includes(gameId)) return Array.isArray(rom?.ids) && rom.ids.includes(trainerId);
  return false;
}
