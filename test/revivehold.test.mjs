// Revive while the Pokémon is still at 0 HP in the team (Discord, iOS beta, Radical Red: "the revive thing isn't working,
// I keep tapping it and it doesn't do anything"): live tracking saw it fainted again at the next read and put it back in
// the graveyard. revive() now marks the pair `downHeld` per player; a 0 HP reading doesn't count until it had HP again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({ resolve: (spec, ctx, next) => (spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx)) });
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');

const HG = { id: 'run1', game: { code: 'IPKE', system: 'nds' } };
const SOLO = { ...HG, mode: 'nuzlocke', name: 'Lou – Nuzlocke #1', players: { p1: { name: 'Lou' } } };
function mkDoc() {
  const d = new RunDoc('t');
  d.by = 'a';
  d._persistSoon = () => {};
  d.set('rules', { ...R.NUZLOCKE_RULES });
  return d;
}
const team = (hp) => [
  { key: 'k1', species: 152, nickname: 'CHIKO', level: 5, hp, maxHp: 20, metLocation: 126, metLevel: 5 },
  { key: 'k2', species: 16, nickname: 'PIDGEY', level: 4, hp: 12, maxHp: 12, metLocation: 126, metLevel: 4 },
];
const snap = (d, party) => R.applySnapshot(d, SOLO, 4, 'p1', { source: 'live', party }, {});

test('revive while still fainted: it stays alive until it has had HP again, then a new faint counts', () => {
  const d = mkDoc();
  snap(d, team(20));
  const fell = snap(d, team(0));
  assert.equal(fell.deaths.length, 1, 'the faint is a death');
  const area = fell.deaths[0];
  assert.equal(R.pairState(d, area, ['p1']).state, 'dead');

  R.revive(d, area, SOLO);
  assert.notEqual(R.pairState(d, area, ['p1']).state, 'dead');
  assert.deepEqual(snap(d, team(0)).deaths, [], 'still at 0 HP in the team: not dead again');
  assert.deepEqual(snap(d, team(0)).deaths, [], '… however often it is read');
  assert.notEqual(R.pairState(d, area, ['p1']).state, 'dead');
  assert.equal(d.get(`pair:${area}`).downHeld?.p1, true);

  snap(d, team(20)); // healed at the Pokémon Center
  assert.equal(d.get(`pair:${area}`).downHeld, undefined, 'had HP again: the hold is gone');
  assert.deepEqual(snap(d, team(0)).deaths, [area], 'a new faint counts again');
});
