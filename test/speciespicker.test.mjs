// Discord 28.11 (a Gen 5 ROM hack): "I want to add my starter by hand – Gen 5 onwards is missing". The species picker
// offered the run's generation only (RunData.maxSpecies: Gen 5 → 649) – a hack with later Pokémon, or one the catalog
// maps to an older game, couldn't be entered. Now the game's Pokémon come first and "Show all Pokémon" opens all 1025;
// a later Pokémon gets the default sprite, its official types, and the dupes clause follows its evolution line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '/vendor/htm-preact.mjs') return next(ROOT + 'node_modules/htm/preact/standalone.module.js', ctx);
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const D = await import('../web/lib/data.mjs');
const { pickerResults, speciesMatches } = await import('../web/lib/ui.mjs');
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  if (!String(url).startsWith('/shared/')) throw new Error('offline');
  const body = readFileSync(new URL('..' + url, import.meta.url), 'utf8');
  return { ok: true, headers: { get: () => 'application/json' }, json: async () => JSON.parse(body) };
};
try {
  await D.loadData();
} finally {
  globalThis.fetch = realFetch;
}
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the picker: the game\'s Pokémon first – later ones behind "Show all Pokémon", up to #1025', () => {
  // a Gen 5 run: "Fennekin" (#653) isn't offered at once – but "Show all Pokémon" is
  let r = pickerResults('fennekin', { maxId: 649 });
  assert.deepEqual(r, { results: [], more: true });
  r = pickerResults('fennekin', { maxId: 649, all: true });
  assert.deepEqual(r.results, [653]);
  // by number too, the last Pokémon included
  assert.deepEqual(pickerResults('1025', { maxId: 649, all: true }).results, [1025]);
  assert.equal(pickerResults('1025', { maxId: 649 }).more, true);
  // the game's own come first: "pi" in Gen 5 – Pikachu, Pidgey … before any later one
  const own = pickerResults('pi', { maxId: 649 }).results;
  const all = pickerResults('pi', { maxId: 649, all: true }).results;
  assert.ok(own.length === 12 && own.every((id) => id <= 649));
  assert.deepEqual(all.slice(0, own.length), own, 'the game\'s matches stay on top');
  // (12 game matches fill the list: later ones only where there's room)
  const few = pickerResults('frog', { maxId: 649, all: true }).results; // Frogadier
  assert.ok(few.includes(657) && few.every((id) => id <= 649 || id === 657), JSON.stringify(few));
  // nothing later matches: no "Show all" row; a game with every Pokémon: none either
  assert.equal(pickerResults('pikachu', { maxId: 649 }).more, false);
  assert.equal(pickerResults('fennekin', { maxId: 1025 }).more, false);
  assert.deepEqual(pickerResults('fennekin', { maxId: 1025 }).results, [653]);
  // a hack's own Pokémon (FAKEMON ids) stay with the game's
  assert.deepEqual(pickerResults('', { maxId: 649 }), { results: [], more: false });
  assert.deepEqual(speciesMatches([25, 26], 'chu'), [25, 26]);
});

test('a later Pokémon in an older game: the default sprite, its official types, the evolution line for the dupes clause', () => {
  assert.equal(D.spriteUrl(653, { gen: 5 }), '/sprites/default/653.png');
  assert.equal(D.spriteUrl(906, { gen: 3 }), '/sprites/default/906.png');
  assert.deepEqual(D.baseTypes(700, 5), ['fairy'], 'Sylveon');
  const rd = new D.RunData();
  rd.gen = 5;
  assert.equal(rd.familyRoot(655), 653, 'Delphox → Fennekin');
  assert.deepEqual(rd.types(653, 'p1'), ['fire']);
  assert.equal(rd.maxSpecies(), 649, 'the game itself still has its own');
});

test('the encounter dialog uses the picker with the game\'s Pokémon as before; "Show all Pokémon" is translated', () => {
  const board = read('web/views/board.mjs');
  assert.equal((board.match(/<\$\{SpeciesPicker\} [^\n]*maxId=\$\{runData\.maxSpecies\(\)\}/g) || []).length, 2);
  assert.match(read('web/lib/ui.mjs'), /class=\$\{`suggest-more \$\{hl === results\.length \? 'hl' : ''\}`\}/);
  for (const lang of ['en', 'de', 'fr', 'es', 'it']) {
    const j = JSON.parse(read(`web/i18n/${lang}.json`));
    for (const k of ['picker.showAll', 'picker.showAllHint']) assert.ok(j[k]?.trim(), `${lang}: ${k}`);
  }
});
