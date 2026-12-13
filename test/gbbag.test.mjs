// The Gen 1/2 bag where it isn't at the retail address or isn't the retail size (#94: "Your bag wasn't found" in Yellow):
// shared/live/cheats.mjs gbFind – the known place with another capacity (Yellow Legacy's 59 items, Crystal Legacy's
// 84), then WRAMX, always by what lies around the bag (Gen 1: money, rival name, the player's trainer ID; Gen 2: money,
// TM/HM pocket, key items, ball pocket), and only where exactly one place fits. Synthetic RAM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findEntry } from '../shared/live/parse.mjs';
import { addItem, applyCheat, moneyCheat, readMoneyFor, readBalls, bagRoom, bagItems, RARE_CANDY } from '../shared/live/cheats.mjs';

const TABLE = JSON.parse(readFileSync(new URL('../shared/data/addresses.json', import.meta.url)));
const RED = findEntry(TABLE, { platform: 'gb', title: 'POKEMON RED' });
const YELLOW = findEntry(TABLE, { platform: 'gb', title: 'POKEMON YELLOW' });
const CRYSTAL = findEntry(TABLE, { platform: 'gbc', title: 'PM_CRYSTAL', code: 'BYTE' });
const GOLD = findEntry(TABLE, { platform: 'gbc', title: 'POKEMON_GLD', code: 'AAUE' });

/** Game Boy bus memory 0xC000–0xDFFF (zeros), with a write counter. */
function memory() {
  const ram = new Uint8Array(0x2000);
  return {
    writes: 0,
    poke(addr, bytes) { ram.set(bytes, addr - 0xc000); },
    read(addr, len) { return addr >= 0xc000 && addr + len <= 0xe000 ? ram.slice(addr - 0xc000, addr - 0xc000 + len) : null; },
    write(addr, bytes) {
      this.writes++;
      ram.set(bytes, addr - 0xc000);
      return true;
    },
  };
}

const ID = 0x1234;
/** A Gen 1 team of one Pokémon with trainer ID `ot` (party_struct OT ID at +0x0C). */
function team1(m, e, ot = ID) {
  m.poke(parseInt(e.partyCountAddr, 16), [1, 0x54, 0xff]); // (Pikachu's index)
  m.poke(parseInt(e.partyAddr, 16) + 0x0c, [ot >> 8, ot & 0xff]);
}
/** A Gen 1 bag of `cap` slots at `s` holding `items` ([id, qty]…), then the money (BCD), rival name and trainer ID. */
function bag1(m, s, items, { cap = 20, money = [0x01, 0x23, 0x45], id = ID } = {}) {
  m.poke(s, [items.length, ...items.flat(), 0xff]);
  const end = s + 2 + cap * 2;
  m.poke(end, money);
  m.poke(end + 3, [0x81, 0x8b, 0x94, 0x84, 0x50]); // "BLUE"
  m.poke(end + 0x12, [id >> 8, id & 0xff]);
}
const filler = (n, base = 0x0a) => Array.from({ length: n }, (_, i) => [base + i, 1 + i]); // (no Rare Candy among them)

test('Gen 1: a bigger bag at the known place (Yellow Legacy: 59 items) – found by its capacity, written within it', async () => {
  const m = memory();
  team1(m, YELLOW);
  bag1(m, 0xd31c, filler(25), { cap: 59 });
  const r = addItem(YELLOW, m, {}, RARE_CANDY[1], 10);
  assert.deepEqual(r, { ok: true, before: 0, after: 10, added: 10 });
  assert.deepEqual([...m.read(0xd31c + 1 + 25 * 2, 3)], [0x28, 10, 0xff]);
  assert.equal(m.read(0xd31c, 1)[0], 26);
  // the money is behind the 59 slots, not where the retail game keeps it
  assert.equal(await readMoneyFor(YELLOW, m.read, {}), 12345);
  assert.deepEqual(await moneyCheat(YELLOW, m, {}, 1000), { ok: true, before: 12345, after: 13345, added: 1000 });
  assert.deepEqual([...m.read(0xd31c + 2 + 59 * 2, 3)], [0x01, 0x33, 0x45]);
  // room for 59, the bag's own size – not 20
  assert.equal(bagRoom(YELLOW, m.read, {}, 0x14, 1, { pocket: null }), true);
  assert.equal(bagItems(YELLOW, m.read, {}).length, 26);
});

test('Gen 1: the bag elsewhere in WRAMX is found when exactly one place fits – never two, never without the trainer ID', () => {
  const s = 0xd31d + 0x30;
  const m = memory();
  team1(m, RED);
  bag1(m, s, [[0x14, 5], [0x04, 3]]);
  assert.deepEqual(applyCheat('pokeBall', RED, m, {}, { amount: 10 }), { ok: true, before: 3, after: 13, added: 10 });
  assert.deepEqual([...m.read(s, 6)], [2, 0x14, 5, 0x04, 13, 0xff]);
  assert.equal(readBalls(RED, m.read), 13);

  // two places that both look like the bag: neither is written
  const two = memory();
  team1(two, RED);
  bag1(two, s, [[0x14, 5]]);
  bag1(two, s + 0x80, [[0x14, 5]]);
  const r2 = addItem(RED, two, {}, RARE_CANDY[1], 1);
  assert.deepEqual(r2, { error: 'notFound', why: 'end · search ambiguous' });
  assert.equal(two.writes, 0);
  assert.equal(readBalls(RED, two.read), null);

  // the trainer ID behind it isn't the team's: not the player's bag
  const other = memory();
  team1(other, RED, 0x9999);
  bag1(other, s, [[0x14, 5]]);
  assert.deepEqual(addItem(RED, other, {}, RARE_CANDY[1], 1), { error: 'notFound', why: 'end · search none' });
  assert.equal(other.writes, 0);
  // no rival name behind the money: no bag either
  const noName = memory();
  team1(noName, RED);
  bag1(noName, s, [[0x14, 5]]);
  noName.poke(s + 42 + 3, [0, 0, 0, 0, 0]);
  assert.equal(addItem(RED, noName, {}, RARE_CANDY[1], 1).error, 'notFound');
  assert.equal(noName.writes, 0);
});

