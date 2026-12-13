// Random link with several deaths (3.3.1 freeze, ticket #99): two standing link draws that moved the same Pokémon, or
// into the same place, must not write over each other for ever – the host's app froze after the second death and hung
// at the start-up animation on every restart (the poisoned run document came back from the disk and the partners).
// The newer draw wins; the director re-checks on a macrotask, ignores its own writes and stops itself when it writes
// far too often.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const ROOT = new URL('../', import.meta.url).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === '/vendor/htm-preact.mjs') return next(ROOT + 'node_modules/htm/preact/standalone.module.js', ctx);
    return spec.startsWith('/shared/') ? next(ROOT + spec.slice(1), ctx) : next(spec, ctx);
  },
});

const M = await import('../shared/modes.mjs');
const { RunDoc } = await import('../web/lib/doc.mjs');
const R = await import('../web/lib/run.mjs');
const WM = await import('../web/lib/modes.mjs');

const HG = { id: 'run1', game: { code: 'IPKE', system: 'nds' } };
const PAIR = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' } } };
const TRIO = { ...HG, players: { p1: { name: 'Lou' }, p2: { name: 'Robin' }, p3: { name: 'Kai' } } };
const slotsOf = (m) => Object.keys(m.players);

let clock = Date.now();
const at = (fn) => {
  const real = Date.now;
  clock += 1000;
  Date.now = () => clock;
  try {
    return fn();
  } finally {
    Date.now = real;
  }
};

function mkDoc(rules) {
  const d = new RunDoc('t');
  d.by = 'a';
  d._persistSoon = () => {};
  if (rules) d.set('rules', rules);
  return d;
}
function teams(m, rules, n = 6) {
  const d = mkDoc(rules);
  const areas = Array.from({ length: n }, (_, i) => `a${i + 1}`);
  let k = 0;
  for (const s of slotsOf(m)) {
    for (const a of areas) d.set(`enc:${a}:${s}`, { outcome: 'caught', species: 16 + (k % 100), key: `${s}-${a}`, at: 1000 + k++, level: 10 });
    d.set(`party:${s}`, areas.slice(0, 6));
    d.set(`live:${s}`, { badges: 0, party: [], at: Date.now() });
  }
  return d;
}
const st = (d, m) => R.modeStateOf(d, m);
const die = (d, m, area, slot) => at(() => R.markDead(d, m, area, { slot }));
const key = (d, area, slot) => d.get(`enc:${area}:${slot}`)?.key;

/** Draw for `area`'s death with the first seed whose victim for `slot` is in `want` (any victim when `want` is null). */
function drawWith(d, m, area, slot, want) {
  for (let i = 0; i < 500; i++) {
    const rec = M.drawLink(st(d, m), area, `S${i}`, { at: clock });
    if (!want || rec.victims[slot]?.area === want) return rec;
  }
  throw new Error(`no seed draws ${want} for ${slot}`);
}
function record(d, m, rec) {
  at(() => d.set(`draw:link:${rec.area}`, rec));
  at(() => d.batch(M.linkWrites(st(d, m), rec)));
}

/**
 * A pair: Lou's a1 dies (Robin's X in ξ moves into a1, Robin's B into ξ), then Lou's a2 dies and the draw takes
 * Robin's B in ξ again (B moves into a2, Robin's B' into ξ). Both draws stand and both name ξ for Robin.
 */
function poisonedPair() {
  const d = teams(PAIR, { randomLink: true, lives: 9 });
  const B = key(d, 'a1', 'p2');
  die(d, PAIR, 'a1', 'p1');
  const r1 = drawWith(d, PAIR, 'a1', 'p2', null);
  const xi = r1.victims.p2.area;
  const X = key(d, xi, 'p2');
  record(d, PAIR, r1);
  const gamma = ['a2', 'a3', 'a4', 'a5', 'a6'].find((a) => a !== xi);
  const B2 = key(d, gamma, 'p2');
  die(d, PAIR, gamma, 'p1');
  const r2 = drawWith(d, PAIR, gamma, 'p2', xi);
  record(d, PAIR, r2);
  return { d, r1, r2, xi, gamma, B, B2, X };
}

/**
 * Three players: Lou's a1 dies (Robin's and Kai's victims move), then the group Kai's B joined dies by Robin's hand and
 * its own draw moves Kai's Pokémon in that area again – the older draw's "there" is the newer one's "here".
 */
function poisonedTrio() {
  const d = teams(TRIO, { randomLink: true, lives: 9 });
  die(d, TRIO, 'a1', 'p1');
  const r1 = drawWith(d, TRIO, 'a1', 'p3', null);
  record(d, TRIO, r1);
  const moved = r1.victims.p3.area; // Kai's B lies here now
  die(d, TRIO, moved, 'p2');
  const r2 = drawWith(d, TRIO, moved, 'p3', null);
  record(d, TRIO, r2);
  return { d, r1, r2, moved };
}

/** Apply every standing draw's writes again and again (what the host's director does) – the writes until it settles. */
function settle(d, m, max = 200) {
  let n = 0;
  for (let round = 0; round < max; round++) {
    let wrote = false;
    for (const rec of Object.values(st(d, m).draws.links)) {
      const w = M.linkWrites(st(d, m), rec);
      if (!Object.keys(w).length) continue;
      d.batch(w);
      n++;
      wrote = true;
    }
    if (!wrote) return n;
  }
  return Infinity;
}

