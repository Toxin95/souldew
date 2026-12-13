// Rule templates (shared/ruletemplates.mjs) and the wizard's prefill from the hub (web/lib/hubprefill.mjs): a template
// carries the rule values only; applying one never half-applies (unknown rules, modes or a newer app → update), skips
// what the game or the run's mode can't do and says so; "changed from template"; the weekly challenge's twists become
// rules where souldew has them, honour rules elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { templateFromRules, applyTemplate, rulesSummary, differsFrom, newerVersion, skippedText, NUZLOCKE_RULE_KEYS } from '../shared/ruletemplates.mjs';
import { soulLinkDefaults, SOULLINK_RULE_KEYS } from '../shared/hostrules.mjs';
import { NUZLOCKE_RULES } from '../shared/rules.mjs';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('/shared/')) return next(ROOT + spec.slice(1), ctx);
    return next(spec, ctx);
  },
});
const P = await import('../web/lib/hubprefill.mjs');

const t = (k, d, v = {}) => d.replace(/\{(\w+)\}/g, (_, x) => v[x] ?? '');

test('a template from a run’s rules: the rule values of its mode, no signature, no tool settings', () => {
  const sl = { ...soulLinkDefaults(), rev: 12, sig: 'abc', sounds: true, levelCaps: true, hardCap: true, cheatSet: null };
  const tpl = templateFromRules(sl, ['roulette', 'NOT A MODE'], { name: '  Hard duo ', mode: 'soullink', gameId: 'pokemon-emerald', game: 'Emerald', appVersion: '3.0.3' });
  assert.equal(tpl.name, 'Hard duo');
  assert.equal(tpl.mode, 'soullink');
  assert.equal(tpl.game_id, 'pokemon-emerald');
  assert.equal(tpl.app_version, '3.0.3');
  assert.deepEqual(tpl.modes, ['roulette']);
  assert.equal(tpl.keys.rev, undefined);
  assert.equal(tpl.keys.sig, undefined);
  assert.equal(tpl.keys.sounds, undefined);
  assert.equal(tpl.keys.cheatSet, undefined, 'a null value is left out');
  assert.ok(Object.keys(tpl.keys).every((k) => SOULLINK_RULE_KEYS.includes(k)));
  const solo = templateFromRules({ ...NUZLOCKE_RULES, lives: 3, livesPool: 'shared', typeHelp: false, startAtBalls: true }, [], { mode: 'nuzlocke' });
  assert.equal(solo.keys.autoAssign, undefined);
  assert.equal(solo.keys.lives, 3);
  assert.ok(Object.keys(solo.keys).every((k) => NUZLOCKE_RULE_KEYS.includes(k)));
});

test('applying: everything that fits goes in; what the game can’t do is skipped and named', () => {
  const tpl = { mode: 'soullink', app_version: '3.0.3', keys: { dupes: 'both', levelCaps: true, hardCap: true, linkTrades: 'off', raids: 'off', clock: 60 }, modes: [] };
  const emerald = applyTemplate(tpl, { mode: 'soullink', appVersion: '3.0.3', gameId: 'pokemon-emerald', system: 'gba' });
  assert.equal(emerald.needsUpdate, false);
  assert.deepEqual(emerald.keys, tpl.keys);
  assert.deepEqual(emerald.skipped, []);
  const platinum = applyTemplate(tpl, { mode: 'soullink', appVersion: '3.0.3', gameId: 'pokemon-platinum', system: 'nds', raids: false, clock: true });
  assert.deepEqual(platinum.skipped, [{ kind: 'rule', id: 'hardCap', reason: 'game' }, { kind: 'rule', id: 'raids', reason: 'game' }]);
  assert.equal(platinum.keys.hardCap, undefined);
  assert.equal(platinum.keys.dupes, 'both');
  const hack = applyTemplate(tpl, { mode: 'soullink', gameId: 'pokemon-emerald', system: 'gba', hack: true, link: false, clock: false });
  assert.deepEqual(hack.skipped.map((s) => s.id).sort(), ['clock', 'hardCap', 'linkTrades']);
  // hard cap off is no problem anywhere
  assert.deepEqual(applyTemplate({ keys: { hardCap: false }, modes: [] }, { mode: 'soullink', gameId: 'pokemon-red', system: 'gb' }).skipped, []);
});

