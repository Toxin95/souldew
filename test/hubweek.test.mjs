// Community › Home: the week worked out from the hub's answers (web/lib/hubweek.mjs) – the challenge's scene (biome,
// colour, seed), the field by deaths, the week's run, wipe and records, and the "Right now" ticker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { challengeType, challengeLook, parseWeek, isoWeekOf, fieldOf, barHeight, weekSpan, weekDigest, tickerItems, departureOf, departures, TYPE_COLOR } from '../web/lib/hubweek.mjs';

const tw = (id, name, text = '') => ({ id, name, text });

test('a monotype week takes its type’s biome and colour', () => {
  const look = (name) => challengeLook({ week: '2026-W49', twists: [tw('monotype', name)] });
  assert.deepEqual(look('Monotype Water'), { biome: 'coast', type: 'water', accent: TYPE_COLOR.water, seed: 202649 });
  assert.equal(look('Monotype Fire').biome, 'volcano');
  assert.equal(look('Monotype Ghost').biome, 'hollow');
  assert.equal(look('Monotype Rock').biome, 'quarry');
  assert.equal(look('Monotype Grass').biome, 'meadow');
  assert.equal(look('Monotype Ice').biome, 'coast');
  assert.equal(look('Monotype Dragon').biome, 'volcano');
  assert.equal(challengeType({ twists: [tw('monotype', 'Mono-type psychic')] }), 'psychic');
  assert.equal(challengeType({ twists: [tw('noItems', 'No items in battle')] }), null);
});

