// Community › Home: the weekly challenge's pixel scene (web/lib/hubscene.mjs) – one seed, one picture, on every computer;
// every biome paints every pixel by night and by day; the wide buffer reaches left of the old frame for wide windows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sceneFor, scenePixels, sceneParams, BIOMES_LIST, CALM, BW, H, X0 } from '../web/lib/hubscene.mjs';

test('the same week paints the same scene, another week another one', () => {
  for (const biome of BIOMES_LIST) {
    const a = scenePixels({ biome, seed: 202649, look: 'night' });
    const b = scenePixels({ biome, seed: 202649, look: 'night' });
    assert.deepEqual(a, b, `${biome} is deterministic`);
    const c = scenePixels({ biome, seed: 202650, look: 'night' });
    assert.notDeepEqual(a, c, `${biome} changes with the week`);
  }
});

test('every biome fills its whole buffer, by night and by day, and day is not night', () => {
  for (const biome of BIOMES_LIST) {
    const night = scenePixels({ biome, seed: 49, look: 'night' });
    const day = scenePixels({ biome, seed: 49, look: 'day' });
    assert.equal(night.length, BW * H);
    assert.ok(night.every((c) => /^#[0-9a-f]{6}$/i.test(c || '')), `${biome} night has no holes`);
    assert.ok(day.every((c) => /^#[0-9a-f]{6}$/i.test(c || '')), `${biome} day has no holes`);
    assert.notDeepEqual(night, day);
    assert.ok(CALM[biome] > X0 + 200, `${biome} leaves a calm stretch for the card`);
  }
});

test('the calm stretch stays calm: few colours left of the landmark', () => {
  for (const biome of BIOMES_LIST) {
    const px = scenePixels({ biome, seed: 49, look: 'night' });
    const colours = new Set();
    for (let y = 0; y < 40; y++) for (let x = 0; x < CALM[biome] - X0; x++) colours.add(px[y * BW + x]);
    assert.ok(colours.size <= 24, `${biome}: ${colours.size} colours in the sky over the calm stretch`);
  }
});

test('params: unknown biomes are the meadow, bad seeds and accents fall back, the accent shows', () => {
  assert.deepEqual(sceneParams({ biome: 'lava', seed: -3, accent: 'red' }), { biome: 'meadow', seed: 49, accent: null, weather: null, look: 'night' });
  assert.equal(sceneParams({ biome: 'coast' }).weather, 'drizzle');
  assert.equal(sceneParams({ biome: 'coast', weather: null }).weather, null);
  assert.equal(sceneParams({ look: 'day' }).look, 'day');
  const plain = scenePixels({ biome: 'meadow', seed: 49 });
  const tinted = scenePixels({ biome: 'meadow', seed: 49, accent: '#e8774d' });
  assert.notDeepEqual(plain, tinted, 'the accent reaches the trainer');
});

test('the svg is crisp, scales without smoothing and carries no styles of its own', () => {
  const s = sceneFor({ biome: 'hollow', seed: 202649, look: 'night' });
  assert.match(s.svg, /^<svg class="hb-scene-svg" viewBox="0 0 480 84"/);
  assert.match(s.svg, /shape-rendering="crispEdges"/);
  assert.match(s.svg, /aria-hidden="true"/);
  assert.doesNotMatch(s.svg, /<style|<script|on\w+=/);
  assert.equal(s.width, BW);
  assert.equal(s.height, H);
  assert.equal(s.calm, CALM.hollow);
  assert.match(s.sky, /^#[0-9a-f]{6}$/i);
  assert.equal(sceneFor({ biome: 'hollow', seed: 202649, look: 'night' }), s, 'cached');
});
