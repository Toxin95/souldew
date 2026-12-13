// "Find a SoulLink partner": the language and time zone line, and what Community › Find players › "Open a lobby"
// starts with (web/lib/lfg.mjs) – and that the link opens that form, never posts by itself (web/views/findpartner.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { langAndZone, lobbyPrefill } from '../web/lib/lfg.mjs';

test('language and time zone: the app language and this computer’s offset, as plain text', () => {
  assert.equal(langAndZone('en', -60), 'English, UTC+1');
  assert.equal(langAndZone('de', -120), 'Deutsch, UTC+2');
  assert.equal(langAndZone('fr', 0), 'Français, UTC');
  assert.equal(langAndZone('es', 300), 'Español, UTC−5');
  assert.equal(langAndZone('it', -330), 'Italiano, UTC+5:30');
  assert.equal(langAndZone('xx', -60), 'English, UTC+1');
});

test('the lobby form’s prefill: game, seats (partners + you), mode, language, rules – only what is known', () => {
  assert.deepEqual(lobbyPrefill({ game: ' Pokémon Emerald ', gameId: 'pokemon-emerald', partners: 2, rules: 'Randomized', lang: 'de' }),
    { mode: 'soullink', seats: 3, game: 'Pokémon Emerald', game_id: 'pokemon-emerald', lang: 'de', rules: 'Randomized' });
  // nothing known: a SoulLink for two in no particular language
  assert.deepEqual(lobbyPrefill(), { mode: 'soullink', seats: 2, lang: 'en' });
  assert.deepEqual(lobbyPrefill({ partners: 9, lang: 'xx', gameId: 'Not An Id', game: '' }), { mode: 'soullink', seats: 4 });
  assert.equal(lobbyPrefill({ partners: 0 }).seats, 2);
  assert.equal(lobbyPrefill({ mode: 'nuzlocke' }).mode, 'nuzlocke');
  assert.equal(lobbyPrefill({ rules: 'x'.repeat(400) }).rules.length, 300);
  assert.equal(lobbyPrefill({ game: 'y'.repeat(80) }).game.length, 60);
});

test('the link opens Community › Find players › Open a lobby – nothing is posted from here', () => {
  const src = readFileSync(new URL('../web/views/findpartner.mjs', import.meta.url), 'utf8');
  assert.match(src, /navigate\('community', \{ tab: 'players', open: true, prefill: lobbyPrefill\(/);
  assert.doesNotMatch(src, /findPartner\(|api\.post/);
});