test('a chaotic week is the quarry, every other week the meadow; the seed is the ISO week', () => {
  assert.equal(challengeLook({ week: '2026-W02', twists: [tw('randomized', 'Randomized')] }).biome, 'quarry');
  const plain = challengeLook({ week: '2026-W02', twists: [tw('noItems', 'No items in battle')] });
  assert.equal(plain.biome, 'meadow');
  assert.equal(plain.type, null);
  assert.equal(plain.seed, 202602);
  assert.match(plain.accent, /^#[0-9a-f]{6}$/);
  assert.equal(challengeLook(null, new Date(2026, 11, 4)).seed, 202649, 'no challenge: this week');
  assert.equal(challengeLook({ week: 'bad' }, new Date(2027, 0, 1)).seed, 202653);
});

test('ISO weeks across the year boundary', () => {
  assert.deepEqual(parseWeek('2026-W49'), { year: 2026, week: 49 });
  assert.equal(parseWeek('49'), null);
  assert.equal(isoWeekOf(new Date(2026, 11, 4)).key, '2026-W49');
  assert.equal(isoWeekOf(new Date(2027, 0, 1)).key, '2026-W53');
  assert.equal(isoWeekOf(new Date(2025, 11, 29)).key, '2026-W01');
  const { start, end } = weekSpan(new Date(2026, 11, 6));
  assert.equal(start.getDay(), 1);
  assert.equal(start.getDate(), 30);
  assert.equal(end.getDate(), 6);
});

test('the field: runners still going by deaths, champions apart, the lead bar marked', () => {
  const lb = [
    { result: 'going', deaths: 0 }, { result: 'going', deaths: 2 }, { result: 'going', deaths: 2 },
    { result: 'going', deaths: 11 }, { result: 'won', deaths: 3 }, { result: 'wiped', deaths: 6 },
  ];
  const f = fieldOf({ leaderboard: lb });
  assert.equal(f.going, 4);
  assert.equal(f.won, 1);
  assert.equal(f.wiped, 1);
  assert.equal(f.cols.length, 10);
  assert.deepEqual(f.cols.map((c) => c.n), [1, 0, 2, 0, 0, 0, 0, 0, 1, 1]);
  assert.equal(f.cols[8].label, '8+');
  assert.ok(f.cols[2].lead && !f.cols[0].lead);
  assert.ok(f.cols[9].champ);
  assert.ok(fieldOf({}).cols.every((c) => !c.lead && c.n === 0));
  assert.equal(barHeight(0, 5), 0);
  assert.equal(barHeight(1, 100), 3);
  assert.equal(barHeight(5, 5), 44);
});

test('the week: run of the week (challenge winner first), most respected wipe, records', () => {
  const won = [
    { id: 'a', ended_at: '2026-12-01T10:00:00Z', duration_min: 900, deaths: 4 },
    { id: 'b', ended_at: '2026-12-02T10:00:00Z', duration_min: 600, deaths: 1, challenge_week: '2026-W49' },
    { id: 'c', ended_at: '2026-12-03T10:00:00Z', duration_min: 0, deaths: 0 },
  ];
  const graves = [
    { id: 'g1', ended_at: '2026-12-01T10:00:00Z', badges: 5, reactions: { f: 2 } },
    { id: 'g2', ended_at: '2026-12-02T10:00:00Z', badges: 2, reactions: { f: 9 } },
  ];
  const d = weekDigest({ hof: { newest: won[2], runs: won }, graves: { runs: graves }, challengeWeek: '2026-W49' });
  assert.equal(d.run.id, 'b');
  assert.equal(d.wipe.id, 'g2');
  assert.deepEqual(d.records.map((r) => [r.id, r.run.id, r.value]), [['fastest', 'b', 600], ['fewest', 'c', 0], ['furthest', 'g1', 5]]);
  assert.equal(d.champions, 3);
  assert.equal(d.wipes, 2);
  assert.equal(weekDigest({ hof: { newest: won[2], runs: won } }).run.id, 'c', 'no challenge winner: the newest champion');
  const empty = weekDigest();
  assert.equal(empty.run, null);
  assert.equal(empty.wipe, null);
  assert.deepEqual(empty.records, []);
});

test('the ticker: live first (≤3), then newest moments, each run once', () => {
  const u = (id) => ({ id, name: id });
  const items = tickerItems({
    live: { live: [{ user: u('l1') }, { user: u('l2') }, { user: u('l3') }, { user: u('l4') }] },
    hof: { newest: { id: 'r1', ended_at: '2026-12-03T00:00:00Z', owner: u('a') }, runs: [{ id: 'r1', ended_at: '2026-12-03T00:00:00Z', owner: u('a') }] },
    graves: { runs: [{ id: 'r2', ended_at: '2026-12-04T00:00:00Z', owner: u('b') }] },
    feed: { items: [
      { id: 'f1', kind: 'badge', at: '2026-12-02T00:00:00Z', actor: u('c'), badge: { n: 3 } },
      { id: 'f2', kind: 'run', at: '2026-12-04T00:00:00Z', actor: u('b'), run: { id: 'r2', result: 'failed' } },
      { id: 'f3', kind: 'comment', at: '2026-12-05T00:00:00Z', actor: u('d') },
    ] },
  });
  assert.deepEqual(items.map((i) => i.kind), ['live', 'live', 'live', 'grave', 'hof', 'badge']);
  assert.equal(tickerItems({}).length, 0);
  assert.equal(tickerItems({ graves: { runs: Array.from({ length: 30 }, (_, i) => ({ id: `g${i}`, ended_at: `2026-12-0${i % 9 + 1}` })) } }, 5).length, 5);
});

test('departures: 24-hour flaps, the day, boarding within 30 minutes, tonight until 4 am', () => {
  const now = new Date(2026, 11, 4, 19, 42);
  const at = (d, h, m) => new Date(2026, 11, d, h, m).toISOString();
  const a = departureOf({ start_at: at(4, 20, 5), seats: 2, taken: 1 }, now);
  assert.equal(a.time, '20:05');
  assert.deepEqual(a.day, { key: 'tonight' });
  assert.equal(a.status, 'boarding');
  assert.equal(a.group, 'tonight');
  const b = departureOf({ start_at: at(5, 2, 0), seats: 3, taken: 3 }, now);
  assert.equal(b.status, 'full');
  assert.equal(b.group, 'tonight', '2 am still counts as tonight');
  assert.deepEqual(b.day, { key: 'tomorrow' });
  const c = departureOf({ start_at: at(8, 18, 30), seats: 4, taken: 1 }, now);
  assert.deepEqual(c.day, { key: 'weekday', weekday: 2 });
  assert.equal(c.group, 'later');
  assert.equal(c.status, 'open');
  const d = departureOf({ repeat_days: [1, 3], held: true }, now);
  assert.equal(d.time, '--:--');
  assert.equal(d.status, 'held');
  assert.equal(d.group, 'later');
  assert.equal(departureOf({ state: 'expired' }, now).status, 'closed');
  const board = departures([{ id: 'x', title: 'B' }, { id: 'c', start_at: at(8, 18, 30) }, { id: 'a', start_at: at(4, 20, 5) }, { id: 'b', start_at: at(4, 19, 50) }], now);
  assert.deepEqual(board.tonight.map((r) => r.lobby.id), ['b', 'a']);
  assert.deepEqual(board.later.map((r) => r.lobby.id), ['c', 'x']);
});

test('1b: the field by badges from the service (over every entry), by deaths without it', async () => {
  const { fieldOf } = await import('../web/lib/hubweek.mjs');
  const by = Array(17).fill(0);
  by[0] = 2; by[3] = 9; by[8] = 1; by[16] = 2;
  const f = fieldOf({ field: { won: 4, wiped: 7, going: 20, going_unknown: 6, wiped_unknown: 0, going_by_badges: by, wiped_by_badges: Array(17).fill(0) }, leaderboard: [] });
  assert.equal(f.by, 'badges');
  assert.deepEqual(f.cols.slice(0, 9).map((c) => c.n), [2, 0, 0, 9, 0, 0, 0, 0, 3], '8+ sums badges 8–16');
  assert.equal(f.cols[3].lead, true);
  assert.deepEqual([f.going, f.won, f.wiped, f.unknown], [20, 4, 7, 6]);
  assert.equal(f.cols.at(-1).champ && f.cols.at(-1).n, 4);
  assert.equal(fieldOf({ leaderboard: [{ result: 'going', deaths: 2 }] }).by, 'deaths');
});

test('1b: the week counts come from the service; the ticker takes moments, community live and each badge once', async () => {
  const { weekDigest, tickerItems, liveList } = await import('../web/lib/hubweek.mjs');
  const run = (id, o = {}) => ({ id, ended_at: '2026-12-02T10:00:00Z', owner: { id: 'u1', name: 'A' }, team: [], ...o });
  const runs = Array.from({ length: 30 }, (_, i) => run(`r${i}`));
  const d = weekDigest({ hof: { newest: null, runs, counts: { week: 57, all: 900 } }, graves: { runs: [], counts: { week: 0, all: 3 } } });
  assert.deepEqual([d.champions, d.more.champions, d.wipes], [57, false, 0]);
  assert.equal(weekDigest({ hof: { runs } }).more.champions, true, 'an older service: "30+"');

  const kim = { id: 'u_kim', name: 'Kim' };
  const ash = { id: 'u_ash', name: 'Ash' };
  const live = liveList({ live: [{ user: kim, updated: '2026-12-04T10:00:00Z' }] }, { live: [{ user: kim, viewers: 9 }, { user: ash, viewers: 3, updated: '2026-12-04T10:01:00Z' }, { user: { id: 'u_x' }, viewers: 5 }] });
  assert.deepEqual(live.map((l) => [l.user.id, l.friend]), [['u_kim', true], ['u_x', false], ['u_ash', false]], 'friends first (once), then the most watched');

  const moments = { moments: [
    { id: 'hm1', kind: 'death', at: '2026-12-04T09:00:00Z', user: ash, name: 'Ash', death: { dex: 25, level: 30, count: 1 } },
    { id: 'hm2', kind: 'badge', at: '2026-12-04T08:00:00Z', user: kim, name: 'Kim', badge: { game: 'Emerald', game_id: 'e', number: 3 } },
    { id: 'hm3', kind: 'hof', at: '2026-12-04T07:00:00Z', user: kim, name: 'Kim', run: { id: 'r1', where: null, team: [] } },
    { id: 'ch1', kind: 'challenge', at: '2026-12-04T06:00:00Z', user: null, name: 'Misty', challenge: { result: 'won', deaths: 0 } },
  ] };
  const feed = { items: [{ id: 'f1', kind: 'badge', at: '2026-12-04T08:00:00Z', actor: kim, badge: { game: 'Emerald', game_id: 'e', number: 3 } }] };
  const items = tickerItems({ moments, feed, hof: { runs: [run('r1', { owner: kim })] }, communityLive: { live: [{ user: ash, viewers: 1 }] } });
  assert.deepEqual(items.map((x) => x.kind), ['live', 'death', 'badge', 'hof', 'challenge']);
  assert.equal(items.at(-1).who, null);
  assert.equal(items.at(-1).name, 'Misty');
});
