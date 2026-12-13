// What the app posts to the Community Hub by itself (server/lib/accounts/hub-auto.mjs): nothing before the hub is set
// up or while a setting is off, runs and badges from before are history, an ended run goes out once (same client_key),
// badges only while the feed is on, the live run every `every` seconds while it is open and live watching is on – and it
// comes down when the run closes, the setting goes off or the app quits. No file names leave.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHubAuto, runKey, teamOf, graveyardOf, boardOf, playMinutesOf, modeMoments } from '../server/lib/accounts/hub-auto.mjs';

const DIR = mkdtempSync(join(tmpdir(), 'souldew-hubauto-'));
test.after(() => rmSync(DIR, { recursive: true, force: true }));

const NOW = Date.parse('2026-12-01T20:00:00Z');
function digest(o = {}) {
  return {
    id: 'a1b2c3d4', name: 'Robin & Kim – emerald.gba', mode: 'soullink', players: 2, me: 'p1', names: { p1: 'Robin', p2: 'Kim' }, gameId: 'pokemon-emerald',
    createdAt: NOW - 86400000, status: null, badges: 0, badgeAt: {}, deaths: [], lives: { p1: { badges: 0, party: [{ species: 258, level: 16, nick: 'Mudkip' }] }, p2: { badges: 0, party: [{ species: 252, level: 15 }] } },
    catches: [{ area: 'route-101', areaName: 'Route 101', species: 258, nickname: 'Mudkip', level: 16, dead: false }], archived: false, ...o,
  };
}
const entries = {
  rules: { v: { dupes: 'both', levelCaps: true, hardCap: true, rev: 5, sig: 'x', cheatSet: 'all' } },
  'live:p1': { v: { playTime: { h: 3, m: 12 }, party: [{ species: 258, level: 16, area: 'route-101' }] } },
  'enc:route-101:p1': { v: { outcome: 'caught', species: 258, at: NOW - 5000 } },
  'enc:route-101:p2': { v: { outcome: 'caught', species: 252, at: NOW - 4000 } },
  'enc:route-102:p1': { v: { outcome: 'caught', species: 261, at: NOW - 3000 } },
  'enc:route-102:p2': { v: { outcome: 'caught', species: 263, at: NOW - 2000 } },
  'pair:route-102': { v: { state: 'dead' } },
  'area:route-101': { v: { name: 'Route 101' } },
};

