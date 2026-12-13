// Ultra Sun report: Sun/Moon and Ultra Sun/Ultra Moon record several met locations under one name ("Route 1" is 6, 8 and
// 230). Each became an area of its own, so two players catching in different parts of Route 1 got two "Route 1" areas
// that never linked. Now a place is one area (its first id) – for new catches and for runs from before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');

const US = { id: 'us1', mode: 'soullink', game: { id: 'pokemon-ultra-sun', system: '3ds', code: 'A2AA' }, players: { p1: { name: 'Ana' }, p2: { name: 'Ben' } } };
const rd = { familyRoot: (id) => id, types: () => [] };
function mkDoc() {
  const d = new RunDoc('t');
  d.by = 'a';
  d._persistSoon = () => {};
  return d;
}
const mon = (o = {}) => ({ key: 'k', species: 731, nickname: '', level: 5, hp: 20, maxHp: 20, metLocation: 6, metLevel: 3, ...o });
const snap = (d, slot, party) => R.applySnapshot(d, US, 7, slot, { source: 'live', party }, { rd });
const table = (gen) => JSON.parse(readFileSync(new URL(`../shared/data/locations_gen${gen}.json`, import.meta.url), 'utf8')).map;

test('every Gen 7 place with several ids is filed under its first id; Gen 6 games have one id per place', () => {
  const groups = {};
  for (const [id, v] of Object.entries(table(7))) if (+id < 30000) (groups[v.en] ||= []).push(+id);
  for (const ids of Object.values(groups)) for (const id of ids) assert.equal(R.samePlace(7, id), Math.min(...ids), `${id}`);
  // X/Y (below 170) and Omega Ruby/Alpha Sapphire (170 on) – the same name only across the two games
  const six = {};
  for (const [id, v] of Object.entries(table(6))) if (+id < 30000) (six[`${+id < 170 ? 'xy' : 'oras'}:${v.en}`] ||= []).push(+id);
  assert.deepEqual(Object.values(six).filter((ids) => ids.length > 1), []);
  assert.equal(R.samePlace(6, 298), 298);
  assert.equal(R.samePlace(4, 8), 8);
});

test('two players catching in different parts of Route 1 share one area – their catches link', () => {
  const d = mkDoc();
  snap(d, 'p1', [mon({ key: 's1', species: 722, metLocation: 24 })]);
  snap(d, 'p2', [mon({ key: 's2', species: 725, metLocation: 24 })]);
  snap(d, 'p1', [mon({ key: 's1', species: 722, metLocation: 24 }), mon({ key: 'a', metLocation: 6 })]);
  snap(d, 'p2', [mon({ key: 's2', species: 725, metLocation: 24 }), mon({ key: 'b', species: 734, metLocation: 230 })]);
  assert.equal(R.areaForCatch(d, US, 7, 230, { create: false }), 'm7-6');
  assert.equal(d.get('area:m7-230'), undefined, 'no second Route 1');
  assert.equal(R.pairState(d, 'm7-6', US).state, 'linked');
  // the place sign in the Trainers' School part (8) is that area, too
  assert.equal(R.areaForPlace(d, US, 7, { gen: 7, id: 8, name: 'Route 1' }), 'm7-6');
  assert.equal(R.areaForPlace(d, US, 7, { gen: 7, id: 20, name: '' }), 'm7-18');
});

test('a run from before: split areas merge – encounters, group, held death; the old area is hidden but still named', () => {
  const d = mkDoc();
  d.set('area:m7-6', { name: 'Route 1', met: [6], auto: true, order: 1 });
  d.set('area:m7-8', { name: 'Route 1', met: [8], auto: true, order: 2 });
  d.set('area:m7-20', { name: 'Hau’oli City', met: [20], auto: true, order: 3 });
  d.set('enc:m7-6:p1', { outcome: 'caught', species: 731, key: 'a', at: 10 });
  d.set('enc:m7-8:p2', { outcome: 'caught', species: 734, key: 'b', at: 20 });
  d.set('pair:m7-8', { state: 'alive', downHeld: { p2: true } });
  d.set('enc:m7-20:p1', { outcome: 'missed', species: 19, at: 30 });
  d.set('held:p2:m7-8', { key: 'b', at: 40 });
  assert.equal(R.mergeSamePlaces(d, US), true);
  assert.equal(R.encounter(d, 'm7-6', 'p2').key, 'b');
  assert.equal(R.encounter(d, 'm7-8', 'p2'), null);
  assert.equal(R.pairState(d, 'm7-6', US).state, 'linked');
  assert.deepEqual(d.get('pair:m7-6').downHeld, { p2: true });
  assert.equal(d.get('pair:m7-8', null), null);
  assert.equal(d.get('held:p2:m7-6').key, 'b');
  assert.equal(d.get('held:p2:m7-8', null), null);
  // Hau'oli City's first part had no area yet: made, under the old name
  assert.equal(d.get('area:m7-18').name, 'Hau’oli City');
  assert.equal(R.encounter(d, 'm7-18', 'p1').outcome, 'missed');
  const keys = R.progression(d, US).map((x) => x.key);
  assert.ok(keys.includes('m7-6') && keys.includes('m7-18'));
  assert.ok(!keys.includes('m7-8') && !keys.includes('m7-20'), 'the old parts are not listed');
  assert.equal(R.areaName(d, US, 'm7-8'), 'Route 1', 'old log lines still name the place');
  // once is enough
  assert.equal(R.mergeSamePlaces(d, US), false);
  // a partner's older app filing under the old part again: moved on the next pass (a live read does it)
  d.set('enc:m7-230:p1', { outcome: 'caught', species: 10, key: 'c', at: 50 });
  d.set('area:m7-230', { name: 'Route 1', met: [230], auto: true, order: 5 });
  d.set('enc:m7-28:p2', { outcome: 'caught', species: 21, key: 'd', at: 60 });
  d.set('area:m7-28', { name: 'Mahalo Trail', met: [28], auto: true, order: 6 });
  // (shown until then – the encounter isn't hidden)
  R.mergeSamePlaces(d, US);
  d.set('enc:m7-8:p1', { outcome: 'caught', species: 16, key: 'e', at: 55 });
  assert.ok(R.progression(d, US).some((x) => x.key === 'm7-8'));
  snap(d, 'p2', [mon({ key: 'b', species: 734, metLocation: 8 }), mon({ key: 'd', species: 21, metLocation: 28 })]);
  assert.equal(R.encounter(d, 'm7-26', 'p2').key, 'd');
  assert.equal(R.encounter(d, 'm7-28', 'p2'), null);
});

