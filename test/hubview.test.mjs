// Community section: the pure helpers behind the views (web/lib/hubview.mjs) – reactions, message grouping, who may
// write, lobby seats and times, the setup step and route parameters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  toggleReaction, shownReactions, durationText, tzLabel, messageRows, sortChannels, unreadChannels, writeBlock, seatsOf,
  reliabilityText, whenText, isTonight, endsIn, canShare, setupStep, rulesUrl, termsUrl, legalLinks, tabOf, jsonParam, byNewest,
  TABS, SHOWN_TABS, shownTab, under13Until, lockUnder13, UNDER13_KEY, UNDER13_LOCK_MS, youngJoinNote, lobbyOnDiscord, HELP_LINKS,
} from '../web/lib/hubview.mjs';
import { cleanLobby } from '../server/lib/accounts/hub-clean.mjs';

test('a reaction toggles on and off, never below zero, unknown ones are ignored', () => {
  const on = toggleReaction({ gg: 2 }, [], 'gg');
  assert.deepEqual(on, { reactions: { gg: 3 }, my_reactions: ['gg'] });
  const off = toggleReaction(on.reactions, on.my_reactions, 'gg');
  assert.deepEqual(off, { reactions: { gg: 2 }, my_reactions: [] });
  assert.deepEqual(toggleReaction({ f: 0 }, ['f'], 'f').reactions.f, 0);
  assert.deepEqual(toggleReaction({ gg: 1 }, [], 'poop'), { reactions: { gg: 1 }, my_reactions: [] });
  assert.deepEqual(shownReactions({ heart: 1, gg: 0, f: 2 }, ['wow']), ['f', 'heart', 'wow']);
});

test('durations and time zones read like people write them', () => {
  assert.equal(durationText(40), '40 min');
  assert.equal(durationText(120), '2 h');
  assert.equal(durationText(2472), '41 h 12 min');
  assert.equal(durationText(-5), '0 min');
  assert.equal(tzLabel(0), 'UTC');
  assert.equal(tzLabel(60), 'UTC+1');
  assert.equal(tzLabel(-330), 'UTC−5:30');
});

test('messages group by author within 5 minutes, with a divider per day', () => {
  const now = new Date('2026-12-03T20:00:00');
  const a = { author: { kind: 'app', user: { id: 'u1', name: 'Mika' } } };
  const b = { author: { kind: 'discord', name: 'Rin' } };
  const rows = messageRows([
    { id: '1', at: '2026-12-02T21:00:00', ...a },
    { id: '2', at: '2026-12-03T18:00:00', ...a },
    { id: '3', at: '2026-12-03T18:03:00', ...a },
    { id: '4', at: '2026-12-03T18:20:00', ...a },
    { id: '5', at: '2026-12-03T18:21:00', ...b },
    { id: '6', at: '2026-12-03T18:22:00', ...b, state: 'removed' },
    { id: '7', at: '2026-12-03T18:23:00', ...b, reply_to: { id: '5' } },
  ], now);
  assert.deepEqual(rows.map((r) => (r.day ? `[${r.day}]` : `${r.msg.id}${r.cont ? '+' : ''}`)), ['[Yesterday]', '1', '[Today]', '2', '3+', '4', '5', '6', '7']);
});

test('channels: fixed order, unread count skips lfg', () => {
  const list = [{ key: 'lfg', name: 'lfg', kind: 'lfg', unread: 9 }, { key: 'zzz', name: 'zzz', unread: 1 }, { key: 'help', name: 'help', unread: 0 }, { key: 'general', name: 'general', unread: 3 }];
  assert.deepEqual(sortChannels(list).map((c) => c.key), ['general', 'help', 'lfg', 'zzz']);
  assert.equal(unreadChannels(list), 2);
});

