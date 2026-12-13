// The one-time "Help us count souldew players?" question (shared/usageask.mjs) and how the server stores its answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { USAGE_ASK, cleanUsageAsk, usageAskDue, mayAskUsage, usageAnswerPatch, usageDismissPatch, localDay } from '../shared/usageask.mjs';

const at = (day) => Date.parse(`${day}T10:00:00`);

test('usage ask: due once for an onboarded install without an answer; never when the count is on or answered', () => {
  const now = at('2026-12-10');
  assert.equal(usageAskDue({ state: undefined, usageCount: false, onboarded: true, now }), true);
  assert.equal(usageAskDue({ state: {}, usageCount: false, onboarded: false, now }), false, 'not before the welcome tour is done');
  assert.equal(usageAskDue({ state: {}, usageCount: true, onboarded: true, now }), false, 'already on');
  assert.equal(usageAskDue({ state: { answer: 'no' }, onboarded: true, now }), false);
  assert.equal(usageAskDue({ state: { answer: 'yes' }, onboarded: true, now }), false);
});

test('usage ask: closing is no answer – back after a week, at most twice in all', () => {
  let state;
  const p1 = usageDismissPatch(state, at('2026-12-10'));
  assert.deepEqual(p1, { usageAsk: { answer: null, dismissed: 1, lastDismiss: '2026-12-10' } });
  assert.equal('usageCount' in p1, false, 'closing never switches anything on');
  state = p1.usageAsk;
  assert.equal(usageAskDue({ state, onboarded: true, now: at('2026-12-16') }), false, '6 days later: not yet');
  assert.equal(usageAskDue({ state, onboarded: true, now: at('2026-12-17') }), true, 'a week later: once more');
  state = usageDismissPatch(state, at('2026-12-17')).usageAsk;
  assert.equal(state.dismissed, USAGE_ASK.MAX_DISMISSALS);
  assert.equal(usageAskDue({ state, onboarded: true, now: at('2027-03-01') }), false, 'then quiet for good');
});

test('usage ask: an answer is the switch itself; yes only from the yes button', () => {
  assert.deepEqual(usageAnswerPatch(undefined, true), { usageCount: true, usageAsk: { answer: 'yes', dismissed: 0, lastDismiss: null } });
  assert.deepEqual(usageAnswerPatch({ dismissed: 1, lastDismiss: '2026-12-01' }, false), { usageCount: false, usageAsk: { answer: 'no', dismissed: 1, lastDismiss: '2026-12-01' } });
  assert.equal(usageAnswerPatch(undefined, 'yes').usageCount, false, 'only a real true is a yes');
  assert.deepEqual(cleanUsageAsk({ answer: 'maybe', dismissed: -3, lastDismiss: 'soon' }), { answer: null, dismissed: 0, lastDismiss: null });
  assert.match(localDay(at('2026-12-10')), /^2026-12-10$/);
});

test('usage ask: only at a calm moment on the library screen', () => {
  const calm = { due: true, route: 'library' };
  assert.equal(mayAskUsage(calm), true);
  for (const busy of [{ route: 'play' }, { boot: true }, { onboarding: true }, { playing: true }, { linkActive: true }, { updateCard: true }, { dialogOpen: true }, { whatsNew: true }, { due: false }]) {
    assert.equal(mayAskUsage({ ...calm, ...busy }), false, JSON.stringify(busy));
  }
});

test('usage ask: the dialog – yes is the highlighted, focused button, no a real button next to it, closing is separate', () => {
  const src = readFileSync(new URL('../web/views/usageask.mjs', import.meta.url), 'utf8');
  assert.match(src, /class="btn primary usage-ask-yes"[^>]*onClick=\$\{\(\) => onYes\?\.\(\)\}/);
  assert.match(src, /class="btn ghost usage-ask-no" onClick=\$\{\(\) => onNo\?\.\(\)\}/);
  assert.match(src, /onClose=\$\{onClose\}/);
  assert.match(src, /yes\.current\?\.focus\(\)/);
  const app = readFileSync(new URL('../web/app.mjs', import.meta.url), 'utf8');
  assert.match(app, /onClose=\$\{\(\) => answerUsage\(usageDismissPatch\(/, 'closing posts a dismissal, never an answer');
  // since 3.3.1 the welcome tour shows the switch (on by default) next to "playing now"
  const onb = readFileSync(new URL('../web/views/onboarding.mjs', import.meta.url), 'utf8');
  assert.match(onb, /useState\(cfg\.usageCount !== false\)/);
  // all five languages have the texts
  for (const lang of ['en', 'de', 'es', 'fr', 'it']) {
    const d = JSON.parse(readFileSync(new URL(`../web/i18n/${lang}.json`, import.meta.url), 'utf8'));
    for (const k of ['usageAsk.title', 'usageAsk.text', 'usageAsk.small', 'usageAsk.yes', 'usageAsk.no']) assert.ok(d[k], `${lang} ${k}`);
  }
});
