// #91 (SoulLink, Alpha Sapphire): after an encounter was changed by hand, live tracking "got completely lost". A tracked
// catch deleted and entered again under another route came back to the old one by itself (or waited untracked), and the
// new entry stayed "in the box"; a species entered by hand over a tracked catch kept its key, so the next read put the
// game's Pokémon back ("Wurmple evolved into Zigzagoon"). Now an edit by hand that takes the Pokémon off its encounter
// lets it go for good (it waits in "From your game", never filed again by itself), the next encounter entered for it is
// linked, and the edit modal can move a tracked Pokémon to another route in one step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');

const SL = { id: 'sl91', mode: 'soullink', game: { id: 'pokemon-alpha-sapphire', system: '3ds' }, players: { p1: { name: 'Ana' }, p2: { name: 'Ben' } } };
const rd = { familyRoot: (id) => ({ 264: 263, 42: 41, 266: 265, 267: 265 })[id] || id, types: () => [] };
function mkDoc() {
  const d = new RunDoc('t');
  d.by = 'a';
  d._persistSoon = () => {};
  return d;
}
const mon = (o = {}) => ({ key: 'k', species: 263, nickname: '', level: 5, hp: 20, maxHp: 20, metLocation: 170, metLevel: 3, ...o });
const snap = (d, party) => R.applySnapshot(d, SL, 6, 'p1', { source: 'live', party }, { rd });
const area = (d, id) => R.areaForCatch(d, SL, 6, id);
const starter = mon({ key: 's', species: 258, metLocation: 8 });
// a run where live tracking filed a Zigzagoon met on Route 101 (170)
function tracked() {
  const d = mkDoc();
  snap(d, [starter]);
  snap(d, [starter, mon({ key: 'z', metLocation: 170 })]);
  assert.equal(R.encounter(d, area(d, 170), 'p1').key, 'z');
  return d;
}

test('#91: a tracked catch deleted by hand is not filed again by itself – it waits in "From your game"', () => {
  const d = tracked();
  R.setEncounter(d, SL, area(d, 170), 'p1', null, { by: 'p1' });
  assert.equal(d.get('ign:p1:z').reason, R.UNLINKED, 'set aside');
  const res = snap(d, [starter, mon({ key: 'z', metLocation: 170 })]);
  assert.equal(R.encounter(d, area(d, 170), 'p1'), null, 'the deleted encounter stays deleted');
  assert.deepEqual(res.inbox.map((it) => [it.mon.key, it.reason]), [['z', 'removed']]);
  // a second read: still waiting, still not filed
  snap(d, [starter, mon({ key: 'z', metLocation: 170 })]);
  assert.equal(R.encounter(d, area(d, 170), 'p1'), null);
});

test('#91: deleted and entered again under another route by hand – the next read links the new entry, not the old route', () => {
  const d = tracked();
  R.setEncounter(d, SL, area(d, 170), 'p1', null, { by: 'p1' });
  R.setEncounter(d, SL, area(d, 172), 'p1', { outcome: 'caught', species: 263, nickname: '', level: null, shiny: false, key: null }, { by: 'p1' });
  const res = snap(d, [starter, mon({ key: 'z', metLocation: 170 })]);
  assert.equal(R.encounter(d, area(d, 172), 'p1').key, 'z', 'linked to the hand entry');
  assert.equal(R.encounter(d, area(d, 170), 'p1'), null, 'not back at the old route');
  assert.deepEqual(res.inbox, []);
  assert.equal(d.get('ign:p1:z', null), null, 'no longer set aside');
  assert.equal(R.live(d, 'p1').party.find((m) => m.key === 'z').area, area(d, 172));
  // and its death counts for that encounter
  assert.deepEqual(snap(d, [starter, mon({ key: 'z', metLocation: 170, hp: 0 })]).deaths, [area(d, 172)]);
});

