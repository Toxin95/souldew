// The game clock setting (3.0.2, Discord: "set the clock forward in White 2"): shared/clock.mjs (the offset's math),
// the run rule (the host's in a SoulLink, logged for everyone), which games offer it, the play menu's helpers
// (web/lib/clock.mjs) and the browser emulator's clock (web/player.html). The cores' options, the real SameBoy host and
// the souldew engine: test/native.test.mjs, test/engine.test.mjs; the link session's clock: test/link.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { clockMinutes, clockParts, clockFrom, clockMs, linkRtc, hasClock, CLOCK_MAX } from '../shared/clock.mjs';
import { DEFAULT_RULES, rulesWithDefaults, TOGETHER_RULE_KEYS } from '../shared/rules.mjs';
import { SOULLINK_RULE_KEYS, soulLinkDefaults } from '../shared/hostrules.mjs';
import { familyOfGame } from '../shared/savefile.mjs';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');
const C = await import('../web/lib/clock.mjs');

test('the offset: whole minutes within a year either way – anything else is the computer\'s time', () => {
  assert.equal(clockMinutes(90), 90);
  assert.equal(clockMinutes('-1500'), -1500);
  for (const bad of [null, undefined, 'x', 1.5, NaN, Infinity, CLOCK_MAX + 1, -CLOCK_MAX - 1, {}, '1e3']) assert.equal(clockMinutes(bad), 0, String(bad));
  assert.deepEqual(clockParts(2 * 1440 + 3 * 60 + 5), { days: 2, hours: 3, minutes: 5 });
  assert.deepEqual(clockParts(-(1440 + 180)), { days: -1, hours: -3, minutes: 0 }, 'every part with the sign');
  assert.deepEqual(clockParts(0), { days: 0, hours: 0, minutes: 0 });
  assert.ok(Object.is(clockParts(-60).days, 0), 'no -0');
  // the steppers' days and hours, any signs: 1 day -1 h is 23 h; past the limits it stops there
  assert.equal(clockFrom(1, -1), 23 * 60);
  assert.equal(clockFrom(-2, 0), -2880);
  assert.equal(clockFrom(9999, 99), CLOCK_MAX);
  assert.equal(clockFrom('x', 2), 120);
  assert.equal(clockMs(2), 120000);
  // a link session's start: the run's clock on top of the time – the same number for every console
  assert.equal(linkRtc(1000, 1), 61000);
  assert.equal(linkRtc(1000.4, 'nonsense'), 1000);
});

test('which games have a clock to move: every DS game, Ruby/Sapphire/Emerald, Gold/Silver/Crystal – not FireRed/LeafGreen, Red/Blue/Yellow, the 3DS', () => {
  const has = (system, id) => hasClock(system, familyOfGame(id));
  assert.equal(has('nds', 'pokemon-white-2'), true);
  assert.equal(has('nds', null), true, 'a DS hack souldew doesn\'t know: the console has the clock');
  assert.equal(has('gba', 'pokemon-emerald'), true);
  assert.equal(has('gba', 'pokemon-ruby'), true);
  assert.equal(has('gba', 'pokemon-firered'), false, 'FireRed has no clock');
  assert.equal(has('gba', null), false, 'an unknown GBA game: not offered');
  assert.equal(has('gbc', 'pokemon-crystal'), true);
  assert.equal(has('gbc', 'pokemon-gold'), true);
  assert.equal(has('gb', 'pokemon-yellow'), false);
  assert.equal(has('3ds', 'pokemon-ultra-moon'), false);
  // the play view: a ROM hack goes by its base game
  assert.equal(C.targetHasClock({ system: 'gba', gameId: null, hackId: null }), false);
  assert.equal(C.targetHasClock({ system: 'gbc', gameId: 'pokemon-crystal' }), true);
  assert.equal(C.targetHasClock({ system: 'gba', gameId: 'pokemon-leafgreen' }), false);
});

test('the run rule: 0 by default (older runs: the computer\'s time), the host\'s in a SoulLink and in Play together', () => {
  assert.equal(DEFAULT_RULES.clock, 0);
  assert.equal(rulesWithDefaults({}, 'soullink').clock, 0);
  assert.equal(rulesWithDefaults({ clock: 120 }, 'nuzlocke').clock, 120);
  assert.ok(SOULLINK_RULE_KEYS.includes('clock'), 'signed with the other rules – only the host changes it');
  assert.equal(soulLinkDefaults().clock, 0);
  assert.ok(TOGETHER_RULE_KEYS.includes('clock'));
  assert.equal(rulesWithDefaults({ clock: -60 }, 'together').clock, -60, 'Play together: the host\'s too (link sessions share it)');
});

const run = (mode, slots = ['p1', 'p2']) => ({ id: 'clk1', mode, imported: false, game: { id: 'pokemon-white-2', system: 'nds' }, players: Object.fromEntries(slots.map((s) => [s, { name: s === 'p1' ? 'Sam' : 'Tim' }])) });
const feedOf = (doc, manifest) => R.feedList(doc).map((f) => R.feedText(doc, manifest, f));

