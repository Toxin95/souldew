// Ticket #101 (Discord, 3.3.1, Windows, German Blue and Yellow): the game was recognised, but the team was never read –
// diagnostics `gbEntry why: "unconfirmed"`. The server found the cart's own addresses (romloc.mjs `gbCheck`) and a hack's
// moved RAM (`wram`), but web/views/location.mjs built the ROM's data the live readers get (`ROMLOC.own`) without them,
// so shared/live/romwram.mjs gbLiveEntry never saw them: every Game Boy cart of another language read nothing, and
// Game Boy hacks with moved RAM were read at the retail addresses. This checks the hand-over itself: every field
// gbLiveEntry reads from `own` is one applyRomData puts there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('applyRomData hands gbLiveEntry every field it reads from the ROM\'s own data', () => {
  const wram = src('shared/live/romwram.mjs');
  const body = wram.slice(wram.indexOf('export function gbLiveEntry'));
  const fn = body.slice(0, body.indexOf('\n}\n'));
  const read = new Set([...fn.matchAll(/\bown\??\.([A-Za-z0-9_]+)/g)].map((m) => m[1]));
  assert.ok(read.has('gbCheck') && read.has('wram'), `gbLiveEntry reads: ${[...read].join(', ')}`);

  const loc = src('web/views/location.mjs');
  const apply = loc.slice(loc.indexOf('function applyRomData'));
  const own = /own:\s*\{([^\n]*)\},?\n/.exec(apply)?.[1];
  assert.ok(own, 'applyRomData builds ROMLOC.own');
  const given = new Set([...own.matchAll(/(?:^|,)\s*([A-Za-z0-9_]+)\s*:/g)].map((m) => m[1]));
  for (const k of read) assert.ok(given.has(k), `ROMLOC.own lacks "${k}" – gbLiveEntry would never see it`);
});
