// The Community Hub through the local server (server/lib/accounts/hub*.mjs) against a fake of the accounts service
// (test/fixtures/fakeaccounts.mjs + fakehub.mjs – never the real one): signed out nothing is asked, answers are rebuilt
// (no foreign links, file names, out-of-range numbers or unknown fields reach the page), bodies are checked before they
// leave, hub reports go out with their target, and "My templates" work signed out and move to the account once.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const DATA = mkdtempSync(join(tmpdir(), 'souldew-hub-'));
process.env.SLS_DATA_DIR = DATA;
const { startFakeAccounts } = await import('./fixtures/fakeaccounts.mjs');
const { attachFakeHub } = await import('./fixtures/fakehub.mjs');
const fake = await startFakeAccounts();
const hub = attachFakeHub(fake);
process.env.SLS_ACCOUNTS_URL = fake.base;
process.env.SLS_ACCOUNTS_DEV_ENT_KEY = fake.ent.publicKey;
const { startServer } = await import('../server/app.mjs');
const { clientKey } = await import('../server/lib/accounts/hub-templates.mjs');

const robin = fake.addUser({ handle: 'robin', display_name: 'Robin' });
const kim = fake.addUser({ handle: 'kimchi', display_name: 'Kim' });
fake.befriend(robin.id, kim.id);