test('applying a solo template to a SoulLink (and back): the other mode’s rules are skipped, values of the other mode too', () => {
  const solo = { mode: 'nuzlocke', keys: { dupes: 'line', deathless: true, levelCaps: 'strict', shinyClause: true }, modes: [] };
  const r = applyTemplate(solo, { mode: 'soullink' });
  assert.deepEqual(r.keys, { shinyClause: true });
  assert.deepEqual(r.skipped.map((s) => [s.id, s.reason]).sort(), [['deathless', 'mode'], ['dupes', 'mode'], ['levelCaps', 'mode']]);
  const back = applyTemplate({ mode: 'soullink', keys: { dupes: 'both', failKillsPair: true }, modes: [] }, { mode: 'nuzlocke' });
  assert.deepEqual(back.skipped.map((s) => s.id).sort(), ['dupes', 'failKillsPair']);
});

test('never half-applied: unknown rules, unknown modes or a newer app ask for an update', () => {
  for (const tpl of [
    { keys: { dupes: 'both', fogOfWar: true }, modes: [] },
    { keys: { dupes: 'both' }, modes: ['fog'] },
    { keys: { dupes: 'both' }, modes: [], app_version: '3.9.0' },
  ]) {
    const r = applyTemplate(tpl, { mode: 'soullink', appVersion: '3.2.0' });
    assert.deepEqual(r, { keys: {}, modes: [], skipped: [], needsUpdate: true }, JSON.stringify(tpl));
  }
  // a mode this app knows (3.1) goes in; one the game can't do is skipped
  const known = applyTemplate({ keys: {}, modes: ['roulette', 'bomb'] }, { mode: 'soullink', modes: ['roulette', 'bomb'], modeFits: (m) => m !== 'bomb' });
  assert.deepEqual(known.modes, ['roulette']);
  assert.deepEqual(known.skipped, [{ kind: 'mode', id: 'bomb', reason: 'game' }]);
  // an older app's template is fine; a value nobody ever had is left out (and said)
  const odd = applyTemplate({ keys: { dupes: 'sometimes', lives: 3 }, modes: [], app_version: '2.9.0' }, { mode: 'soullink', appVersion: '3.0.3' });
  assert.deepEqual(odd.keys, { lives: 3 });
  assert.deepEqual(odd.skipped, [{ kind: 'rule', id: 'dupes', reason: 'invalid' }]);
  assert.equal(newerVersion('3.0.10', '3.0.9'), true);
  assert.equal(newerVersion('3.0.3', '3.0.3'), false);
  assert.equal(newerVersion('x', '3.0.3'), false);
});

test('the 3.1 challenge modes travel as rules: saved, applied where the run and the game can have them', () => {
  const rules = { ...soulLinkDefaults(), roulette: true, rouletteRespin: false, bomb: true, bombBlast: 'lives', bombLives: 4, lives: 3, randomLink: true, bossDeath: true };
  const tpl = templateFromRules(rules, [], { mode: 'soullink', appVersion: '3.2.0' });
  for (const k of ['roulette', 'rouletteRespin', 'bomb', 'bombBlast', 'bombLives', 'randomLink', 'bossDeath', 'typeLottery', 'tightCaps']) assert.ok(k in tpl.keys, k);
  const sl = applyTemplate(tpl, { mode: 'soullink', appVersion: '3.2.0', boss: false });
  assert.equal(sl.needsUpdate, false);
  assert.equal(sl.keys.roulette, true);
  assert.equal(sl.keys.bombLives, 4);
  assert.equal(sl.keys.bossDeath, undefined, 'a game without Boss sudden death');
  assert.deepEqual(sl.skipped, [{ kind: 'rule', id: 'bossDeath', reason: 'game' }]);
  const solo = applyTemplate(tpl, { mode: 'nuzlocke', appVersion: '3.2.0' });
  assert.equal(solo.keys.randomLink, undefined);
  assert.ok(solo.skipped.some((x) => x.id === 'randomLink' && x.reason === 'mode'), 'Random link: only in a SoulLink');
  assert.equal(solo.keys.bomb, true);
  const odd = applyTemplate({ mode: 'soullink', keys: { bombBlast: 'boom', bombLives: 99 }, modes: [] }, { mode: 'soullink' });
  assert.deepEqual(odd.skipped.map((x) => [x.id, x.reason]), [['bombBlast', 'invalid'], ['bombLives', 'invalid']]);
  assert.deepEqual(rulesSummary({ roulette: true, bomb: true, randomLink: false }, [], t), ['Hardcore Roulette', 'Bomb']);
});