test('Gen 1: the retail bag stays where it was – with the team\'s trainer ID, and without one (only traded Pokémon)', () => {
  const m = memory();
  team1(m, RED);
  bag1(m, 0xd31d, [[0x14, 5]]);
  assert.deepEqual(addItem(RED, m, {}, RARE_CANDY[1], 99), { ok: true, before: 0, after: 99, added: 99 });
  assert.deepEqual([...m.read(0xd31d, 6)], [2, 0x14, 5, 0x28, 99, 0xff]);
  const traded = memory();
  team1(traded, RED, 0x4321);
  bag1(traded, 0xd31d, [[0x14, 5]]);
  assert.equal(addItem(RED, traded, {}, RARE_CANDY[1], 1).ok, true);
  // a full retail bag is still full at 20
  const full = memory();
  team1(full, RED);
  bag1(full, 0xd31d, filler(20));
  assert.deepEqual(addItem(RED, full, {}, RARE_CANDY[1], 1), { error: 'full' });
  assert.equal(full.writes, 0);
});

// #94's game: the English Yellow (USA/Europe – one ROM for both) keeps its bag one byte lower than Red/Blue (pokeyellow
// wNumBagItems 0xD31C, wPlayerMoney 0xD346). A late-game bag as in the report (Saffron City): TMs, HMs, a nearly full bag.
test('Gen 1 (#94): the English Yellow\'s bag – a late-game bag with TMs and HMs, Rare Candies onto their stack', () => {
  const m = memory();
  team1(m, YELLOW);
  const items = [[0x04, 7], [0x10, 3], [0x14, 12], [0x28, 4], [0x11, 2], [0xc4, 1], [0xc5, 1], [0xc8, 1], [0xcd, 1], [0xd3, 1], [0x31, 1], [0x29, 5]];
  bag1(m, 0xd31c, items, { money: [0x04, 0x56, 0x78] });
  assert.deepEqual(addItem(YELLOW, m, {}, RARE_CANDY[1], 10), { ok: true, before: 4, after: 14, added: 10 });
  assert.deepEqual([...m.read(0xd31c + 1 + 3 * 2, 2)], [0x28, 14]);
  // nothing at Red's address (one byte up) was touched, the money is where pokeyellow keeps it
  assert.equal(m.writes, 1);
  assert.deepEqual([...m.read(0xd346, 3)], [0x04, 0x56, 0x78]);
});

/** A Gen 2 bag at `s`: money and TM/HM pocket before it, `cap` item slots, key items, ball pocket. */
function bag2(m, s, items, { cap = 20, keys = [0x07], balls = [[0x05, 4]], money = 5000, tms = 2 } = {}) {
  m.poke(s - 0x44, [(money >> 16) & 0xff, (money >> 8) & 0xff, money & 0xff]);
  m.poke(s - 57, Array.from({ length: 57 }, (_, i) => (i < 5 ? tms : 0)));
  m.poke(s, [items.length, ...items.flat(), 0xff]);
  const k = s + 2 + cap * 2;
  m.poke(k, [keys.length, ...keys, 0xff]);
  m.poke(k + 27, [balls.length, ...balls.flat(), 0xff]);
  return k;
}

test('Gen 2: a bigger items pocket (Crystal Legacy: 84) – the items, key items and balls where that size puts them', async () => {
  const m = memory();
  const k = bag2(m, 0xd892, filler(30, 0x30), { cap: 84 });
  assert.deepEqual(addItem(CRYSTAL, m, {}, RARE_CANDY[2], 99), { ok: true, before: 0, after: 99, added: 99 });
  assert.equal(m.read(0xd892, 1)[0], 31);
  assert.deepEqual([...m.read(0xd892 + 1 + 30 * 2, 3)], [0x20, 99, 0xff]);
  assert.deepEqual(applyCheat('ultraBall', CRYSTAL, m, {}, { amount: 10 }), { ok: true, before: 0, after: 10, added: 10 });
  assert.deepEqual([...m.read(k + 27, 6)], [2, 0x05, 4, 0x02, 10, 0xff]);
  assert.equal(readBalls(CRYSTAL, m.read), 14);
  assert.equal(await readMoneyFor(CRYSTAL, m.read, {}), 5000);
});

test('Gen 2: the bag elsewhere – exactly one place with money, TMs, items, key items and balls; a ball id in the ball pocket only', () => {
  const s = 0xd5b7 + 0x40;
  const m = memory();
  bag2(m, s, [[0x12, 3]]);
  assert.equal(addItem(GOLD, m, {}, RARE_CANDY[2], 5).ok, true);
  assert.deepEqual([...m.read(s, 6)], [2, 0x12, 3, 0x20, 5, 0xff]);
  const two = memory();
  bag2(two, s, [[0x12, 3]]);
  bag2(two, s + 0x100, [[0x12, 3]]);
  assert.equal(addItem(GOLD, two, {}, RARE_CANDY[2], 5).why, 'end · search ambiguous');
  assert.equal(two.writes, 0);
  // something that isn't a ball in the ball pocket: not the bag
  const bad = memory();
  bag2(bad, s, [[0x12, 3]], { balls: [[0x12, 1]] });
  assert.equal(addItem(GOLD, bad, {}, RARE_CANDY[2], 5).error, 'notFound');
  assert.equal(bad.writes, 0);
});