function setup({ settings = {}, ready = true, list = () => [digest()], readRun = () => ({ manifest: { id: 'a1b2c3d4', mode: 'soullink', name: 'x' }, entries }) } = {}) {
  const calls = [];
  const fail = new Map();
  let clock = NOW;
  const me = { settings: { age_band: ready ? '16_plus' : null, rules_accepted: ready, chronicle: 'off', feed: false, live_watch: 'off', wall: 'friends', public_profile: false, ...settings } };
  const hubMe = { get: async () => me, peek: () => me, set: () => {}, clear: () => {} };
  const timers = [];
  const call = async (path, opts = {}) => {
    calls.push({ path, method: opts.method || 'GET', json: opts.json });
    const f = fail.get(path);
    if (f) throw f;
    return path === '/v1/hub/live' && opts.method === 'PUT' ? { ok: true, every: 20 } : { ok: true };
  };
  let signed = true;
  const auto = createHubAuto({
    file: join(DIR, `auto-${Math.random().toString(36).slice(2)}.json`), call, hubMe, signedIn: () => signed, accountId: () => 'u_robin', digests: () => list(),
    readRun, trophies: () => ['firstCatch', 'gymLeader'],
    gameOf: () => ({ title: 'Emerald', system: 'gba' }), speciesName: (d) => ({ 95: 'Onix' }[d] || ''), now: () => clock,
    setTimer: (fn, ms) => {
      const t = { fn, ms, unref() {} };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => {
      const i = timers.indexOf(t);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  return { auto, calls, me, fail, timers, tick: (ms) => { clock += ms; }, signOut: () => { signed = false; } };
}
const settle = () => new Promise((r) => setImmediate(r));

test('nothing goes out before the hub is set up, or while chronicle and feed are off', async () => {
  const list = [digest()];
  const s = setup({ ready: false, list: () => list });
  await s.auto.tick();
  assert.deepEqual(s.calls, []);
  const off = setup({ list: () => list });
  await off.auto.tick(); // the first look only notes where everything stands
  list[0] = digest({ badges: 2, badgeAt: { 1: NOW, 2: NOW }, status: { state: 'won', at: NOW + 1000 } });
  await off.auto.tick();
  assert.deepEqual(off.calls, [], 'chronicle and feed off: not a single post');
});

test('runs and badges from before the hub are history; an ended run is posted once, with its rules and no file names', async () => {
  const list = [digest({ id: 'oldoldol', badges: 3, status: { state: 'won', at: NOW - 86400000 * 3 } }), digest()];
  const s = setup({ settings: { chronicle: 'friends', feed: true }, list: () => list });
  await s.auto.tick();
  assert.deepEqual(s.calls.filter((c) => c.path !== '/v1/hub/me/trophies'), [], 'the first look posts nothing old');
  assert.ok(s.calls.some((c) => c.path === '/v1/hub/me/trophies'), 'the trophies for the comparison');
  // a badge, then the run is won
  list[1] = digest({ badges: 1, badgeAt: { 1: NOW }, lives: { p1: { badges: 1, party: [{ species: 258, level: 16, nick: 'Mudkip' }] } } });
  await s.auto.tick();
  const badge = s.calls.find((c) => c.path === '/v1/hub/events');
  assert.deepEqual(badge.json, { kind: 'badge', game: 'Emerald', number: 1, run_name: 'Robin & Kim', game_id: 'pokemon-emerald' });
  list[1] = digest({
    badges: 1, deaths: [{ area: 'route-102' }], status: { state: 'failed', at: NOW + 60000 },
    catches: [{ area: 'route-102', areaName: 'Route 102', species: 261, nickname: 'Pooch', level: 9, dead: true, deathLevel: 9, killer: { species: 95, level: 14 } }],
  });
  await s.auto.tick();
  await s.auto.tick();
  const runs = s.calls.filter((c) => c.path === '/v1/hub/runs');
  assert.equal(runs.length, 1, 'once');
  const r = runs[0].json;
  assert.equal(r.client_key, runKey('a1b2c3d4', 'u_robin'));
  assert.equal(r.result, 'failed');
  assert.equal(r.name, 'Robin & Kim', 'the ROM name is left out');
  assert.equal(r.game, 'Emerald');
  assert.equal(r.system, 'gba');
  assert.equal(r.duration_min, 192);
  assert.equal(r.partner_count, 1);
  assert.deepEqual(r.graveyard, [{ dex: 261, nick: 'Pooch', level: 9, cause: 'Lv. 14 Onix', where: 'Route 102' }]);
  assert.deepEqual(r.rules.keys, { dupes: 'both', levelCaps: true, hardCap: true, cheatSet: 'all' }, 'the rule values, never the host’s signature');
  assert.doesNotMatch(JSON.stringify(s.calls), /\.gba|\/Users|\\\\/);
});

test('a run that ended while offline goes out next time; a run noted with a template and the weekly challenge carries them', async () => {
  const list = [digest()];
  const s = setup({ settings: { chronicle: 'public' }, list: () => list });
  await s.auto.tick();
  s.auto.noteRun('a1b2c3d4', { template: { id: 't_hardcore', version: 3 }, challengeWeek: '2026-W49' });
  list[0] = digest({ status: { state: 'won', at: NOW + 1000 } });
  s.fail.set('/v1/hub/runs', Object.assign(new Error('offline'), { code: 'acctOffline' }));
  await s.auto.tick();
  s.fail.delete('/v1/hub/runs');
  await s.auto.tick();
  const runs = s.calls.filter((c) => c.path === '/v1/hub/runs');
  assert.equal(runs.length, 2, 'tried, then sent');
  assert.equal(runs[1].json.rules.template_id, 't_hardcore');
  assert.equal(runs[1].json.rules.template_version, 3);
  assert.equal(runs[1].json.challenge_week, '2026-W49');
  assert.equal(runs[1].json.result, 'won');
  await s.auto.tick();
  assert.equal(s.calls.filter((c) => c.path === '/v1/hub/runs').length, 2);
});

test('the live run: every `every` seconds while open and allowed, down when it closes, the setting goes off or the app quits', async () => {
  const s = setup({ settings: { live_watch: 'friends' } });
  s.auto.report({ id: 'a1b2c3d4', slot: 'p1' }, 'Route 102');
  await settle();
  assert.equal(s.timers.length, 1);
  assert.equal(s.timers[0].ms, 0, 'right away');
  await s.timers.shift().fn();
  const put = s.calls.find((c) => c.path === '/v1/hub/live' && c.method === 'PUT');
  assert.equal(put.json.location, 'Route 102');
  assert.equal(put.json.run_name, 'Robin & Kim');
  assert.equal(put.json.minutes, 192);
  assert.deepEqual(put.json.team, [{ dex: 258, level: 16, nick: 'Mudkip' }]);
  assert.deepEqual(put.json.partners, [{ team: [{ dex: 252, level: 15 }] }]);
  assert.deepEqual(put.json.board, [{ area: 'Route 101', mons: [258, 252], state: 'alive' }, { area: 'route-102', mons: [261, 263], state: 'dead' }]);
  assert.equal(s.timers[0].ms, 20000, 'next one when the service says');
  // the setting goes off → down at once
  s.me.settings.live_watch = 'off';
  s.auto.settingsChanged(s.me);
  await settle();
  assert.ok(s.calls.some((c) => c.path === '/v1/hub/live' && c.method === 'DELETE'));
  assert.equal(s.timers.length, 0);
  // on again, then the run closes
  s.me.settings.live_watch = 'friends';
  s.auto.settingsChanged(s.me);
  await s.timers.shift().fn();
  const n = s.calls.filter((c) => c.method === 'DELETE').length;
  s.auto.report(null);
  await settle();
  assert.equal(s.calls.filter((c) => c.method === 'DELETE').length, n + 1, 'closed: taken down');
  // open again, the page goes quiet for 3 minutes: down
  s.auto.report({ id: 'a1b2c3d4', slot: 'p1' });
  await settle();
  await s.timers.shift().fn();
  s.tick(4 * 60000);
  await s.timers.shift().fn();
  assert.equal(s.calls.filter((c) => c.method === 'DELETE').length, n + 2);
  // quitting takes it down
  s.auto.report({ id: 'a1b2c3d4', slot: 'p1' });
  await settle();
  await s.timers.shift().fn();
  await s.auto.stop();
  assert.equal(s.calls.filter((c) => c.method === 'DELETE').length, n + 3);
});

test('live watching off: nothing is uploaded; signed out: nothing at all', async () => {
  const s = setup();
  s.auto.report({ id: 'a1b2c3d4', slot: 'p1' });
  await settle();
  await s.timers.shift()?.fn();
  assert.deepEqual(s.calls.filter((c) => c.path === '/v1/hub/live'), []);
  const out = setup({ settings: { live_watch: 'friends' } });
  out.signOut();
  out.auto.report({ id: 'a1b2c3d4', slot: 'p1' });
  await out.auto.tick();
  assert.deepEqual(out.calls, []);
  assert.equal(out.timers.length, 0);
  // a run id that isn't one: ignored
  const odd = setup({ settings: { live_watch: 'friends' } });
  odd.auto.report({ id: '../../etc', slot: 'p1' });
  await settle();
  assert.equal(odd.timers.length, 0);
});

test('team, graveyard, board and play time from a run', () => {
  const d = digest({ lives: {}, catches: [{ species: 1, level: 5, dead: false }, { species: 4, level: 9, nickname: 'Char', shiny: true, dead: false }, { species: 7, dead: true, level: 3 }] });
  assert.deepEqual(teamOf(d), [{ dex: 4, level: 9, nick: 'Char', shiny: true }, { dex: 1, level: 5 }]);
  assert.deepEqual(graveyardOf(d), [{ dex: 7, level: 3 }]);
  assert.equal(playMinutesOf({ 'live:p2': { v: { playTime: 3725 } } }, 'p2'), 62);
  assert.equal(playMinutesOf({}, 'p1'), 0);
  assert.deepEqual(boardOf(entries, ['p1'], 'p1'), [{ area: 'Route 101', mons: [258], state: 'alive' }, { area: 'route-102', mons: [261], state: 'dead' }]);
});

test('1b: runs shared with everyone send badges and deaths of note to Right now; a challenge run reports its progress', async () => {
  const list = [digest()];
  const s = setup({ settings: { chronicle: 'public', feed: false }, list: () => list });
  await s.auto.tick();
  s.auto.noteRun('a1b2c3d4', { challengeWeek: '2026-W49' });
  s.tick(60000);
  const died = (o) => ({ area: 'route-102', areaName: 'Route 102', species: 261, nickname: 'Pooch', dead: true, diedAt: NOW + 30000, killer: { species: 95, level: 34 }, ...o });
  list[0] = digest({
    badges: 1, badgeAt: { 1: NOW + 10000 }, deaths: [{ area: 'route-102' }, { area: 'route-103' }],
    catches: [died({ level: 31, deathLevel: 31 }), died({ area: 'route-103', areaName: 'Route 103', species: 263, nickname: 'Zig', level: 5, deathLevel: 5, diedAt: NOW + 40000 })],
  });
  await s.auto.tick();
  const events = s.calls.filter((c) => c.path === '/v1/hub/events').map((c) => c.json);
  assert.deepEqual(events.map((e) => e.kind), ['badge', 'death'], 'the badge (chronicle public, feed off) and only the death of level 20+');
  assert.deepEqual(events[1], { kind: 'death', game: 'Emerald', run_name: 'Robin & Kim', game_id: 'pokemon-emerald', dex: 261, nick: 'Pooch', level: 31, where: 'Route 102', cause: 'Lv. 34 Onix' });
  const prog = s.calls.filter((c) => c.path === '/v1/hub/challenge/progress');
  assert.deepEqual(prog.map((c) => c.json), [{ week: '2026-W49', badges: 1, deaths: 2 }]);
  await s.auto.tick();
  assert.equal(s.calls.filter((c) => c.path === '/v1/hub/events').length, 2, 'each death once');
  assert.equal(s.calls.filter((c) => c.path === '/v1/hub/challenge/progress').length, 1, 'progress only when it changed');
  list[0] = { ...list[0], badges: 2, badgeAt: { 1: NOW + 10000, 2: NOW + 50000 } };
  await s.auto.tick();
  assert.deepEqual(s.calls.filter((c) => c.path === '/v1/hub/challenge/progress').at(-1).json, { week: '2026-W49', badges: 2, deaths: 2 });
});

test('1b: a friends-only chronicle sends no deaths; live watching for everyone uploads like friends', async () => {
  const list = [digest()];
  const s = setup({ settings: { chronicle: 'friends', live_watch: 'public' }, list: () => list });
  await s.auto.tick();
  s.tick(60000);
  list[0] = digest({ deaths: [{ area: 'route-102' }], catches: [{ area: 'route-102', areaName: 'Route 102', species: 261, level: 40, deathLevel: 40, dead: true, diedAt: NOW + 30000 }] });
  await s.auto.tick();
  assert.equal(s.calls.filter((c) => c.path === '/v1/hub/events').length, 0);
  s.auto.report({ id: 'a1b2c3d4', slot: 'p1' }, 'Route 102');
  await settle();
  await s.timers.at(-1)?.fn();
  assert.ok(s.calls.some((c) => c.path === '/v1/hub/live' && c.method === 'PUT'), 'public live watching uploads');
});

// 3.1 challenge modes in Right now: the run ended by the roulette / a boss / the bomb, the bomb costing lives, and a
// Random link draw that took this player's Pokémon – each once, only with the runs shared with everyone
const modeRun = (extra = {}) => ({
  manifest: { id: 'a1b2c3d4', mode: 'soullink', name: 'x', players: { p1: {}, p2: {} } },
  entries: {
    rules: { v: { roulette: true, bomb: true, bombBlast: 'lives', lives: 3, randomLink: true } },
    'enc:route-101:p1': { v: { outcome: 'caught', species: 258, at: NOW - 5000 } },
    'enc:route-101:p2': { v: { outcome: 'caught', species: 252, at: NOW - 4000 } },
    'enc:route-102:p1': { v: { outcome: 'caught', species: 261, at: NOW - 3000 } },
    'enc:route-102:p2': { v: { outcome: 'caught', species: 263, at: NOW - 2000 } },
    ...extra,
  },
});
const linkDraw = (victims, at) => ({ v: { area: 'route-102', by: 'p2', diedAt: NOW + 25000, victims, seed: 's', at } });

test('modeMoments: what a challenge mode set off, only this player\'s Pokémon, nothing for a run without the modes', () => {
  assert.deepEqual(modeMoments({ manifest: { id: 'a1b2c3d4', mode: 'soullink' }, entries }, 'p1'), [], 'no 3.1 modes: nothing');
  const run = modeRun({
    'feed:bomb-blast-1': { v: { type: 'mode', mode: 'bomb', area: 'route-101', slot: 'p2', at: NOW + 20000 } },
    'pair:route-102': { v: { state: 'dead', diedAt: NOW + 25000, by: 'p2' } },
    'draw:link:route-102': linkDraw({ p1: { area: 'route-101', xEnc: { species: 258 } } }, NOW + 30000),
    'run:status': { v: { state: 'failed', reason: 'roulette', area: 'route-101', at: NOW + 40000 } },
  });
  assert.deepEqual(modeMoments(run, 'p1'), [
    { key: 'bomb-blast-1', at: NOW + 20000, mode: 'bomb', event: 'exploded', dex: 258 },
    { key: 'link:route-102', at: NOW + 30000, mode: 'random-link', event: 'victim', dex: 258 },
    { key: 'end:roulette', at: NOW + 40000, mode: 'roulette', event: 'pick_died', dex: 258 },
  ]);
  assert.deepEqual(modeMoments(run, 'p2').map((m) => m.mode), ['bomb', 'roulette'], 'p2 was not the Random link victim');
  const undone = modeRun({ 'pair:route-102': { v: { state: 'alive' } }, 'draw:link:route-102': linkDraw({ p1: { area: 'route-101', xEnc: { species: 258 } } }, NOW + 30000) });
  assert.deepEqual(modeMoments(undone, 'p1'), [], 'an undone death: its link draw no longer stands');
  const boss = modeRun({ rules: { v: { bossDeath: true } }, 'run:status': { v: { state: 'failed', reason: 'boss', area: 'route-102', at: NOW } } });
  assert.deepEqual(modeMoments(boss, 'p1'), [{ key: 'end:boss', at: NOW, mode: 'boss', event: 'ended_run', dex: 261 }]);
});

test('1b: challenge-mode moments go to Right now once each, never with a friends-only chronicle', async () => {
  let run = modeRun();
  const list = [digest()];
  const s = setup({ settings: { chronicle: 'public' }, list: () => list, readRun: () => run });
  await s.auto.tick(); // the first look
  s.tick(60000);
  run = modeRun({
    'feed:bomb-blast-1': { v: { type: 'mode', mode: 'bomb', area: 'route-101', slot: 'p2', at: NOW + 20000 } },
    'pair:route-102': { v: { state: 'dead', diedAt: NOW + 25000, by: 'p2' } },
    'draw:link:route-102': linkDraw({ p1: { area: 'route-101', xEnc: { species: 258 } } }, NOW + 30000),
    'run:status': { v: { state: 'failed', reason: 'roulette', area: 'route-101', at: NOW + 40000 } },
  });
  list[0] = digest({ status: { state: 'failed', at: NOW + 40000 } });
  await s.auto.tick();
  const ev = () => s.calls.filter((c) => c.path === '/v1/hub/events').map((c) => c.json);
  assert.deepEqual(ev(), [
    { kind: 'mode', game: 'Emerald', run_name: 'Robin & Kim', game_id: 'pokemon-emerald', mode: 'bomb', event: 'exploded', dex: 258 },
    { kind: 'mode', game: 'Emerald', run_name: 'Robin & Kim', game_id: 'pokemon-emerald', mode: 'random-link', event: 'victim', dex: 258 },
    { kind: 'mode', game: 'Emerald', run_name: 'Robin & Kim', game_id: 'pokemon-emerald', mode: 'roulette', event: 'pick_died', dex: 258 },
  ], 'oldest first, no file name in the run name; a run that ended gets everything in its last look');
  assert.ok(s.calls.some((c) => c.path === '/v1/hub/runs'), 'the run went to the chronicle');
  await s.auto.tick();
  assert.equal(ev().length, 3, 'the run is in the chronicle now: an ended run is not looked at again');
  // an open run: two a look, the rest next time
  let run3 = modeRun();
  const list3 = [digest()];
  const o = setup({ settings: { chronicle: 'public' }, list: () => list3, readRun: () => run3 });
  await o.auto.tick();
  o.tick(60000);
  run3 = modeRun(Object.fromEntries([1, 2, 3].map((n) => [`feed:bomb-blast-${n}`, { v: { type: 'mode', mode: 'bomb', area: 'route-101', at: NOW + n * 1000 } }])));
  await o.auto.tick();
  assert.equal(o.calls.filter((c) => c.path === '/v1/hub/events').length, 2);
  await o.auto.tick();
  await o.auto.tick();
  assert.equal(o.calls.filter((c) => c.path === '/v1/hub/events').length, 3, 'each once');

  // friends-only: nothing read, nothing sent – and switching to public later doesn't send what happened meanwhile
  let run2 = modeRun();
  const list2 = [digest()];
  const f = setup({ settings: { chronicle: 'friends' }, list: () => list2, readRun: () => run2 });
  await f.auto.tick();
  f.tick(60000);
  run2 = modeRun({ 'feed:bomb-blast-1': { v: { type: 'mode', mode: 'bomb', area: 'route-101', at: NOW + 30000 } } });
  await f.auto.tick();
  assert.equal(f.calls.filter((c) => c.path === '/v1/hub/events').length, 0);
  f.me.settings.chronicle = 'public';
  f.tick(1000);
  await f.auto.tick();
  assert.equal(f.calls.filter((c) => c.path === '/v1/hub/events').length, 0, 'what happened while it was off stays unsent');
});
