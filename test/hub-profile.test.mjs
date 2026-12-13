// The Community's parts of a profile (web/views/profilehub.mjs) and its privacy settings (web/views/settings/
// hubprivacy.mjs): records only where there is a run behind them, every empty chronicle says why (not set up, off,
// private), under 16 the public choices stay visible but can't be picked, and the profile reuses the Community's own
// run cards, comments and report dialog instead of copies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('/shared/')) return next(ROOT + spec.slice(1), ctx);
    if (spec === '/vendor/htm-preact.mjs') return next(ROOT + 'node_modules/htm/preact/standalone.module.js', ctx);
    return next(spec, ctx);
  },
});
const P = await import('../web/views/profilehub.mjs');
const S = await import('../web/views/settings/hubprivacy.mjs');
const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const err = (code, status = 403) => Object.assign(new Error(code), { status, code: 'acct', vars: { code } });

test('records: runs and wins always, the rest only once there is a run behind them', () => {
  assert.deepEqual(P.recordRows(null), []);
  assert.deepEqual(P.recordRows({ runs: 0, wins: 0 }), [], 'no finished run: no records at all');
  const rows = P.recordRows({ runs: 4, wins: 1, longest_min: 754, fewest_deaths_win: null, most_badges: 8 });
  assert.deepEqual(rows.map((r) => r.id), ['runs', 'wins', 'longest', 'badges'], 'no win yet: no "fewest deaths in a win"');
  assert.equal(rows[1].value, '1 · 25 %');
  assert.equal(rows[2].value, '12 h 34 min');
  assert.equal(P.recordRows({ runs: 2, wins: 2, longest_min: 0, fewest_deaths_win: 0, most_badges: 0 }).length, 5, 'a 0 record is a record');
});

test('an empty chronicle says why: Community not set up, switched off, private, offline', () => {
  assert.equal(P.chronicleBlock(null), null);
  assert.equal(P.chronicleBlock(err('hub_setup_required')), 'setup');
  assert.equal(P.chronicleBlock(err('chronicle_hidden')), 'hidden');
  assert.equal(P.chronicleBlock(Object.assign(new Error('x'), { status: 503, code: 'acctOffline' })), 'offline');
  assert.equal(P.chronicleBlock(err('boom', 500)), 'error');
  assert.equal(P.chronicleBlock(null, { own: true, chronicle: 'off' }), 'off');
  assert.equal(P.chronicleBlock(null, { own: false, chronicle: 'off' }), null, 'only your own chronicle is "off" – someone else’s is hidden by the service');
  assert.equal(P.chronicleBlock(null, { own: true, chronicle: 'friends' }), null);
});

test('privacy: under 16 nothing public and nothing consent-based can be picked – it stays in the list, switched off with the reason', () => {
  const young = { age_band: '13_15' };
  assert.equal(S.hubPatch(young, 'chronicle', 'public'), null);
  assert.equal(S.hubPatch(young, 'wall', 'public'), null);
  assert.equal(S.hubPatch(young, 'public_profile', true), null);
  assert.equal(S.hubPatch(young, 'live_watch', 'public'), null);
  // Art. 8 GDPR (variant A): no consent-based feature under 16 – chronicle, feed and live watching stay off
  assert.equal(S.hubPatch(young, 'live_watch', 'friends'), null);
  assert.equal(S.hubPatch(young, 'chronicle', 'friends'), null);
  assert.equal(S.hubPatch(young, 'feed', true), null);
  assert.deepEqual(S.hubPatch(young, 'chronicle', 'off'), { chronicle: 'off' });
  assert.deepEqual(S.hubPatch(young, 'feed', false), { feed: false });
  assert.deepEqual(S.hubPatch({ age_band: '16_plus' }, 'live_watch', 'public'), { live_watch: 'public' });
  assert.deepEqual(S.hubPatch(young, 'public_profile', false), { public_profile: false });
  assert.deepEqual(S.hubPatch({ age_band: '16_plus' }, 'wall', 'public'), { wall: 'public' });
  assert.equal(S.ageBandText('13_15'), '13–15');
  assert.equal(S.ageBandText('16_plus'), '16 or older');
  const view = src('web/views/settings/hubprivacy.mjs');
  assert.match(view, /disabled=\$\{locked\}/, 'a public option under 16 is shown disabled, not left out');
  assert.match(view, /disabled=\$\{busy \|\| young\}/, 'the public page under 16: shown, switched off');
  assert.match(view, /from16/);
});

test('the settings list it, the account tab renders it', () => {
  assert.match(src('web/views/settings/account.mjs'), /<\$\{Item\} id="account-hub"><\$\{HubPrivacy\} \/>/);
  assert.match(src('web/lib/settingsindex.mjs'), /id: 'account-hub', section: 'account'/);
});

test('the profile reuses the Community’s parts – no second run card, comment thread or report dialog', () => {
  const hubParts = src('web/views/profilehub.mjs');
  assert.match(hubParts, /import \{ RunCard, CommentThread, ReportDialog, HubIcon, nameOf \} from '\.\/community\/parts\.mjs'/);
  for (const own of ['function RunCard', 'function CommentThread', 'function ReportDialog']) assert.ok(!hubParts.includes(own), own);
  const profile = src('web/views/profile.mjs');
  assert.match(profile, /<\$\{Chronicle\} userId=\$\{prof\.id\}/);
  assert.match(profile, /<\$\{Wall\} userId=\$\{prof\.id\}/);
  assert.match(profile, /<\$\{ProfileMore\} user=\$\{prof\} \/>/, 'someone else’s profile: Report / Mute / Block');
  assert.match(profile, /<\$\{LiveWatch\} userId=\$\{prof\.id\} \/>/, 'a friend’s: Live · Watch');
  assert.match(profile, /<\$\{ShareProfile\} url=\$\{hubMe\.data\?\.profile_url\} \/>/, 'your own: Share, only with a public page');
  assert.match(hubParts, /navigate\('community', \{ watch: userId \}\)/);
  assert.match(hubParts, /hub\('PUT', `\/mutes\/\$\{encodeURIComponent\(user\.id\)\}`\)/);
});
