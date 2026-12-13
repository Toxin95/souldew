import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addSample, typicalReach, offeredSteps, beyondReach, topIsMax, KEEP, MIN_SAMPLES, MAX_AGE } from '../web/lib/reach.mjs';

const MAX = Infinity;
const many = (n, set, reached, list = []) => {
  for (let i = 0; i < n; i++) list = addSample(list, set, reached);
  return list;
};

test('addSample keeps the last KEEP windows, stores "Max" as 0 and ignores 1× and nonsense', () => {
  const T = 1_800_000_000_000;
  let l = addSample([], 4, 1.567, T);
  assert.deepEqual(l, [[4, 1.57, T]]);
  l = addSample(l, MAX, 1.6, T);
  assert.deepEqual(l.at(-1), [0, 1.6, T]);
  assert.equal(JSON.stringify(l), `[[4,1.57,${T}],[0,1.6,${T}]]`); // survives localStorage (JSON has no Infinity)
  assert.equal(addSample(l, 1, 1, T).length, 2);
  assert.equal(addSample(l, 4, NaN, T).length, 2);
  assert.equal(addSample(l, 4, 0, T).length, 2);
  assert.equal(addSample(l, 4, Infinity, T).length, 2);
  assert.deepEqual(addSample(null, 2, 2, T), [[2, 2, T]]);
  assert.deepEqual(addSample([['x'], [2, 2, T], null], 3, 3, T), [[2, 2, T], [3, 3, T]]); // a broken stored list doesn't stick
  assert.equal(many(KEEP + 10, 4, 1.5).length, KEEP);
});

test('old windows are forgotten: one slow session doesn\'t hide steps for good', () => {
  const T = 1_800_000_000_000;
  let slow = [];
  for (let i = 0; i < 20; i++) slow = addSample(slow, 4, 1.5, T);
  assert.equal(typicalReach(slow, MIN_SAMPLES, T + 60_000), 1.5);
  assert.equal(typicalReach(slow, MIN_SAMPLES, T + MAX_AGE + 1), null, 'a week later: every step on offer again');
  assert.deepEqual(addSample(slow, 4, 3.98, T + MAX_AGE + 1), [[4, 3.98, T + MAX_AGE + 1]], 'and dropped from the list');
  // lists stored before the windows had a time ([step, reached]) don't count any more
  assert.equal(typicalReach(Array.from({ length: 20 }, () => [4, 1.5])), null);
});

test('typicalReach: HeartGold in town on an M1 (every step ends at ~1.6×)', () => {
  let l = many(4, 2, 1.48);
  l = many(4, 3, 1.51, l);
  l = many(4, 4, 1.58, l);
  assert.equal(typicalReach(l), 1.5);
  assert.equal(typicalReach(many(MIN_SAMPLES, MAX, 1.6)), 1.6); // "Max" always counts: it is the computer's limit
});

test('typicalReach: nothing to report with too few windows or when the steps mostly hold', () => {
  assert.equal(typicalReach([]), null);
  assert.equal(typicalReach(undefined), null);
  assert.equal(typicalReach(many(MIN_SAMPLES - 1, 4, 1.5)), null);
  assert.equal(typicalReach(many(10, 4, 3.98)), null); // held (≥ 92 % of the step)
  // a GBA game that holds 4× nearly always, with a heavy moment now and then
  assert.equal(typicalReach(many(3, 4, 2.5, many(10, 4, 4))), null);
});

test('typicalReach: a game that is light in places and heavy in others follows the bulk of the windows', () => {
  // HeartGold: the 2D menus and the opening hold 4×, the 3D towns get ~1.6×
  const l = many(12, 4, 1.6, many(5, 4, 4));
  assert.equal(typicalReach(l), 1.6);
  // the median, so one odd window (a loading screen) doesn't move it
  assert.equal(typicalReach(addSample(many(9, 4, 2.4), 4, 0.3)), 2.4);
});