test('both parts had an encounter of the same player: the first one counts, the later one is named in the log, not lost silently', () => {
  const d = mkDoc();
  d.set('area:m7-6', { name: 'Route 1', met: [6], auto: true, order: 1 });
  d.set('area:m7-8', { name: 'Route 1', met: [8], auto: true, order: 2 });
  d.set('enc:m7-6:p1', { outcome: 'caught', species: 731, key: 'late', at: 200 });
  d.set('enc:m7-8:p1', { outcome: 'caught', species: 10, key: 'early', at: 100 });
  R.mergeSamePlaces(d, US);
  assert.equal(R.encounter(d, 'm7-6', 'p1').key, 'early', 'the first by time');
  assert.equal(R.encounter(d, 'm7-8', 'p1'), null);
  const line = R.feedList(d).find((f) => f.msg?.key === 'feed.samePlaceLater');
  assert.ok(line, 'a log line names the later one');
  assert.deepEqual(line.msg.vars.name, { species: 731 });
  // the later Pokémon isn't tracked any more: the next read puts it in "From your game" (the area is taken)
  const res = snap(d, 'p1', [mon({ key: 'early', species: 10, metLocation: 8 }), mon({ key: 'late', species: 731, metLocation: 6 })]);
  assert.deepEqual(res.inbox.map((it) => [it.mon.key, it.reason, it.guess]), [['late', 'occupied', 'm7-6']]);
});

test('a dead group is not joined by the other part\'s encounters – no death after the fact', () => {
  const d = mkDoc();
  d.set('area:m7-6', { name: 'Route 1', met: [6], auto: true, order: 1 });
  d.set('area:m7-8', { name: 'Route 1', met: [8], auto: true, order: 2 });
  d.set('enc:m7-6:p1', { outcome: 'caught', species: 731, key: 'a', at: 10 });
  d.set('pair:m7-6', { state: 'dead', diedAt: 15, by: 'p1' });
  d.set('enc:m7-8:p2', { outcome: 'caught', species: 734, key: 'b', at: 20 });
  R.mergeSamePlaces(d, US);
  assert.equal(R.encounter(d, 'm7-8', 'p2').key, 'b');
  assert.equal(R.pairState(d, 'm7-8', US).state, 'waiting');
  assert.ok(R.progression(d, US).some((x) => x.key === 'm7-8'), 'still listed');
  // a dead part with nothing on the other side moves as it is
  const e = mkDoc();
  e.set('area:m7-32', { name: 'Ruins of Conflict', met: [32], auto: true, order: 1 });
  e.set('enc:m7-32:p1', { outcome: 'caught', species: 785, key: 't', at: 10 });
  e.set('pair:m7-32', { state: 'dead', diedAt: 12, by: 'p1' });
  R.mergeSamePlaces(e, US);
  assert.equal(R.pairState(e, 'm7-30', US).state, 'dead');
  assert.equal(R.encounter(e, 'm7-30', 'p1').key, 't');
});

test('the missed-encounter list names each Gen 7 place once', async () => {
  globalThis.fetch = async (url) => ({ json: async () => JSON.parse(readFileSync(new URL(`..${String(url)}`, import.meta.url), 'utf8')) });
  await R.loadLocationTables();
  const ids = R.locationChoices(US, 7).map((l) => l.id);
  assert.ok(ids.includes(6) && !ids.includes(8) && !ids.includes(230));
  assert.ok(ids.includes(132) && !ids.includes(192));
});