test('a change of the clock goes to the log for everyone – in their own language, no internals', () => {
  const manifest = run('soullink');
  const doc = new RunDoc();
  const before = R.rules(doc, manifest);
  doc.set('rules', { clock: 2 * 1440 + 180 });
  R.logRulesChange(doc, manifest, 'p1', before, R.rules(doc, manifest));
  assert.deepEqual(feedOf(doc, manifest), ['set the game clock to 2 days 3 h ahead for everyone']);
  const mid = R.rules(doc, manifest);
  doc.set('rules', { clock: -60 });
  R.logRulesChange(doc, manifest, 'p1', mid, R.rules(doc, manifest));
  const last = R.rules(doc, manifest);
  doc.set('rules', { clock: 0 });
  R.logRulesChange(doc, manifest, 'p1', last, R.rules(doc, manifest));
  const lines = feedOf(doc, manifest);
  assert.ok(lines.includes('set the game clock to 1 h behind for everyone'), lines.join('\n'));
  assert.ok(lines.includes('set the game clock back to the computer’s time for everyone'), lines.join('\n'));
  // nothing changed: no line
  const n = lines.length;
  R.logRulesChange(doc, manifest, 'p1', R.rules(doc, manifest), R.rules(doc, manifest));
  assert.equal(feedOf(doc, manifest).length, n);
  // a solo Nuzlocke: its own wording
  const solo = run('nuzlocke', ['p1']);
  const d2 = new RunDoc();
  const b2 = R.rules(d2, solo);
  d2.set('rules', { clock: 1440 });
  R.logRulesChange(d2, solo, 'p1', b2, R.rules(d2, solo));
  assert.deepEqual(feedOf(d2, solo), ['Game clock: 1 day ahead']);
  // the message itself travels with its parts (each player renders it): nested messages, plurals by count
  assert.deepEqual(R.clockMsg(0), null);
  assert.equal(R.clockMsg(3 * 1440).vars.amount.vars.count, 3);
});

test('the play menu: where the offset comes from, who may change it, how it reads', async () => {
  // a game on its own: this computer's setting for it
  const lib = { key: 'lib-w2', system: 'nds', gameId: 'pokemon-white-2' };
  assert.equal(C.targetClock(lib), 0);
  await C.saveClock(lib, {}, 1440);
  assert.equal(C.targetClock(lib), 1440);
  assert.equal(C.canSetClock(lib, null), true);
  await C.saveClock(lib, {}, 0);
  assert.equal(C.targetClock(lib), 0);
  assert.ok(![...store.keys()].some((k) => k.includes('lib-w2')), 'the computer\'s time: nothing kept');
  // a link session's page plays the run game of soloKey
  assert.equal(C.targetClock({ key: 'link-1', soloKey: 'lib-w2' }), 0);
  // a solo run: the run's rule, written by this computer and logged
  const solo = run('nuzlocke', ['p1']);
  const doc = new RunDoc();
  const target = { key: 'run-clk1-p1', runId: 'clk1', system: 'nds', gameId: 'pokemon-white-2' };
  assert.equal(C.canSetClock(target, solo), true);
  globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({}), text: async () => '{}' });
  await C.saveClock(target, { doc, manifest: solo, me: 'p1' }, 6 * 60);
  assert.equal(C.targetClock(target, { doc, manifest: solo }), 360);
  assert.deepEqual(feedOf(doc, solo), ['Game clock: 6 h ahead']);
  // another player's computer in a SoulLink: read-only – the host sets it
  const joined = { ...run('soullink'), imported: true };
  assert.equal(C.canSetClock(target, joined), false);
  await assert.rejects(() => C.saveClock(target, { doc: new RunDoc(), manifest: joined, me: 'p2' }, 60), { code: 'notHost' });
  // how it reads
  assert.equal(C.clockLabel(0), 'Computer time');
  assert.equal(C.clockLabel(1440 + 120), '1 day 2 h ahead');
  assert.equal(C.clockLabel(-3 * 1440), '3 days behind');
  assert.equal(C.clockLabel(-30), '30 min behind');
  const now = Date.UTC(2026, 10, 30, 12, 0);
  assert.notEqual(C.clockPreview(1440, now, 'en-US'), C.clockPreview(0, now, 'en-US'));
});

test('the browser emulator\'s page clock: the offset on top of Date.now() and new Date() – only when one is set', () => {
  const html = readFileSync(new URL('../web/player.html', import.meta.url), 'utf8');
  const block = html.slice(html.indexOf('// ---- the game clock'), html.indexOf('// ---- frame pacing'));
  assert.ok(block.length > 100, 'the clock block comes before EmulatorJS is configured');
  const run = (search) => {
    const win = {};
    new Function('window', 'q', 'Date', block)(win, new URLSearchParams(search), Date);
    return win.Date;
  };
  assert.equal(run(''), undefined, 'no offset: the page keeps the real clock');
  const D = run('clock=90');
  const t = Date.now();
  assert.ok(Math.abs(D.now() - (t + 90 * 60000)) < 1000);
  assert.ok(Math.abs(new D().getTime() - (t + 90 * 60000)) < 1000);
  assert.equal(new D(0).getTime(), 0, 'a given time stays that time');
  assert.equal(D.UTC(2026, 0, 1), Date.UTC(2026, 0, 1));
  assert.ok(new D() instanceof Date);
  assert.equal(typeof D(), 'string');
  assert.equal(run('clock=99999999'), undefined, 'past the limits: the real clock');
});