test('who may write: lfg has no chat, a down bridge is read-only, then the server’s reason', () => {
  assert.equal(writeBlock({ channel: { kind: 'lfg' } }), 'lfg');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, bridge: 'down' }), 'bridge');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { code: 'hub_setup_required' } }), 'setup');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { code: 'hub_muted' } }), 'muted');
  // banned on the souldew Discord server (the ban applies in the hub): its own line, never "a moderator paused …"
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { code: 'discord_banned' } }), 'banned');
  assert.equal(writeBlock({ channel: { kind: 'forum' }, posting: { code: 'discord_banned' } }), 'banned');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { code: 'discord_required' } }), 'discord');
  assert.equal(writeBlock({ channel: { kind: 'chat' }, posting: { ok: true } }), null);
});

test('lobby seats stay within 2–4 and the host always counts', () => {
  assert.deepEqual(seatsOf({ seats: 3, taken: 1 }), { seats: 3, taken: 1, free: 2 });
  assert.deepEqual(seatsOf({ seats: 9, taken: 0 }), { seats: 4, taken: 1, free: 3 });
  assert.deepEqual(seatsOf({ seats: 2, taken: 5 }), { seats: 2, taken: 2, free: 0 });
  assert.equal(reliabilityText(null), null);
  assert.equal(reliabilityText({ total: 0, finished: 0 }), null);
  assert.equal(reliabilityText({ total: 11, finished: 9 }), '9 of 11 finished');
});

test('when a lobby plays', () => {
  const now = new Date('2026-12-03T15:00:00');
  const at = (h, d = 3) => new Date(2026, 11, d, h, 0).toISOString();
  assert.match(whenText({ start_at: at(19) }, now), /^Tonight /);
  assert.match(whenText({ start_at: at(11) }, now), /^Today /);
  assert.match(whenText({ start_at: at(19, 4), repeat_days: [2, 4] }, now), /^Tomorrow .* · then Tue & Thu$/);
  assert.equal(whenText({ repeat_days: [6] }, now), 'Sat');
  assert.equal(whenText({}, now), 'Whenever fits');
  assert.equal(isTonight(at(23), now), true);
  assert.equal(isTonight(new Date(2026, 11, 4, 3, 30).toISOString(), now), true);
  assert.equal(isTonight(new Date(2026, 11, 4, 12).toISOString(), now), false);
});

test('time left until the weekly challenge ends', () => {
  const now = Date.parse('2026-12-03T12:00:00Z');
  assert.equal(endsIn('2026-12-07T18:30:00Z', now), '4 d 6 h');
  assert.equal(endsIn('2026-12-03T17:20:00Z', now), '5 h 20 min');
  assert.equal(endsIn('2026-12-03T12:30:00Z', now), '30 min');
  assert.equal(endsIn('2026-12-03T12:03:00Z', now), 'a few minutes');
  assert.equal(endsIn('2026-12-03T11:00:00Z', now), '');
  assert.equal(endsIn('nonsense', now), '');
});

test('setup, sharing and the rules page', () => {
  assert.equal(setupStep(null), 'age');
  assert.equal(setupStep({ age_band: '13_15' }), 'rules');
  assert.equal(setupStep({ age_band: '16_plus', rules_accepted: true }), null);
  assert.equal(canShare('13_15', 'public'), false);
  assert.equal(canShare('13_15', 'friends'), true);
  assert.equal(canShare('16_plus', 'public'), true);
  // Z2: the pages that exist (the old community-rules / gemeinschaftsregeln links were 404s)
  assert.equal(rulesUrl('de'), 'https://souldew.app/de/hub-rules.html');
  assert.equal(rulesUrl('fr'), 'https://souldew.app/hub-rules.html');
  assert.equal(termsUrl('de'), 'https://souldew.app/de/nutzungsbedingungen.html');
  assert.equal(termsUrl('en'), 'https://souldew.app/terms.html');
  assert.deepEqual(Object.keys(legalLinks('en')), ['imprint', 'privacy', 'terms', 'rules', 'notice']);
  assert.equal(legalLinks('de').notice, 'https://souldew.app/de/hub-rules.html#notice');
  // every linked page is in the website folder (no 404 on release)
  for (const lang of ['en', 'de']) {
    for (const u of Object.values(legalLinks(lang))) {
      const file = new URL(`../site/${new URL(u).pathname.replace(/^\//, '')}`, import.meta.url);
      assert.ok(existsSync(file), u);
    }
  }
});

