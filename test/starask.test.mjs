// The one-time "Enjoying souldew? Star it on GitHub" question (shared/starask.mjs, web/views/starask.mjs): never for a
// brand-new install (3 different days + a catch in a run), once means once, never on top of anything (welcome tour,
// "What's new", the license joke, an update, another dialog, a game, a link session) and only on the library screen; the
// state in config.json is checked by the server and "done" can't be undone; it opens the repository and nothing else,
// and sends nothing about the answer; Help keeps a quiet button; the texts in every language.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { STAR_ASK, STAR_ASK_EVENT, cleanStarAsk, localDay, countStarDay, hasCatch, starAskDue, quietLaunch, mayAskStar, updateCardShown, linkSessionActive, starAskDonePatch } from '../shared/starask.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime(); // local time, like the player's clock
const caught = [{ id: 'a', summary: { caught: 0 } }, { id: 'b', summary: { caught: 2 } }];

test('starask: the stored state is cleaned – junk is a fresh start, done stays done', () => {
  assert.deepEqual(cleanStarAsk(undefined), { days: 0, lastDay: null, done: false });
  for (const junk of [null, 'x', 7, [], { days: -1 }, { days: 1.5 }, { days: '3' }, { lastDay: '5.12.2026' }, { done: 'yes' }]) {
    const c = cleanStarAsk(junk);
    assert.ok(Number.isInteger(c.days) && c.days >= 0, JSON.stringify(junk));
    assert.equal(c.done, false, JSON.stringify(junk));
  }
  assert.equal(cleanStarAsk({ lastDay: '<script>' }).lastDay, null);
  assert.equal(cleanStarAsk({ days: 1e9 }).days, 100000);
  assert.deepEqual(cleanStarAsk({ days: 4, lastDay: '2026-12-05', done: true, extra: 1 }), { days: 4, lastDay: '2026-12-05', done: true });
});

test('starask: days are counted once per calendar day – the same day, or a clock gone backwards, adds nothing', () => {
  assert.equal(localDay(at(2026, 12, 5, 0)), '2026-12-05');
  assert.equal(localDay(at(2026, 12, 5, 23)), '2026-12-05');
  let s = countStarDay(undefined, at(2026, 12, 5, 9));
  assert.deepEqual(s, { days: 1, lastDay: '2026-12-05', done: false }, 'the day of the install is the first');
  s = countStarDay(s, at(2026, 12, 5, 22));
  assert.equal(s.days, 1, 'a second launch on the same day');
  s = countStarDay(s, at(2026, 12, 6, 1));
  assert.equal(s.days, 2, 'after midnight: a new day');
  const back = countStarDay(s, at(2026, 11, 20));
  assert.deepEqual(back, s, 'a clock set back counts nothing');
  s = countStarDay(s, at(2027, 1, 10));
  assert.equal(s.days, 3, 'a long break is still just one more day');
  assert.equal(countStarDay({ ...s, done: true }, at(2027, 1, 11)).done, true);
});

test('starask: only after real use – onboarded, 3 different days and a catch in a run', () => {
  const state = { days: 3, lastDay: '2026-12-05', done: false };
  assert.equal(STAR_ASK.MIN_DAYS, 3);
  assert.equal(starAskDue({ state, runs: caught, onboarded: true }), true);
  assert.equal(starAskDue({ state: { ...state, days: 2 }, runs: caught, onboarded: true }), false, 'two days is still new');
  assert.equal(starAskDue({ state, runs: [], onboarded: true }), false, 'no run');
  assert.equal(starAskDue({ state, runs: [{ summary: { caught: 0 } }], onboarded: true }), false, 'a run without a catch');
  assert.equal(starAskDue({ state, runs: caught, onboarded: false }), false, 'the welcome tour isn\'t finished');
  assert.equal(starAskDue({ state: { ...state, done: true }, runs: caught, onboarded: true }), false, 'once means once');
  assert.equal(starAskDue({ state: undefined, runs: caught, onboarded: true }), false);
  assert.equal(starAskDue(), false);
  assert.equal(hasCatch(null), false);
  assert.equal(hasCatch([{}, { summary: null }, { summary: { caught: 'x' } }]), false);
  assert.equal(hasCatch([{ summary: { caught: 1 } }]), true);
});