test('two link draws that name the same place settle in a few writes, the newer draw wins', () => {
  const { d, xi, gamma, B, B2, X } = poisonedPair();
  const n = settle(d, PAIR);
  assert.ok(n <= 2, `settled after ${n} writes`);
  assert.equal(key(d, 'a1', 'p2'), X, 'X still lies in the first dead group');
  assert.equal(key(d, gamma, 'p2'), B, 'B (the newer draw\'s victim) lies in the second dead group');
  assert.equal(key(d, xi, 'p2'), B2, 'the newer draw\'s B\' is linked in ξ – the older draw leaves it alone');
  for (const rec of Object.values(st(d, PAIR).draws.links)) assert.deepEqual(M.linkWrites(st(d, PAIR), rec), {}, `${rec.area}: nothing left to write`);
});

test('three players: an older draw whose place died and drew again leaves the newer draw\'s moves alone', () => {
  const { d, r2, moved } = poisonedTrio();
  assert.ok(settle(d, TRIO) <= 2);
  // the newer draw's moves stand as it made them
  for (const [s, v] of Object.entries(r2.victims)) {
    assert.equal(M.encId(d.get(`enc:${moved}:${s}`)), v.x, `${s}: X' in the newer dead group`);
    assert.equal(M.encId(d.get(`enc:${v.area}:${s}`)), v.b, `${s}: B' linked in its place`);
  }
});

test('a poisoned run document opens the same on every computer: host and partner reach the same picture', () => {
  for (const make of [poisonedPair, poisonedTrio]) {
    const { d } = make();
    const m = make === poisonedPair ? PAIR : TRIO;
    const raw = JSON.parse(JSON.stringify(d.entries));
    // the host's copy and the partner's copy, loaded from the same entries: the same writes, the same result
    const host = mkDoc(null);
    host.merge(raw, null, { own: true });
    const partner = mkDoc(null);
    partner.by = 'b';
    partner.merge(raw, null, { own: true });
    assert.ok(settle(host, m) <= 2);
    assert.ok(settle(partner, m) <= 2);
    const encs = (x) => Object.fromEntries(Object.entries(x.entries).filter(([k]) => k.startsWith('enc:')).map(([k, e]) => [k, M.encId(e.v)]));
    assert.deepEqual(encs(partner), encs(host));
    // the partner takes the host's settled doc: nothing for anybody to write after that
    partner.merge(JSON.parse(JSON.stringify(host.entries)));
    for (const rec of Object.values(st(partner, m).draws.links)) assert.deepEqual(M.linkWrites(st(partner, m), rec), {});
  }
});

test('equal draw times: the area decides, the same on every computer', () => {
  const { d, r1, r2, xi, B2 } = poisonedPair();
  const t = d.entries[`draw:link:${r1.area}`].t;
  d.entries[`draw:link:${r2.area}`].t = t;
  const winner = r1.area > r2.area ? r1 : r2;
  assert.ok(settle(d, PAIR) <= 2);
  if (winner === r2) assert.equal(key(d, xi, 'p2'), B2);
  else assert.equal(M.encId(d.get(`enc:${xi}:p2`)), r1.victims.p2.b);
});

/** Start the host's director on `d` and count its writes (stops counting – and writing – after `cap`). */
async function runDirector(d, m, cap = 500) {
  d.hostKey = 'k'.repeat(43);
  const real = d.batch.bind(d);
  let n = 0;
  d.batch = (w) => {
    if (++n > cap) return;
    real(w);
  };
  const warn = console.warn;
  const warned = [];
  console.warn = (...a) => warned.push(a.join(' '));
  try {
    const stop = WM.startDirector(d, m);
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
    stop();
  } finally {
    console.warn = warn;
    d.batch = real;
  }
  return { n, warned };
}

test('the host\'s director on a poisoned run: a few writes, then quiet (it used to loop for ever)', async () => {
  const { d, xi, gamma, B, B2 } = poisonedPair();
  // a sync wrote the old picture back over ξ (the partner's app): the director repairs it once, for the newer draw
  d.set(`enc:${xi}:p2`, { ...d.get(`enc:${xi}:p2`), key: B });
  const { n } = await runDirector(d, PAIR);
  assert.ok(n <= 3, `${n} writes`);
  assert.equal(key(d, gamma, 'p2'), B);
  assert.equal(key(d, xi, 'p2'), B2);
});

test('the director stops itself (with a warning) when it writes far too often', async () => {
  const d = teams(PAIR, { randomLink: true, lives: 9 });
  die(d, PAIR, 'a1', 'p1');
  const rec = drawWith(d, PAIR, 'a1', 'p2', null);
  record(d, PAIR, rec);
  // something else writes the moved Pokémon back after every write of the director (a logic error to come)
  const xi = rec.victims.p2.area;
  const old = { ...d.get(`enc:${xi}:p2`), key: 'p2-a1' };
  d.subscribe((keys) => keys.includes(`enc:${xi}:p2`) && d.get(`enc:${xi}:p2`)?.key !== 'zz' && setTimeout(() => d.set(`enc:${xi}:p2`, { ...old, key: 'zz' }), 0));
  d.set(`enc:${xi}:p2`, { ...old, key: 'zz' });
  const real = d.batch.bind(d);
  let n = 0;
  d.batch = (w) => { n++; real(w); };
  d.hostKey = 'k'.repeat(43);
  const warn = console.warn;
  const warned = [];
  console.warn = (...a) => warned.push(a.join(' '));
  try {
    const stop = WM.startDirector(d, PAIR);
    for (let i = 0; i < 2000 && !warned.length; i++) await new Promise((r) => setTimeout(r, 0));
    const at0 = n;
    for (let i = 0; i < 50; i++) await new Promise((r) => setTimeout(r, 0));
    stop();
    assert.ok(warned.some((w) => /director/i.test(w)), 'warned');
    assert.equal(n, at0, 'no more writes once stopped');
    assert.ok(n < 1000, `${n} writes`);
  } finally {
    console.warn = warn;
    d.batch = real;
  }
});