test('changed from the template, the summary and the skip texts', () => {
  const base = { dupes: 'both', levelCaps: true };
  assert.equal(differsFrom(base, [], { ...soulLinkDefaults(), dupes: 'both', levelCaps: true }, []), false, 'only the template’s own rules count');
  assert.equal(differsFrom(base, [], { ...soulLinkDefaults(), dupes: 'player', levelCaps: true }, []), true);
  assert.equal(differsFrom(base, ['roulette'], { dupes: 'both', levelCaps: true }, []), true);
  assert.equal(differsFrom(base, ['a', 'b'], base, ['b', 'a']), false);
  assert.deepEqual(rulesSummary({ dupes: 'both', levelCaps: true, hardCap: true, lives: 5, cheats: false }, [], t), ['Dupes clause', 'Hard level cap', '5 lives', 'No cheats']);
  assert.deepEqual(rulesSummary({}, [], t), []);
  assert.equal(skippedText({ id: 'hardCap', reason: 'game' }, t, () => 'Hard cap'), 'Hard cap – this game can’t do it');
});

test('the wizard prefill: a joined lobby lands exactly as the host set it', () => {
  const p = P.cleanPrefill({ game: 'Emerald', game_id: 'pokemon-emerald', mode: 'soullink', seats: 3, lobby_id: 'l_abc',
    rules: { keys: { dupes: 'both', 'bad key': 1, levelCaps: true }, modes: ['roulette'], template: { id: 't_1', name: 'Hard duo', version: 2 }, changed: true }, host: { id: 'u_1', name: 'Kim' } });
  assert.equal(p.source, 'lobby');
  assert.deepEqual(p.keys, { dupes: 'both', levelCaps: true });
  assert.deepEqual(p.modes, ['roulette']);
  assert.deepEqual(p.template, { id: 't_1', name: 'Hard duo', version: 2 });
  assert.equal(p.changed, true);
  assert.equal(p.seats, 3);
  assert.equal(p.lobbyId, 'l_abc');
  assert.deepEqual(P.wizardAddress(p, 'k1'), { route: 'soullink', params: { new: 'pokemon-emerald', prefill: 'k1' } });
  assert.deepEqual(P.wizardAddress({ ...p, mode: 'nuzlocke', gameId: null }, 'k2'), { route: 'nuzlocke', params: { new: '', prefill: 'k2' } });
  // opened: kept under its key until the next one
  const routes = [];
  P.openWizardWithPrefill({ template: { id: 't_9', name: 'Solo', mode: 'nuzlocke', keys: { deathless: true }, modes: [], version: 4, app_version: '3.0.3' } }, (r, q) => routes.push([r, q]));
  assert.equal(routes[0][0], 'nuzlocke');
  const got = P.prefillFor(routes[0][1].prefill);
  assert.equal(got.source, 'template');
  assert.deepEqual(got.keys, { deathless: true });
  assert.equal(got.appVersion, '3.0.3');
  assert.equal(P.prefillFor('nope'), null);
});

test('the weekly challenge: twists with a rule become rules, the rest are honour rules', () => {
  const c = { week: '2026-W49', game: 'Pokémon Emerald', game_id: 'pokemon-emerald', twists: [
    { id: 'noItems', name: 'No items in battle', text: '**No items in battle.** Held items are fine.' },
    { id: 'levelCaps', name: 'Hardcore level caps', text: 'x' },
    { id: 'randomized', name: 'Randomized', text: 'y' },
    { id: 'partyFour', name: 'Party of four', text: '**Party of four.** Never more than 4 Pokémon in your party.' },
  ] };
  const solo = P.fromChallenge(c, 'nuzlocke');
  assert.deepEqual(solo.keys, { noBattleItems: true, levelCaps: 'strict' });
  assert.equal(solo.randomize, true);
  assert.deepEqual(solo.honour, [{ name: 'Party of four', text: 'Party of four. Never more than 4 Pokémon in your party.' }]);
  assert.equal(solo.challengeWeek, '2026-W49');
  const sl = P.fromChallenge(c, 'soullink');
  assert.deepEqual(sl.keys, { levelCaps: true }, 'no-items is an honour rule in a SoulLink');
  assert.deepEqual(sl.honour.map((h) => h.name), ['No items in battle', 'Party of four']);
  assert.equal(P.cleanPrefill({ challenge: c }).source, 'challenge');
});
