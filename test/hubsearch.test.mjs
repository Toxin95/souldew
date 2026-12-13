// Community › Find players: the quick search turns what someone types into lobby filters (web/lib/hubsearch.mjs),
// with the app's own game catalog.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseFindQuery, lobbyQuery, normalize, isEmptyQuery, withoutFilter } from '../web/lib/hubsearch.mjs';

const { games } = JSON.parse(readFileSync(new URL('../shared/data/catalog.json', import.meta.url), 'utf8'));
const q = (text) => parseFindQuery(text, { games });

test('the placeholder example: game, mode, language and time', () => {
  assert.deepEqual(q('Emerald SoulLink, German, tonight'), { game_id: 'pokemon-emerald', mode: 'soullink', lang: 'de', when: 'tonight', style: null, rest: '' });
});

test('German, French, Spanish and Italian names of games, languages and times', () => {
  assert.deepEqual(q('Smaragd Nuzlocke deutsch heute abend chill'), { game_id: 'pokemon-emerald', mode: 'nuzlocke', lang: 'de', when: 'tonight', style: 'chill', rest: '' });
  assert.equal(q('Pokémon Weiß 2').game_id, 'pokemon-white-2');
  assert.equal(q('Weiss').game_id, 'pokemon-white');
  assert.equal(q('Émeraude français ce soir').game_id, 'pokemon-emerald');
  assert.equal(q('Émeraude français ce soir').lang, 'fr');
  assert.equal(q('esmeralda español esta semana').when, 'week');
  assert.equal(q('smeraldo italiano stasera').lang, 'it');
  assert.equal(q('Platin').game_id, 'pokemon-platinum');
});

test('longest name wins: Black 2 over Black, Omega Ruby over Ruby, Ultra Sun over Sun', () => {
  assert.equal(q('black 2 soullink').game_id, 'pokemon-black-2');
  assert.equal(q('black soullink').game_id, 'pokemon-black');
  assert.equal(q('Omega Ruby').game_id, 'pokemon-omega-ruby');
  assert.equal(q('ruby').game_id, 'pokemon-ruby');
  assert.equal(q('ultra sun').game_id, 'pokemon-ultra-sun');
  assert.equal(q('FireRed hardcore').game_id, 'pokemon-firered');
  assert.equal(q('HeartGold').game_id, 'pokemon-heartgold');
});

test('short names and two-letter languages count only in capitals', () => {
  assert.equal(q('X soullink').game_id, 'pokemon-x');
  assert.equal(q('x soullink').game_id, null);
  assert.equal(q('HG').game_id, 'pokemon-heartgold');
  assert.equal(q('anyone up for it').lang, null);
  assert.equal(q('Emerald IT').lang, 'it');
  assert.equal(q('Emerald DE').lang, 'de');
});

test('what is not understood stays as text, glue words drop', () => {
  const p = q('looking for a partner: Emerald randomizer with level caps');
  assert.equal(p.game_id, 'pokemon-emerald');
  assert.equal(p.rest, 'randomizer level caps');
  // a second game stays text – the first one is the filter
  assert.equal(q('emerald or ruby').game_id, 'pokemon-emerald');
  assert.equal(q('emerald or ruby').rest, 'ruby');
});

test('the parsed search becomes the lobby list query; the playstyle switch wins over a typed one', () => {
  const p = q('Emerald SoulLink, German, tonight, hardcore');
  assert.deepEqual(lobbyQuery(p), { game_id: 'pokemon-emerald', mode: 'soullink', lang: 'de', when: 'tonight', style: 'hardcore' });
  assert.equal(lobbyQuery(p, 'chill').style, 'chill');
  assert.equal(lobbyQuery(p, 'any').style, 'hardcore');
  assert.equal(lobbyQuery(withoutFilter(p, 'lang')).lang, '');
});

test('helpers', () => {
  assert.equal(normalize('  Pokémon Weiß-2, “tonight”! '), 'pokemon weiss 2 tonight');
  assert.ok(isEmptyQuery(q('')));
  assert.ok(isEmptyQuery(q('for a the')));
  assert.ok(!isEmptyQuery(q('soullink')));
  // every base game of the catalog can be found by its English short name
  for (const g of games.filter((x) => !x.variantOf)) {
    const short = g.title.replace(/^Pok[eé]mon\s+/i, '').replace(/:.*$/s, '').replace(/\s+Version\b/gi, '');
    const name = /^[XY]$/.test(short) ? short : short.toLowerCase();
    assert.equal(q(name).game_id, g.id, `${g.id} by “${name}”`);
  }
});