test('offeredSteps: 1× and 2× always, the steps this computer reaches, then the highest one', () => {
  const S = [1, 2, 3, 4];
  assert.deepEqual(offeredSteps(S, null), S);
  assert.deepEqual(offeredSteps(S, 1.6), [1, 2, 4], '2× stays – "only 1× or 4×" was confusing');
  assert.deepEqual(offeredSteps(S, 1.0), [1, 2, 4]);
  assert.deepEqual(offeredSteps(S, 1.9), [1, 2, 4]);
  assert.deepEqual(offeredSteps(S, 2.6), [1, 2, 4]);
  assert.deepEqual(offeredSteps(S, 3.2), [1, 2, 3, 4]);
  assert.deepEqual(offeredSteps(S, 9.6), S);
  assert.deepEqual(offeredSteps([...S, MAX], 1.6), [1, 2, 4, MAX]); // "Max" (Settings) stays
});

test('topIsMax: the highest step offered says "max" when it plays as fast as the computer manages', () => {
  const S = [1, 2, 3, 4];
  assert.equal(topIsMax(offeredSteps(S, 1.6), 4, 1.6), true);
  assert.equal(topIsMax(offeredSteps(S, 1.6), 2, 1.6), false, 'not a lower step');
  assert.equal(topIsMax(offeredSteps(S, 9.6), 4, 9.6), false, '4× is reached: just 4×');
  assert.equal(topIsMax(S, 4, null), false, 'nothing measured yet');
  assert.equal(topIsMax(offeredSteps([...S, MAX], 1.6), 4, 1.6), false, 'with "Max" after it, 4× is no max');
  assert.equal(topIsMax(offeredSteps([...S, MAX], 1.6), MAX, 1.6), false, '"Max" has its own label');
});

test('beyondReach: the step label tells when the computer usually falls short', () => {
  assert.equal(beyondReach(4, 1.6), true);
  assert.equal(beyondReach(MAX, 1.6), true);
  assert.equal(beyondReach(2, 1.9), false);
  assert.equal(beyondReach(4, null), false);
  assert.equal(beyondReach(1, 0.5), false);
});

// 2.7.2 (a player on Discord, Windows): in the 3DS player minus at 4× went straight to 1× and plus jumped from 1× to 4×.
// The 3DS page counted the pictures it got – in fast-forward the host sends only every 2nd–4th one (now: about 60 a
// second) – so every step measured ≈1×, the reach became 1× and only 1× and 4× stayed on offer. It counts the host's
// emulated frames now (as the fast player); the old lists live under another key (play.mjs reachKey "-2").
test('3DS fast-forward is measured with the emulated frames, not the pictures shown', () => {
  const pictures = (step) => (60 * step) / Math.min(4, Math.ceil(step)) / 60; // 2.7.1: ≈1× at every step
  let wrong = [];
  for (let i = 0; i < 8; i++) for (const s of [2, 3, 4]) wrong = addSample(wrong, s, pictures(s));
  assert.deepEqual(offeredSteps([1, 2, 3, 4], typicalReach(wrong)), [1, 2, 4], 'the reported jump 4× → 1× (2× stays now)');
  let right = [];
  for (let i = 0; i < 8; i++) for (const s of [2, 3, 4]) right = addSample(right, s, s * 0.99);
  assert.deepEqual(offeredSteps([1, 2, 3, 4, MAX], typicalReach(right)), [1, 2, 3, 4, MAX]);
  const player = readFileSync(new URL('../web/lib/ctrplayer.mjs', import.meta.url), 'utf8');
  assert.match(player, /frames: \(\) => \(st\.hostFrames \? st\.hostFrame : st\.frames\)/);
  const view = readFileSync(new URL('../web/views/play.mjs', import.meta.url), 'utf8');
  assert.match(view, /target\.system === '3ds' \? '-2' : ''/);
});