test('starask: never on the launch of the welcome tour, "What\'s new", the license joke, an update or another dialog', () => {
  assert.equal(quietLaunch(), true);
  for (const k of ['tour', 'whatsNew', 'nag', 'updated', 'otherDialog']) assert.equal(quietLaunch({ [k]: true }), false, k);
});

test('starask: only on the library screen, never over a game, a link session, an update card or a dialog', () => {
  const ok = { due: true, quiet: true, route: 'library' };
  assert.equal(mayAskStar(ok), true);
  assert.equal(mayAskStar(), false);
  assert.equal(mayAskStar({ ...ok, due: false }), false);
  assert.equal(mayAskStar({ ...ok, quiet: false }), false);
  for (const route of ['play', 'soullink', 'nuzlocke', 'settings', 'community', 'link', '']) assert.equal(mayAskStar({ ...ok, route }), false, route);
  for (const k of ['boot', 'onboarding', 'playing', 'linkActive', 'updateCard', 'dialogOpen']) assert.equal(mayAskStar({ ...ok, [k]: true }), false, k);
  // what counts as an update card and as a link session
  assert.equal(updateCardShown(null), false);
  assert.equal(updateCardShown({ phase: 'uptodate', update: null }), false);
  assert.equal(updateCardShown({ phase: 'uptodate', update: { version: '3.2.2' } }), false);
  for (const phase of ['available', 'downloading', 'installing', 'ready', 'manual', 'error']) assert.equal(updateCardShown({ phase, update: { version: '3.2.2' } }), true, phase);
  assert.equal(updateCardShown({ checkError: { code: 'BAD_SIGNATURE' } }), true);
  assert.equal(linkSessionActive(), false);
  assert.equal(linkSessionActive({ linkPlay: { phase: 'idle' } }), false);
  assert.equal(linkSessionActive({ linkPlay: { phase: 'ended' } }), false);
  assert.equal(linkSessionActive({ linkPlay: { phase: 'trading' } }), true);
  assert.equal(linkSessionActive({ linkPlay: { phase: 'rejoinable' } }), true);
  assert.equal(linkSessionActive({ partnerOnline: true }), true);
});