test('route parameters: tabs and the JSON prefill FindPartner hands over', () => {
  assert.equal(tabOf('players'), 'players');
  assert.equal(tabOf('nope'), 'home');
  // the bar (hub-v2): five tabs, the feed folded into Home – still routable, and it lights Home
  assert.deepEqual(SHOWN_TABS, ['home', 'players', 'channels', 'templates', 'hof']);
  assert.ok(SHOWN_TABS.every((x) => TABS.includes(x)));
  assert.equal(tabOf('feed'), 'feed');
  assert.equal(shownTab('feed'), 'home');
  assert.equal(shownTab('hof'), 'hof');
  assert.equal(shownTab(tabOf('nope')), 'home');
  assert.deepEqual(jsonParam('{"game_id":"pokemon-emerald","mode":"soullink"}'), { game_id: 'pokemon-emerald', mode: 'soullink' });
  assert.deepEqual(jsonParam({ a: 1 }), { a: 1 });
  assert.equal(jsonParam('[1,2]'), null);
  assert.equal(jsonParam('{broken'), null);
  assert.equal(jsonParam('1'), null);
  assert.deepEqual(byNewest([{ id: 'a', ended_at: '2026-01-01' }, { id: 'b', ended_at: '2026-03-01' }]).map((r) => r.id), ['b', 'a']);
});

/** A localStorage stand-in. */
function memStore(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test('"Under 13" (S13): this computer keeps only the time, for 24 hours – then the age question is back; a time in the future never stretches it', () => {
  const now = Date.UTC(2026, 11, 4, 12);
  const st = memStore();
  assert.equal(under13Until(st, now), null, 'nothing picked: no lock');
  lockUnder13(st, now);
  assert.deepEqual([...st.m.keys()], [UNDER13_KEY], 'one key, nothing else');
  assert.equal(st.m.get(UNDER13_KEY), String(now), 'only the time');
  assert.equal(under13Until(st, now + 3600_000), now + UNDER13_LOCK_MS, 'an hour later: still closed');
  assert.equal(under13Until(st, now + UNDER13_LOCK_MS - 1), now + UNDER13_LOCK_MS);
  assert.equal(under13Until(st, now + UNDER13_LOCK_MS), null, 'after 24 hours: open again');
  assert.equal(st.m.size, 0, 'and the expired note is tidied away');
  // an edited value or a clock set back: counted from now, never longer than 24 hours
  const ahead = memStore({ [UNDER13_KEY]: String(now + 30 * 86400_000) });
  assert.equal(under13Until(ahead, now), now + UNDER13_LOCK_MS);
  for (const junk of ['', 'abc', '-5', '0']) assert.equal(under13Until(memStore({ [UNDER13_KEY]: junk }), now), null, `junk ${JSON.stringify(junk)}`);
  // no storage (private mode) or one that throws: no lock, no crash
  assert.equal(under13Until(null, now), null);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); }, removeItem() {} };
  assert.doesNotThrow(() => lockUnder13(broken, now));
  assert.equal(under13Until(broken, now), null);
});