test('#91: another line entered by hand over a tracked catch drops the key – no bogus evolution, the old one waits', () => {
  const d = tracked();
  const a = area(d, 170);
  R.setEncounter(d, SL, a, 'p1', { species: 41 }, { by: 'p1', rd });
  assert.equal(R.encounter(d, a, 'p1').key, null);
  assert.equal(R.encounter(d, a, 'p1').species, 41);
  const res = snap(d, [starter, mon({ key: 'z', metLocation: 170 })]);
  assert.equal(R.encounter(d, a, 'p1').species, 41, 'what was entered stays');
  assert.ok(!R.feedList(d, 10).some((f) => f.type === 'evolve'), 'no "evolved into" line');
  assert.deepEqual(res.inbox.map((it) => [it.mon.key, it.reason]), [['z', 'removed']]);
});

test('#91: the same line entered by hand keeps following the game\'s Pokémon', () => {
  const d = tracked();
  const a = area(d, 170);
  R.setEncounter(d, SL, a, 'p1', { species: 264, nickname: 'Zig' }, { by: 'p1', rd });
  assert.equal(R.encounter(d, a, 'p1').key, 'z');
  assert.equal(d.get('ign:p1:z', null), null);
  // a nickname or level fixed by hand: same
  R.setEncounter(d, SL, a, 'p1', { level: 7 }, { by: 'p1', rd });
  assert.equal(R.encounter(d, a, 'p1').key, 'z');
  // live tracking's own updates (no `by`) never set anything aside
  R.setEncounter(d, SL, a, 'p1', null, {});
  assert.equal(d.get('ign:p1:z', null), null);
});

test('#91: the edit modal offers a team member tracked under another route – moving it takes it there in one step', () => {
  const d = tracked();
  const from = area(d, 170);
  const to = area(d, 172);
  const cands = R.linkCandidates(d, 'p1', 263, [], { rd, manifest: SL, area: to });
  assert.deepEqual(cands.map((c) => [c.key, c.from]), [['z', from]]);
  // the line counts: a Linoone entered by hand
  assert.equal(R.linkCandidates(d, 'p1', 264, [], { rd, manifest: SL, area: to }).length, 1);
  // not for the route it is under already, not without an area (old callers)
  assert.deepEqual(R.linkCandidates(d, 'p1', 263, [], { rd, manifest: SL, area: from }), []);
  assert.deepEqual(R.linkCandidates(d, 'p1', 263, [], { rd }), []);
  assert.equal(R.moveEncounter(d, SL, from, to, 'p1', { nickname: 'Zig' }, { by: 'p1' }), true);
  assert.equal(R.encounter(d, from, 'p1'), null);
  assert.deepEqual([R.encounter(d, to, 'p1').key, R.encounter(d, to, 'p1').nickname], ['z', 'Zig']);
  assert.equal(d.get('ign:p1:z', null), null, 'a move never sets it aside');
  assert.ok(R.feedList(d, 5).some((f) => f.msg?.key === 'feed.encMoved'));
  const res = snap(d, [starter, mon({ key: 'z', metLocation: 170 })]);
  assert.deepEqual(res.inbox, []);
  assert.equal(R.encounter(d, from, 'p1'), null, 'the old route stays free');
  assert.equal(R.live(d, 'p1').party.find((m) => m.key === 'z').area, to);
});

test('#91: a Pokémon set aside can be assigned again – it is followed from then on', () => {
  const d = tracked();
  R.setEncounter(d, SL, area(d, 170), 'p1', null, { by: 'p1' });
  // "Assign" in "From your game" files it with its key
  R.setEncounter(d, SL, area(d, 174), 'p1', { outcome: 'caught', species: 263, key: 'z', level: 5 }, { by: 'p1' });
  assert.equal(d.get('ign:p1:z', null), null);
  const res = snap(d, [starter, mon({ key: 'z', metLocation: 170 })]);
  assert.deepEqual(res.inbox, []);
  assert.equal(R.encounter(d, area(d, 170), 'p1'), null);
});
