// Why the Shared World switch is greyed (shared/worldwhy.mjs, docs/MULTIPLAYER.md › 9): never hidden silently in a run
// with partners – every reason in its order, the words in every language, the play view wiring, and the families
// Diamond/Pearl joined (shared/playtogether.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { worldWhy, worldWhySlots, tableWhy, worldCodes, WORLD_WHY, WORLD_SYSTEMS } from '../shared/worldwhy.mjs';
import { linkWith, worldFamily } from '../shared/playtogether.mjs';
import { findEntry } from '../shared/live/parse.mjs';
import { wagerWhy } from '../shared/linkbattle.mjs';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const addresses = JSON.parse(src('shared/data/addresses.json'));
const P = (slot, online = true, same = true) => ({ slot, online, same });
const OK = { ok: true, why: null };

test('the reasons, own game first: 3DS, Gen 5, no table, another language, a hack, the browser player, the self-check', () => {
  assert.equal(worldWhy({ system: '3ds', partners: [P('p2')] }), 'ctr');
  assert.equal(worldWhy({ system: 'nds', gen: 5, page: { ok: false, why: 'game' }, partners: [P('p2')] }), 'gen5', 'Gen 5 says so, not just "this game"');
  for (const why of ['game', 'language', 'hack', 'browser', 'sprites', 'unsafe']) assert.equal(worldWhy({ system: 'gba', page: { ok: false, why }, partners: [P('p2')] }), why);
  assert.equal(worldWhy({ system: 'gba', page: { ok: false, why: 'nonsense' }, partners: [P('p2')] }), 'game', 'an unknown code from the page: the plain reason');
  assert.equal(worldWhy({ system: 'nds', page: { ok: true, why: 'unsafe' }, partners: [P('p2')] }), 'unsafe', 'a table, but the self-check failed');
  assert.equal(worldWhy({ system: 'nds', page: { ok: true, why: 'checking' }, partners: [P('p2')] }), null, 'still checking: the switch stays usable (a note says so)');
  assert.equal(worldWhy({ system: 'psx', partners: [P('p2')] }), 'game');
  assert.deepEqual(WORLD_SYSTEMS, ['gb', 'gbc', 'gba', 'nds']);
});

test('the reasons, then the moment and the partners: a trade running, other maps, offline', () => {
  assert.equal(worldWhy({ system: 'gba', page: OK, linkBusy: true, partners: [P('p2')] }), 'link');
  assert.equal(worldWhy({ system: 'gba', page: { ok: false, why: 'hack' }, linkBusy: true, partners: [P('p2')] }), 'hack', 'the game outranks the moment');
  assert.equal(worldWhy({ system: 'gba', page: OK, partners: [P('p2', true, false)] }), 'otherGame');
  assert.equal(worldWhy({ system: 'gba', page: OK, partners: [P('p2', true, false), P('p3', false, true)] }), 'offline', 'the one with these maps is offline');
  assert.equal(worldWhy({ system: 'gba', page: OK, partners: [P('p2', false), P('p3', false, null)] }), 'offline');
  assert.equal(worldWhy({ system: 'gba', page: OK, partners: [P('p2', false), P('p3', true, null)] }), null, 'an unknown game counts as maybe');
  assert.equal(worldWhy({ system: 'gba', page: OK, partners: [P('p2')] }), null);
  assert.equal(worldWhy({ system: 'gba', page: null, partners: [P('p2')] }), null, 'the page hasn’t answered yet: nothing greyed');
  assert.deepEqual(worldWhySlots('offline', [P('p2', false), P('p3', true), P('p4', false, false)]), ['p2']);
  assert.deepEqual(worldWhySlots('otherGame', [P('p2', true, false), P('p3', true)]), ['p2']);
  assert.deepEqual(worldWhySlots('link', [P('p2')]), []);
  assert.equal(WORLD_WHY.length, new Set(WORLD_WHY).size);
});

test('why a ROM has no table: another language by its game code, a hack, Gen 5, else the game', () => {
  const known = worldCodes(addresses);
  for (const c of ['CPU', 'IPK', 'IPG', 'APA', 'ADA', 'BPE', 'BPR', 'AXV']) assert.ok(known.includes(c), c);
  const nds = (code) => tableWhy({ system: 'nds', entry: findEntry(addresses, { platform: 'nds', code }), code, known });
  assert.equal(nds('CPUF'), 'language', 'French Platinum (found by its family, searched for)');
  assert.equal(nds('APAD'), 'language', 'German Pearl');
  assert.equal(nds('IRBO'), 'gen5', 'Black');
  const gba = (code) => tableWhy({ system: 'gba', entry: findEntry(addresses, { platform: 'gba', code }), code, known });
  assert.equal(gba('BPEF'), 'language', 'French Emerald');
  assert.equal(gba('ZZZE'), 'game');
  assert.equal(tableWhy({ system: 'gba', entry: { gen: 3, hack: 'unbound' }, code: 'BPRE', known }), 'hack');
  assert.equal(tableWhy({ system: 'nds', hack: true, code: 'CPUE', known }), 'hack');
  assert.equal(tableWhy({ system: 'gb', entry: null, code: '', known }), 'game');
});