const servers = [];
async function app() {
  const { server, port } = await startServer({ port: 0, background: false });
  servers.push(server);
  const base = `http://127.0.0.1:${port}`;
  const call = async (method, p, body) => {
    const r = await fetch(base + p, { method, headers: { 'x-soullink': '1', 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {}
    return { status: r.status, body: data, text };
  };
  const a = {
    get: (p) => call('GET', p), post: (p, b = {}) => call('POST', p, b), patch: (p, b) => call('PATCH', p, b), put: (p, b) => call('PUT', p, b), del: (p, b) => call('DELETE', p, b),
    async signIn(user) {
      const { body } = await a.post('/api/account/login');
      fake.nextLogin = user.id;
      await fake.browse(body.url);
    },
  };
  return a;
}
const quiet = async (fn) => {
  const { error, warn } = console;
  console.error = () => {};
  console.warn = () => {};
  try {
    return await fn();
  } finally {
    console.error = error;
    console.warn = warn;
  }
};

after(async () => {
  for (const s of servers) s.close();
  await fake.close();
  rmSync(DATA, { recursive: true, force: true });
});

const tpl = (name, keys = { dupes: 'both', levelCaps: true }) => ({ name, mode: 'soullink', keys, modes: [], app_version: '3.0.3' });

test('signed out: the hub asks nothing, the templates stay on this computer', async () => {
  const a = await app();
  const mark = fake.log.length;
  for (const p of ['/api/account/hub/me', '/api/account/hub/feed', '/api/account/hub/lobbies', '/api/account/hub/challenge', `/api/account/hub/users/${robin.id}/runs`]) {
    const r = await quiet(() => a.get(p));
    assert.deepEqual([r.status, r.body.code], [401, 'acctSignedOut'], p);
  }
  assert.deepEqual((await quiet(() => a.get('/api/account/hub/templates?scope=popular'))).body.code, 'acctSignedOut', 'browsing others needs the account');
  const made = await a.post('/api/account/hub/templates', tpl('Classic duo'));
  assert.equal(made.status, 200);
  assert.match(made.body.template.id, /^l-[a-f0-9]{12}$/);
  assert.equal(made.body.template.visibility, 'private');
  assert.equal(made.body.template.local, true);
  const id = made.body.template.id;
  // rename, change the rules (a new version), duplicate, list
  assert.equal((await a.patch(`/api/account/hub/templates/${id}`, { name: 'Classic duo v2' })).body.template.version, 1);
  assert.equal((await a.patch(`/api/account/hub/templates/${id}`, { keys: { dupes: 'off' } })).body.template.version, 2);
  const dup = (await a.post(`/api/account/hub/templates/${id}/duplicate`, { name: 'Copy' })).body.template;
  assert.equal(dup.name, 'Copy');
  assert.deepEqual(dup.keys, { dupes: 'off' });
  const list = (await a.get('/api/account/hub/templates')).body;
  assert.equal(list.local, true);
  assert.match(list.app_version, /^\d+\.\d+\.\d+$/, 'the page applies templates by this app’s version');
  assert.equal(made.body.template.app_version, list.app_version, 'a new template is marked with it');
  assert.deepEqual(list.templates.map((t) => t.name).sort(), ['Classic duo v2', 'Copy']);
  // sharing needs the account
  assert.equal((await quiet(() => a.patch(`/api/account/hub/templates/${id}`, { visibility: 'public' }))).status, 401);
  // a body the service would refuse is refused here
  const bad = await quiet(() => a.post('/api/account/hub/templates', { ...tpl('x'), keys: { 'bad key': true } }));
  assert.deepEqual([bad.status, bad.body.vars?.field], [400, 'keys']);
  assert.equal((await quiet(() => a.post('/api/account/hub/templates', { ...tpl(''), name: '   ' }))).body.vars?.field, 'name');
  await a.del(`/api/account/hub/templates/${dup.id}`);
  assert.equal((await a.get('/api/account/hub/templates')).body.templates.length, 1);
  assert.equal(fake.log.length, mark, 'not a single request to the accounts service');
  assert.ok(existsSync(join(DATA, 'hub-templates.json')));
  assert.doesNotMatch(readFileSync(join(DATA, 'hub-templates.json'), 'utf8'), /robin|token/i);
});

test('signed in: the local templates go up once (client_key), then the account holds them', async () => {
  const a = await app();
  await a.signIn(robin);
  hub.setup(robin);
  const list = (await a.get('/api/account/hub/templates')).body;
  assert.equal(list.local, false);
  const posts = hub.log.filter((l) => l.method === 'POST' && l.path === '/v1/hub/templates');
  assert.equal(posts.length, 1);
  assert.match(posts[0].body.client_key, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(posts[0].body.visibility, 'private');
  assert.deepEqual(list.templates.map((t) => t.name), ['Classic duo v2']);
  assert.ok(!list.templates[0].local, 'now the account’s');
  // the second look doesn't upload again; the file keeps no local one any more
  await a.get('/api/account/hub/templates');
  assert.equal(hub.log.filter((l) => l.method === 'POST' && l.path === '/v1/hub/templates').length, 1);
  assert.deepEqual(JSON.parse(readFileSync(join(DATA, 'hub-templates.json'), 'utf8')).local, []);
  assert.notEqual(clientKey('l-000000000000', robin.id), clientKey('l-000000000000', kim.id), 'a key per account');
  // the account's copy is kept for when the service can't be reached
  fake.offlinePaths.add('/v1/hub/templates');
  const off = (await quiet(() => a.get('/api/account/hub/templates'))).body;
  assert.equal(off.offline, true);
  assert.deepEqual(off.templates.map((t) => t.name), ['Classic duo v2']);
  // made offline: kept here, uploaded with the next look
  const offMade = (await quiet(() => a.post('/api/account/hub/templates', tpl('Made offline')))).body;
  assert.equal(offMade.template.local, true);
  fake.offlinePaths.delete('/v1/hub/templates');
  const back = (await a.get('/api/account/hub/templates')).body;
  assert.deepEqual(back.templates.map((t) => t.name).sort(), ['Classic duo v2', 'Made offline']);
  assert.ok(back.templates.every((t) => !t.local));
  await a.post('/api/account/logout');
});

test('templates of others: save a copy with credit, update it, use it', async () => {
  const a = await app();
  await a.signIn(kim);
  hub.setup(kim);
  const shared = (await a.post('/api/account/hub/templates', { ...tpl('Kim’s hardcore', { dupes: 'both', hardCap: true, levelCaps: true }), visibility: 'public', description: 'Line one\nLine two' })).body.template;
  assert.equal(shared.visibility, 'public');
  assert.equal(shared.description, 'Line one\nLine two');
  await a.post('/api/account/logout');
  await a.signIn(robin);
  const popular = (await a.get('/api/account/hub/templates?scope=popular')).body.templates;
  assert.ok(popular.some((t) => t.id === shared.id && t.author?.name === 'Kim'));
  const copy = (await a.post(`/api/account/hub/templates/${shared.id}/save`)).body.template;
  assert.equal(copy.saved_from.id, shared.id);
  assert.equal(copy.saved_from.author.name, 'Kim');
  assert.equal(copy.visibility, 'private');
  assert.equal((await a.post(`/api/account/hub/templates/${copy.id}/use`)).body.template.id, copy.id);
  assert.equal((await a.post(`/api/account/hub/templates/${copy.id}/update-copy`)).status, 200);
  const q = hub.log.filter((l) => l.path === '/v1/hub/templates' && l.method === 'GET').at(-1);
  await a.get('/api/account/hub/templates?scope=popular&q=hard&game_id=pokemon-emerald&mode=soullink&evil=1');
  const sent = hub.log.filter((l) => l.path === '/v1/hub/templates' && l.method === 'GET').at(-1);
  assert.notEqual(sent, q);
  assert.deepEqual(sent.query, { scope: 'popular', q: 'hard', game_id: 'pokemon-emerald', mode: 'soullink' }, 'only the known filters go out');
  await a.post('/api/account/logout');
});

test('answers are rebuilt: no foreign links, file names, odd numbers or unknown fields reach the page', async () => {
  const a = await app();
  await a.signIn(robin);
  hub.setup(robin, { chronicle: 'friends' });
  hub.runs.push({
    id: 'r_evil', owner: robin.id, client_key: 'x'.repeat(10), name: 'Robin & Kim', game: 'Emerald', game_id: 'pokemon-emerald', system: 'gba', mode: 'soullink', result: 'won',
    ended_at: '2026-11-30T20:00:00Z', duration_min: 99999999, badges: 99, deaths: -3, partner_count: 9,
    team: [{ dex: 9999, nick: 'x' }, { dex: 25, nick: 'Sparky<b>', level: 500, form: '../x', shiny: 'yes' }], graveyard: [{ dex: 1, cause: 'a'.repeat(200) }],
    rules: { template: { id: 't_1', name: 'T', version: 2 }, changed: true, keys: { dupes: 'both', 'bad key': 1, cheats: { x: 1 } }, modes: ['roulette', 'BAD MODE'] },
    secret: 'nope', discord_url: 'javascript:alert(1)', reactions: { gg: 3, evil: 4 }, my_reactions: ['gg', 'evil'],
  });
  const r = (await a.get(`/api/account/hub/users/${robin.id}/runs?mode=nonsense`)).body;
  const run = r.runs.find((x) => x.id === 'r_evil');
  assert.equal(run.duration_min, 0, 'out of range → 0');
  assert.equal(run.badges, 0);
  assert.equal(run.partner_count, 0);
  assert.deepEqual(run.team, [{ dex: 25, nick: 'Sparky<b>', level: null, form: null, shiny: false }]);
  assert.equal(run.graveyard[0].cause.length, 40);
  assert.deepEqual(run.rules.keys, { dupes: 'both' });
  assert.deepEqual(run.rules.modes, ['roulette']);
  assert.deepEqual(run.reactions, { gg: 3, f: 0, heart: 0, wow: 0, laugh: 0 });
  assert.deepEqual(run.my_reactions, ['gg']);
  assert.equal(run.secret, undefined);
  assert.equal(run.owner.name, 'Robin');
  assert.match(run.owner.avatar || '', /^\/api\/account\/avatar\?/, 'avatars through this server');
  assert.equal(hub.log.filter((l) => l.path.endsWith('/runs')).at(-1).query.mode, 'all', 'an unknown filter goes out as its default');
  await a.post('/api/account/logout');
});

test('bodies are checked before they leave; reports carry the hub target', async () => {
  const a = await app();
  await a.signIn(robin);
  const mark = hub.log.length;
  const cases = [
    ['PUT', '/api/account/hub/me', { chronicle: 'everyone' }, 'chronicle'],
    ['PUT', '/api/account/hub/me', { accept_rules: false }, 'accept_rules'],
    ['POST', '/api/account/hub/lobbies', { title: 'Tonight', game: 'Emerald', mode: 'soullink', seats: 7, langs: ['en'], tz_offset: 60, style: 'chill' }, 'seats'],
    ['POST', '/api/account/hub/lobbies', { title: 'Tonight', game: 'Emerald', mode: 'soullink', seats: 2, langs: ['english'], tz_offset: 60, style: 'chill' }, 'langs'],
    ['POST', `/api/account/hub/runs/r_1/comments`, { body: 'a\nb\nc\nd\ne' }, 'body'],
    ['POST', '/api/account/hub/channels/general/messages', { body: '' }, 'body'],
    ['POST', '/api/account/hub/runs', { client_key: 'short', mode: 'soullink', result: 'won', ended_at: '2026-11-30T20:00:00Z' }, 'client_key'],
  ];
  for (const [method, p, body, field] of cases) {
    const r = await quiet(() => (method === 'PUT' ? a.put(p, body) : a.post(p, body)));
    assert.deepEqual([r.status, r.body.vars?.field], [400, field], `${method} ${p} ${field}`);
  }
  // (the heartbeat's own look at the hub settings may come in between)
  assert.deepEqual(hub.log.slice(mark).filter((l) => !(l.method === 'GET' && l.path === '/v1/hub/me')), [], 'none of them reached the service');
  // the settings: a whitelisted body, the answer cleaned
  const me = (await a.put('/api/account/hub/me', { wall: 'public', feed: true, extra: 'x' })).body;
  assert.equal(me.settings.wall, 'public');
  assert.deepEqual(Object.keys(hub.log.filter((l) => l.method === 'PUT' && l.path === '/v1/hub/me').at(-1).body).sort(), ['feed', 'wall']);
  // a lobby: what goes out has the contract's fields only
  const lobby = (await a.post('/api/account/hub/lobbies', { title: '  Emerald tonight  ', game: 'Emerald – robin.gba', game_id: 'pokemon-emerald', mode: 'soullink', seats: 2, langs: ['en', 'de'], tz_offset: 60, style: 'chill',
    rules: { template_id: 't_abc', keys: { dupes: 'both', 'x y': 1 }, modes: [] }, host: 'kim', rules_text: 'No legendaries\nFun' })).body.lobby;
  const sent = hub.log.filter((l) => l.method === 'POST' && l.path === '/v1/hub/lobbies').at(-1).body;
  assert.equal(sent.title, 'Emerald tonight');
  assert.equal(sent.game, 'Emerald', 'no file names');
  assert.equal(sent.host, undefined);
  assert.deepEqual(sent.rules.keys, { dupes: 'both' });
  assert.equal(lobby.title, 'Emerald tonight');
  // joining hands the wizard its prefill
  await a.post('/api/account/logout');
  await a.signIn(kim);
  const join = (await a.post(`/api/account/hub/lobbies/${lobby.id}/join`)).body;
  assert.deepEqual(join.prefill.rules.keys, { dupes: 'both' });
  assert.equal(join.prefill.lobby_id, lobby.id);
  assert.equal(join.prefill.game_id, 'pokemon-emerald');
  // a report about a message: target and ref_id go out
  const rep = await a.post('/api/account/reports', { target: 'message', refId: 'm_12345', userId: robin.id, reason: 'spam', note: 'the 5 before it' });
  assert.equal(rep.status, 200);
  const sentReport = fake.reports.at(-1);
  assert.equal(sentReport.target, 'message');
  assert.equal(sentReport.ref_id, 'm_12345');
  assert.equal(sentReport.reason, 'spam');
  // the old profile report still works
  assert.equal((await a.post('/api/account/reports', { userId: robin.id, reason: 'impersonation' })).status, 200);
  // a profile report from the Community's dialog: about the person – no ref_id, its reason in the profile report's words
  const pr = await a.post('/api/account/reports', { target: 'profile', refId: robin.id, userId: robin.id, reason: 'personal_info', note: 'posted my address' });
  assert.equal(pr.status, 200, JSON.stringify(pr.body));
  const prof = fake.reports.at(-1);
  assert.deepEqual([prof.target, prof.user_id, prof.ref_id, prof.reason, prof.note], ['profile', robin.id, undefined, 'inappropriate', '(personal_info) posted my address']);
  await a.post('/api/account/logout');
});

test('moderation answers keep what the page needs: who decided, the appeal link, held lobbies, a Discord lobby’s link', async () => {
  const a = await app();
  await a.signIn(robin);
  hub.setup(robin);
  hub.notices = [
    { id: 'n_1', at: '2026-12-01T10:00:00Z', action: 'held', by: 'automatic', target: { kind: 'message', excerpt: 'hi' }, reason_code: 'new_account', reason: 'New accounts are checked first.', appeal_url: 'https://souldew.app/hub-rules.html#appeal', seen: false },
    { id: 'n_2', at: '2026-12-01T11:00:00Z', action: 'removed', by: 'robot overlord', target: { kind: 'comment', excerpt: 'x' }, reason_code: 'spam', reason: 'Spam', appeal_url: 'https://evil.example/#appeal', seen: true },
    { id: 'n_3', at: '2026-12-01T12:00:00Z', action: 'removed', by: 'moderator', target: { kind: 'comment', excerpt: 'y' }, reason_code: 'spam', reason: 'Spam', appeal_url: 'https://souldew.app/hub-rules.html#a b', seen: true },
  ];
  const n = (await a.get('/api/account/hub/notices')).body;
  assert.deepEqual(n.notices.map((x) => [x.by, x.appeal_url]), [['automatic', 'https://souldew.app/hub-rules.html#appeal'], [null, null], ['moderator', null]]);
  assert.equal(n.unseen, 1);
  // a held lobby (only its host gets it): its state and the flag
  hub.lobbies.set('l_held', { id: 'l_held', source: 'app', host: null, title: 'Late night Emerald', game: 'Emerald', game_id: 'pokemon-emerald', mode: 'soullink', seats: 2, taken: 1, langs: ['en'], state: 'held', held: true, at: '2026-12-01T12:00:00Z' });
  const l = (await a.get('/api/account/hub/lobbies/l_held')).body.lobby;
  assert.equal(l.state, 'held');
  assert.equal(l.held, true);
  hub.lobbies.get('l_held').state = 'sleeping';
  assert.equal((await a.get('/api/account/hub/lobbies/l_held')).body.lobby.state, 'open', 'an unknown state → open');
  // a Discord lobby is joined on Discord: its link comes through (a Discord channel link only)
  hub.fail.set('POST /v1/hub/lobbies/l_disc/join', { status: 409, code: 'discord_lobby', extra: { url: 'https://discord.com/channels/123456789012345678/223456789012345678' } });
  const j = await a.post('/api/account/hub/lobbies/l_disc/join');
  assert.equal(j.status, 409);
  assert.equal(j.body.vars.code, 'discord_lobby');
  assert.equal(j.body.vars.url, 'https://discord.com/channels/123456789012345678/223456789012345678');
  hub.fail.set('POST /v1/hub/lobbies/l_disc/join', { status: 409, code: 'discord_lobby', extra: { url: 'https://evil.example/channels/1/2' } });
  assert.equal((await a.post('/api/account/hub/lobbies/l_disc/join')).body.vars.url, undefined);
  await a.post('/api/account/logout');
});

test('lobbies: the service’s camelCase discordMirror reaches the page as discord_mirror (S10); a Discord ban comes through as its code', async () => {
  const a = await app();
  await a.signIn(robin);
  hub.setup(robin);
  const base = { source: 'app', host: null, host_name: 'Kim', title: 'Crystal tonight', game: 'Crystal', game_id: 'pokemon-crystal', mode: 'soullink', seats: 2, taken: 1, langs: ['en'], state: 'open', at: '2026-12-04T12:00:00Z' };
  hub.lobbies.set('l_young', { ...base, id: 'l_young', discordMirror: false });
  hub.lobbies.set('l_big', { ...base, id: 'l_big', discordMirror: true });
  hub.lobbies.set('l_old', { ...base, id: 'l_old' });
  assert.equal((await a.get('/api/account/hub/lobbies/l_young')).body.lobby.discord_mirror, false, 'a 13–15 host’s lobby: not on Discord');
  assert.equal((await a.get('/api/account/hub/lobbies/l_big')).body.lobby.discord_mirror, true);
  assert.equal((await a.get('/api/account/hub/lobbies/l_old')).body.lobby.discord_mirror, null, 'a service that doesn’t say: nothing is claimed');
  assert.equal('discordMirror' in (await a.get('/api/account/hub/lobbies/l_big')).body.lobby, false, 'only the page’s own name');
  // banned on the souldew Discord server: the posting state and the write error keep their code for the page's text
  hub.posting = { code: 'discord_banned' };
  assert.deepEqual((await a.get('/api/account/hub/me')).body.posting, { code: 'discord_banned', until: null });
  hub.posting = null;
  hub.fail.set('POST /v1/hub/lobbies', { status: 403, code: 'discord_banned' });
  const r = await quiet(() => a.post('/api/account/hub/lobbies', { title: 'Tonight', game: 'Emerald', mode: 'soullink', seats: 2, langs: ['en'], tz_offset: 60, style: 'chill' }));
  assert.equal(r.status, 403);
  assert.equal(r.body.vars.code, 'discord_banned');
  await a.post('/api/account/logout');
});

test('the public profile link: souldew.app, the accounts Worker, or the service this app talks to – nothing else', async () => {
  const { cleanHubMe } = await import('../server/lib/accounts/hub-clean.mjs');
  const url = (u, service = 'https://accounts.souldew.app') => cleanHubMe({ profile_url: u }, service).profile_url;
  assert.equal(url('https://souldew.app/u/robin'), 'https://souldew.app/u/robin');
  assert.equal(url('https://accounts.souldew.app/u/robin'), 'https://accounts.souldew.app/u/robin');
  assert.equal(url('http://127.0.0.1:8788/u/robin', 'http://127.0.0.1:8788'), 'http://127.0.0.1:8788/u/robin');
  assert.equal(url('http://127.0.0.1:8788/u/robin'), null, 'another origin than the service');
  assert.equal(url('https://evil.example/u/robin'), null);
  assert.equal(url('https://souldew.app/u/robin?x=1'), null);
  assert.equal(url('javascript:alert(1)'), null);
});

test('1b: Hall of Fame pages with counts, community live with viewers, moments, pulse, template of the week', async () => {
  const a = await app();
  await a.signIn(robin);
  hub.setup(robin, { chronicle: 'public' });
  hub.setup(kim, { chronicle: 'public', live_watch: 'public' });
  for (let i = 0; i < 3; i++) {
    hub.runs.push({ id: `r_won${i}`, owner: kim.id, name: `Win ${i}`, game: 'Emerald', game_id: 'pokemon-emerald', mode: 'soullink', result: 'won', ended_at: `2026-12-0${i + 1}T20:00:00Z`, team: [], graveyard: [], reactions: {}, my_reactions: [] });
  }
  const first = (await a.get('/api/account/hub/hof?scope=week')).body;
  const wonAll = hub.runs.filter((r) => r.result === 'won').length;
  assert.deepEqual(first.counts, { week: wonAll, all: wonAll + 5 });
  assert.equal(first.runs.length, 2);
  assert.equal(first.newest.id, 'r_won2');
  assert.equal(first.next_cursor, 'c2');
  const second = (await a.get(`/api/account/hub/hof?scope=week&cursor=${first.next_cursor}`)).body;
  assert.ok(second.runs.length >= 1 && !second.runs.some((r) => first.runs.some((x) => x.id === r.id)), 'the next page, not the first again');
  assert.equal(second.newest, null);
  assert.equal(hub.log.filter((l) => l.path === '/v1/hub/hof').at(-1).query.cursor, 'c2', 'the cursor goes out');
  const evilCursor = await a.get('/api/account/hub/graveyard?cursor=<script>');
  assert.equal(evilCursor.status, 200);
  assert.equal(hub.log.filter((l) => l.path === '/v1/hub/graveyard').at(-1).query.cursor, undefined, 'a bad cursor is dropped');

  hub.live.set(kim.id, { run_name: 'Emerald duo', game: 'Emerald', game_id: 'pokemon-emerald', mode: 'soullink', badges: 3, deaths: 1, minutes: 90, team: [], partner_count: 1, at: Date.now() });
  const community = (await a.get('/api/account/hub/live?scope=community')).body;
  assert.equal(community.live.length, 1);
  assert.equal(community.live[0].viewers, 2);
  assert.equal(community.live[0].friend, false);
  assert.equal(community.total, 11);
  assert.equal(hub.log.filter((l) => l.path === '/v1/hub/live').at(-1).query.scope, 'community');
  const friends = (await a.get('/api/account/hub/live?scope=nonsense')).body;
  assert.equal(friends.total, undefined, 'an unknown scope is friends');
  assert.equal(hub.log.filter((l) => l.path === '/v1/hub/live').at(-1).query.scope, undefined);

  hub.moments = [
    { id: 'hm_1', kind: 'death', at: '2026-12-04T10:00:00Z', userId: kim.id, name: 'Kim', death: { game: 'Emerald', game_id: 'pokemon-emerald', run_name: 'Duo', dex: 25, nick: 'Sparky', level: 31, where: 'Route 119', cause: 'Lv. 33 Tropius', count: 2, secret: 'x' } },
    { id: 'hm_2', kind: 'mode', at: '2026-12-04T09:00:00Z', userId: kim.id, name: 'Kim', mode: { game: 'Emerald', mode: 'roulette', event: 'pick_died', count: 1 } },
    { id: 'ch_2026-W49_12345678', kind: 'challenge', at: '2026-12-04T08:00:00Z', userId: null, name: 'Ash on Discord', challenge: { week: '2026-W49', number: 49, result: 'won', deaths: 2, badges: null } },
    { id: 'hm_bad', kind: 'death', at: '2026-12-04T07:00:00Z', userId: kim.id, death: { dex: 99999 } },
    { id: 'hm_odd', kind: 'gossip', at: '2026-12-04T07:00:00Z', userId: kim.id },
    { id: 'hm_badmode', kind: 'mode', at: '2026-12-04T07:00:00Z', userId: kim.id, mode: { mode: 'BAD MODE', event: 'x' } },
  ];
  const mom = (await a.get('/api/account/hub/moments')).body;
  assert.deepEqual(mom.moments.map((m) => m.kind), ['death', 'mode', 'challenge'], 'unknown kinds and broken moments are dropped');
  assert.equal(mom.moments[0].death.secret, undefined);
  assert.equal(mom.moments[0].death.count, 2);
  assert.equal(mom.moments[0].user.name, 'Kim');
  assert.equal(mom.moments[2].user, null);
  assert.equal(mom.moments[2].name, 'Ash on Discord');
  assert.equal(mom.moments[2].challenge.badges, null, 'unknown badges stay unknown');

  hub.pulse = { online: 42, live: 3, secret: 1 };
  assert.deepEqual(Object.keys((await a.get('/api/account/hub/pulse')).body).sort(), ['at', 'live', 'online']);
  assert.equal((await a.get('/api/account/hub/pulse')).body.online, 42);

  const none = (await a.get('/api/account/hub/templates/week')).body;
  assert.equal(none.template, null);
  const made = (await a.post('/api/account/hub/templates', { ...tpl('Hardcore week'), visibility: 'public' })).body.template;
  hub.templateOfWeek = made.id;
  const tow = (await a.get('/api/account/hub/templates/week')).body;
  assert.equal(tow.template.id, made.id);
  assert.equal(tow.week, '2026-W49');
  assert.equal(tow.used_by_week, 3);
  assert.equal(tow.template.stats.used_by, 0);
  await a.post('/api/account/logout');
  assert.equal((await quiet(() => a.get('/api/account/hub/templates/week'))).body.template, null, 'signed out: no template of the week');
});

test('1b: challenge progress, badges and the field; death moments; live watching for everyone', async () => {
  const a = await app();
  await a.signIn(robin);
  hub.setup(robin, { chronicle: 'friends' });
  hub.challenge = {
    week: '2026-W49', number: 49, year: 2026, game: 'Emerald', game_id: 'pokemon-emerald', difficulty: 6, twists: [], ends_at: '2026-12-07T16:00:00Z', joined: 40, results: 9,
    leaderboard: [{ rank: 1, name: 'Ash', result: 'won', deaths: 1, badges: 8, source: 'discord', user: null }, { rank: 2, name: 'Misty', result: 'going', deaths: 0, badges: null, source: 'discord', user: null }],
    field: { won: 4, wiped: 5, going: 31, going_unknown: 6, wiped_unknown: 1, going_by_badges: [3, 4, 5, 6, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], wiped_by_badges: Array(17).fill(0), extra: 1 },
    mine: { result: 'going', deaths: 2, badges: 3 },
  };
  const c = (await a.get('/api/account/hub/challenge')).body.challenge;
  assert.deepEqual(c.leaderboard.map((r) => r.badges), [8, null]);
  assert.equal(c.field.going, 31);
  assert.equal(c.field.going_by_badges.length, 17);
  assert.equal(c.field.extra, undefined);
  assert.equal(c.mine.badges, 3);
  hub.challenge.field = null;
  assert.equal((await a.get('/api/account/hub/challenge')).body.challenge.field, null, 'an older service: no field');

  for (const bad of [{ week: 'soon', badges: 1, deaths: 0 }, { week: '2026-W49', badges: 17, deaths: 0 }, { week: '2026-W49', badges: 1, deaths: -1 }]) {
    assert.equal((await quiet(() => a.put('/api/account/hub/challenge/progress', bad))).status, 400);
  }
  const ok = await a.put('/api/account/hub/challenge/progress', { week: '2026-W49', badges: 4, deaths: 1, extra: 'x' });
  assert.deepEqual(ok.body, { submitted: true, final: false, reason: null });
  assert.deepEqual(hub.progress.at(-1), { by: robin.id, week: '2026-W49', badges: 4, deaths: 1 });

  const death = { kind: 'death', game: 'Emerald', game_id: 'pokemon-emerald', run_name: 'Duo', dex: 25, nick: 'Sparky', level: 31, where: 'Route 119', cause: 'C:\\roms\\x.gba' };
  assert.equal((await quiet(() => a.post('/api/account/hub/events', death))).body.vars?.code, 'moments_off', 'friends-only chronicle: no moments');
  hub.setup(robin, { chronicle: 'public' });
  assert.equal((await a.post('/api/account/hub/events', death)).status, 200);
  const sent = hub.events.at(-1);
  assert.equal(sent.kind, 'death');
  assert.equal(sent.cause, undefined, 'a file path never leaves');
  assert.equal((await quiet(() => a.post('/api/account/hub/events', { kind: 'death', game: 'E' }))).status, 400, 'a death needs the species');
  assert.equal((await quiet(() => a.post('/api/account/hub/events', { kind: 'mode', game: 'E', mode: 'roulette', event: 'Pick Died' }))).status, 400);
  assert.equal((await a.post('/api/account/hub/events', { kind: 'mode', game: 'E', mode: 'roulette', event: 'pick_died', dex: 4 })).status, 200);

  const me = (await a.put('/api/account/hub/me', { live_watch: 'public' })).body;
  assert.equal(me.settings.live_watch, 'public');
  await a.post('/api/account/logout');
});