test('lobbies and 13–15 (S10): the note before joining, and what the service says about Discord – absent means nothing is claimed', () => {
  const open = { id: 'l1', source: 'app', state: 'open', mine: false, joined: false };
  assert.deepEqual(youngJoinNote('13_15', open), { discord: false, notOnDiscord: false });
  assert.deepEqual(youngJoinNote('13_15', { ...open, discord_mirror: false }), { discord: false, notOnDiscord: true });
  assert.deepEqual(youngJoinNote('13_15', { ...open, discord_mirror: true }), { discord: false, notOnDiscord: false });
  assert.deepEqual(youngJoinNote('13_15', { ...open, source: 'discord', state: 'open' }), { discord: true, notOnDiscord: false });
  assert.equal(youngJoinNote('16_plus', open), null, 'only for 13–15');
  assert.equal(youngJoinNote(null, open), null);
  assert.equal(youngJoinNote('13_15', { ...open, mine: true }), null, 'not on one’s own lobby');
  assert.equal(youngJoinNote('13_15', { ...open, joined: true }), null, 'not once in');
  assert.equal(youngJoinNote('13_15', { ...open, state: 'full' }), null, 'nothing to join');
  assert.equal(youngJoinNote('13_15', null), null);
  assert.equal(lobbyOnDiscord({ discord_mirror: false }), false);
  assert.equal(lobbyOnDiscord({ discord_mirror: true }), true);
  assert.equal(lobbyOnDiscord({}), null);
  assert.equal(lobbyOnDiscord({ discord_mirror: 'no' }), null);
  // the local server passes the service's flag on (discordMirror or discord_mirror), null when it doesn't say
  const base = { id: 'lob_1', title: 'Emerald tonight', host: null, host_name: 'Ash' };
  assert.equal(cleanLobby({ ...base, discordMirror: false }).discord_mirror, false);
  assert.equal(cleanLobby({ ...base, discord_mirror: true }).discord_mirror, true);
  assert.equal(cleanLobby(base).discord_mirror, null);
  assert.equal(cleanLobby({ ...base, discordMirror: 'false' }).discord_mirror, null, 'only a real boolean');
});

test('help outside souldew (S2): the report dialog’s offers are https links to the four services the hub rules name', () => {
  assert.deepEqual(HELP_LINKS.map((h) => h.id), ['nummergegenkummer', 'juuuport', 'jugendschutz', 'beschwerdestelle']);
  for (const h of HELP_LINKS) assert.match(h.url, /^https:\/\/www\.[a-z-]+\.(de|net)\/$/, h.id);
  assert.match(HELP_LINKS[0].name, /116 111/);
  const dialog = readFileSync(new URL('../web/views/community/parts.mjs', import.meta.url), 'utf8');
  assert.match(dialog.slice(dialog.indexOf('export function ReportDialog')), /^[^]*?HELP_LINKS\.map[^]*?\/\/ ---- comments/, 'the report dialog shows them');
  for (const page of ['site/hub-rules.html', 'site/de/hub-rules.html']) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
    for (const h of HELP_LINKS.slice(1)) assert.ok(html.includes(h.url), `${page} links ${h.url}`);
    assert.match(html, /116 111/, `${page} names Nummer gegen Kummer`);
  }
});

test('a Discord ban reads as such in every language: the hub error and the channel line (403 discord_banned)', async () => {
  const { registerHooks } = await import('node:module');
  const ROOT = new URL('../', import.meta.url);
  registerHooks({ resolve: (spec, ctx, next) => (spec === '/vendor/htm-preact.mjs' ? next(new URL('node_modules/htm/preact/standalone.module.js', ROOT).href, ctx) : next(spec, ctx)) });
  const { hubErrorText, hubTrouble } = await import('../web/lib/hubapi.mjs');
  const e = { status: 403, code: 'acct', vars: { code: 'discord_banned' } };
  assert.match(hubErrorText(e), /banned from the souldew Discord server/);
  assert.match(hubErrorText(e), /support@souldew\.app/);
  assert.doesNotMatch(hubErrorText(e), /try again|moderator paused/i, 'a ban has no end – no countdown');
  assert.equal(hubTrouble(e), 'error', 'the view stays usable (reading works)');
  const src = readFileSync(new URL('../web/views/community/channels.mjs', import.meta.url), 'utf8');
  assert.equal((src.match(/t\('hub\.chn\.banned'/g) || []).length, 2, 'chat room and forum both show it');
  for (const lang of ['en', 'de', 'fr', 'es', 'it']) {
    const dict = JSON.parse(readFileSync(new URL(`../web/i18n/${lang}.json`, import.meta.url), 'utf8'));
    for (const key of ['hub.err.banned', 'hub.chn.banned']) {
      assert.ok(dict[key] && /souldew/.test(dict[key]), `${lang} ${key}`);
      assert.ok(!/\{n\}|\{when\}/.test(dict[key]), `${lang} ${key}: no time in a ban`);
    }
    assert.match(dict['hub.err.banned'], /support@souldew\.app/, lang);
  }
});