test('Diamond and Pearl join the dppt family: a Pearl, a Diamond and a Platinum player see each other; HGSS doesn’t', () => {
  const g = (id, code) => ({ id, root: id, gen: 4, system: 'nds', hack: null, code, quetzal: false });
  assert.equal(worldFamily(g('pokemon-pearl')), 'dppt');
  assert.equal(worldFamily(g('pokemon-diamond')), 'dppt');
  assert.equal(worldFamily({ id: 'pokemon-pearl-de', root: 'pokemon-pearl' }), 'dppt', 'by the game it is a variant of');
  assert.equal(worldFamily(null), null);
  assert.equal(linkWith(g('pokemon-pearl', 'APAE'), g('pokemon-diamond', 'ADAE')).world, true);
  assert.equal(linkWith(g('pokemon-pearl', 'APAE'), g('pokemon-platinum', 'CPUE')).world, true);
  assert.equal(linkWith(g('pokemon-pearl', 'APAE'), g('pokemon-heartgold', 'IPKE')).world, false);
  assert.equal(linkWith(g('pokemon-pearl', 'APAD'), g('pokemon-platinum', 'CPUE')).worldWhy, 'language');
});

test('the play view: the switch is there in every run with partners, greyed with the reason; nothing left out silently', () => {
  const play = src('web/views/play.mjs');
  assert.match(play, /const worldShow = isRun && !solo && !!link && others\.length > 0;/);
  assert.match(play, /\$\{worldShow && html`<\$\{WorldToggle\}/, 'the switch shows with partners, supported or not');
  assert.doesNotMatch(play, /worldOk && worldSupported && html`<\$\{WorldToggle\}/, 'no longer only when supported');
  assert.match(play, /worldWhy\(\{ system: target\.system, gen: gameGen, page: worldOk \? worldPage : null, linkBusy: worldLinkBusy, partners: worldPartners \}\)/);
  assert.match(play, /enabled: worldOn && !worldLinkBusy/, 'nobody drawn while a trade or battle runs');
  const sw = src('web/lib/sharedworld.mjs');
  assert.match(sw, /disabled=\$\{off\}/);
  assert.match(sw, /type === 'emu-world-status'/, 'the page’s self-check reaches the switch');
  // the overlays say why they have no table, and report the self-check
  assert.match(src('web/lib/worldds.mjs'), /none\(\{ why: 'browser' \}\)/);
  assert.match(src('web/lib/worldoverlay.mjs'), /status: \(\) => \(st \?/);
  // the wager, the cheats and the raids: said, not left out
  assert.equal(wagerWhy('pokemon-emerald'), null);
  assert.equal(wagerWhy('pokemon-platinum-de'), 'language');
  assert.equal(wagerWhy('pokemon-x'), 'game');
  assert.match(src('web/views/linkplay.mjs'), /linkplay\.wagerGame/);
  assert.match(play, /cheat\.whyHack/);
  assert.match(src('web/views/raid.mjs'), /raid\.whyOff/);
});

test('every reason has its words in all five languages', () => {
  const keys = ['world.whyCtr', 'world.whyGen5', 'world.whyGame', 'world.whyLanguage', 'world.whyHack', 'world.whyBrowser', 'world.whySprites', 'world.whyUnsafe',
    'world.whyLink', 'world.whyOtherGame', 'world.whyOtherGames', 'world.whyOffline', 'world.whyOfflineAll', 'world.checking', 'linkplay.wagerGame', 'cheat.whyHack',
    'cheat.whyLanguage', 'raid.whyOff'];
  for (const lang of ['en', 'de', 'fr', 'es', 'it']) {
    const d = JSON.parse(src(`web/i18n/${lang}.json`));
    for (const k of keys) assert.ok(typeof d[k] === 'string' && d[k].length > 3, `${lang} ${k}`);
    for (const k of ['world.whyOtherGame', 'world.whyOffline']) assert.match(d[k], /\{name\}/, `${lang} ${k}`);
    assert.equal(d['world.needsEnglish'], undefined, `${lang}: the old line is gone`);
  }
});