test('starask: shown once → done, whatever the answer – the only thing the page sends', () => {
  assert.deepEqual(starAskDonePatch({ days: 5, lastDay: '2026-12-09' }), { starAsk: { days: 5, lastDay: '2026-12-09', done: true } });
  assert.deepEqual(starAskDonePatch(null), { starAsk: { days: 0, lastDay: null, done: true } });
  const view = read('web/views/starask.mjs');
  assert.doesNotMatch(view, /\bapi\.|fetch\(|sendBeacon|navigator\.|track|analytics/i, 'no telemetry of the answer');
  // Star, Maybe later, ×, Esc and the backdrop all go through onClose – the page marked it done before it opened
  assert.match(view, /openStarPage\(\);\s*onClose\?\.\(\);/);
  assert.match(view, /<\$\{Modal\} open=\$\{open\} onClose=\$\{onClose\}/);
  const app = read('web/app.mjs');
  assert.match(app, /starDone\.current = true;\s*api\.post\('\/api\/config', starAskDonePatch\(starLaunch\.current\.state\)\)/);
  assert.match(app, /sessionStorage\.getItem\('sl-starask-counted'\)/, 'a reload of the window is not another launch');
  assert.match(app, /addEventListener\(STAR_ASK_EVENT, open\)/);
  // another dialog on this launch is noticed as it opens (an unmounted dialog never fires "close")
  assert.match(app, /new MutationObserver\([\s\S]*?m\.target\.tagName === 'DIALOG' && m\.target\.open && !m\.target\.classList\.contains\('star-ask'\)\) starOther\.current = true/);
  assert.match(app, /attributeFilter: \['open'\]/);
  assert.equal(STAR_ASK_EVENT, 'souldew:starask');
});

test('starask: it opens the repository and nothing else, through the safe external-link path', async () => {
  const { LINKS } = await import('../shared/links.mjs');
  assert.equal(LINKS.github, 'https://github.com/souldewapp/souldew');
  const view = read('web/views/starask.mjs');
  assert.match(view, /export const STAR_URL = LINKS\.github;/);
  assert.match(view, /export const openStarPage = \(\) => openExternal\(STAR_URL\);/);
  assert.doesNotMatch(view, /https?:\/\//, 'no other address in the dialog');
  const { safeExternalUrl } = await import('../electron/guards.mjs');
  assert.equal(safeExternalUrl(LINKS.github), LINKS.github);
  // Help: a quiet, permanent button
  assert.match(read('web/views/guide.mjs'), /onClick=\$\{openStarPage\}[^>]*>.*t\('star\.help', 'Star souldew on GitHub'\)/);
});

test('starask: the server keeps the state checked – done can\'t be undone by the page', async () => {
  const DATA = mkdtempSync(join(tmpdir(), 'sls-starask-'));
  process.env.SLS_DATA_DIR = DATA;
  const { startServer } = await import('../server/app.mjs');
  const { server, url } = await startServer({ port: 0, background: false });
  const headers = { 'content-type': 'application/json', 'x-soullink': '1' };
  const post = (body) => fetch(`${url}/api/config`, { method: 'POST', headers, body: JSON.stringify(body) }).then((r) => r.json());
  const status = () => fetch(`${url}/api/status`, { headers }).then((r) => r.json());
  try {
    assert.deepEqual((await status()).config.starAsk, { days: 0, lastDay: null, done: false });
    assert.deepEqual((await post({ starAsk: { days: 2, lastDay: '2026-12-05', junk: '<x>' } })).starAsk, { days: 2, lastDay: '2026-12-05', done: false });
    assert.deepEqual((await post({ starAsk: 'nope' })).starAsk, { days: 0, lastDay: null, done: false });
    assert.equal((await post({ starAsk: { days: 3, lastDay: '2026-12-07', done: true } })).starAsk.done, true);
    assert.equal((await post({ starAsk: { days: 4, lastDay: '2026-12-08', done: false } })).starAsk.done, true, 'once asked, always asked');
    const c = JSON.parse(readFileSync(join(DATA, 'config.json'), 'utf8'));
    assert.deepEqual(c.starAsk, { days: 4, lastDay: '2026-12-08', done: true });
    assert.deepEqual((await status()).config.starAsk, { days: 4, lastDay: '2026-12-08', done: true });
  } finally {
    server.closeAllConnections();
    server.close();
    rmSync(DATA, { recursive: true, force: true });
  }
});

test('starask: the texts in every language, with souldew\'s name as is', () => {
  const keys = ['star.title', 'star.text', 'star.go', 'star.later', 'star.help', 'star.helpHint'];
  const en = JSON.parse(read('web/i18n/en.json'));
  assert.equal(en['star.title'], 'Enjoying souldew?');
  assert.equal(en['star.go'], 'Star on GitHub');
  for (const lang of ['de', 'fr', 'es', 'it']) {
    const tr = JSON.parse(read(`web/i18n/${lang}.json`));
    for (const k of keys) {
      assert.ok(tr[k], `${lang}: ${k}`);
      assert.notEqual(tr[k], en[k], `${lang}: ${k} is translated`);
    }
    assert.match(tr['star.text'], /souldew/);
    assert.match(tr['star.text'], /GitHub/);
  }
});
