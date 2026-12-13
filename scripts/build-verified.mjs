#!/usr/bin/env node
// shared/data/verified.json: what souldew's live tracking was really seen reading in a running game, feature by
// feature – the library and the play view call those features "checked" and everything else souldew recognises
// "recognised, not checked yet" (shared/live/features.mjs featureConfidence). Only what was run counts: the matrix of
// docs/TESTED_GAMES.md ("The matrix after reading types and caps from the ROM", a ✅ per feature – "hidden" and "–" are
// not) and the other live checks that document names (LIVE below, each with the place it is written down). A game
// whose row says "Black / White" counts for both only where the document says both were played.
//
//   node scripts/build-verified.mjs          (writes shared/data/verified.json)
//   node scripts/build-verified.mjs --check  (exit 1 when the file isn't what the document says – test/verified.test.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = 'docs/TESTED_GAMES.md';
const HEADING = '### The matrix after reading types and caps from the ROM';
const COLUMNS = { Party: 'party', Items: 'items', Place: 'location', Battle: 'battle', Catch: 'catch', Types: 'types', Cap: 'caps' };

// The matrix's rows → memory table entries (retail games, read as `games` – "entry:CODE" where the entry stands for
// more carts than the one played: firered_eu is the German, French, Italian and Spanish FireRed, only the German was
// played) or catalog hacks (`hacks`).
const ROWS = {
  Red: { games: ['red_us'] },
  Silver: { games: ['silver_us'] },
  Crystal: { games: ['crystal_us:BYTE'] },
  'Crystal Legacy 1.3.1': { hacks: ['crystal-legacy'] },
  Ruby: { games: ['ruby_us:AXVE'] },
  Sapphire: { games: ['sapphire_us:AXPE'] },
  Emerald: { games: ['emerald_us:BPEE'] },
  FireRed: { games: ['firered_us:BPRE'] },
  // (both played: "Real catch: Rattata → Route 1, in both games" – the first matrix's row)
  'Feuerrote / Blattgrüne': { games: ['firered_eu:BPRD', 'leafgreen_eu:BPGD'] },
  'Light Platinum 1.0': { hacks: ['light-platinum'] },
  'Run & Bun 1.07': { hacks: ['run-and-bun'] },
  'Unbound (from a save)': { hacks: ['unbound'] },
  'Radical Red 4.1': { hacks: ['radical-red'] },
  'Too Many Types 1.6 (BPS and pre-patched)': { hacks: ['too-many-types'] },
  'Too Many Types 2 1.5.2 / 1.1.1 patch': { hacks: ['too-many-types-2'] },
  'Quetzal Alpha 9v1 (by hand, not a matrix plan)': { hacks: ['quetzal'] },
  Pearl: { games: ['pearl_us:APAE'] },
  Platinum: { games: ['platinum_us:CPUE'] },
  'Renegade Platinum 1.3.0': { hacks: ['renegade-platinum'] },
  'Black / White': { games: ['black_us:IRBO', 'white_us:IRAO'] },
  'Black 2 / White 2': { games: ['black2_us:IREO', 'white2_us:IRDO'] },
  'Blaze Black 2 Redux 1.4.1': { hacks: ['blaze-black-2-redux'] },
};

// Live checks written down elsewhere in the document (or in the compatibility audit): what was seen, and where.
const LIVE = [
  { games: ['heartgold_us:IPKE'], features: ['party', 'location'], source: `${DOC} – With players' saves (2.5.0): HeartGold` },
  { games: ['silver_us', 'black_us:IRBO'], features: ['party', 'location'], source: `${DOC} – With players' saves (2.5.0)` },
  // (3DS: the cartridge played – Omega Ruby, Y, Sun, Ultra Sun – by its product code)
  { games: ['oras:ECRA'], features: ['party', 'battle', 'location'], source: `${DOC} – Nintendo 3DS: Omega Ruby live, battle panel, place sign` },
  { games: ['usum:A2AA'], features: ['party', 'battle', 'location'], source: `${DOC} – Nintendo 3DS: Ultra Sun live, battle panel, place sign` },
  { games: ['sm:BNDA'], features: ['party', 'battle', 'location'], source: `${DOC} – Nintendo 3DS: Sun live` },
  { games: ['xy:EK2A'], features: ['party', 'location', 'battle'], source: `${DOC} – With players' saves (2.5.0): Y; Who is out in a battle (3.0.2): Y 1.0` },
  { hacks: ['boundless-black-2'], features: ['party', 'items', 'location', 'battle', 'catch', 'types', 'caps'], source: `${DOC} – Boundless Black 2 – checked with the real game (3.0.3)` },
  { hacks: ['emerald-kaizo'], features: ['party', 'location', 'battle'], source: `${DOC} – ROM hacks: Emerald Kaizo` },
  { hacks: ['modern-emerald'], features: ['party', 'location', 'battle'], source: `${DOC} – ROM hacks: Modern Emerald 3.6` },
  { games: ['pearl_us:APAE'], features: ['party', 'location', 'battle', 'catch', 'types', 'caps'], source: 'compatibility audit 2026-12-06: Pearl (USA) played live in 3.2.3' },
];

/** The matrix table under HEADING: [{ name, features: [...] }]. */
function matrixRows(md) {
  const at = md.indexOf(HEADING);
  if (at < 0) throw new Error(`${DOC}: "${HEADING}" not found`);
  const lines = md.slice(at).split('\n');
  const start = lines.findIndex((l) => l.startsWith('| Game |'));
  if (start < 0) throw new Error(`${DOC}: the matrix table under "${HEADING}" not found`);
  const cols = lines[start].split('|').slice(1, -1).map((c) => c.trim());
  const rows = [];
  for (const l of lines.slice(start + 2)) {
    if (!l.startsWith('|')) break;
    const cells = l.split('|').slice(1, -1).map((c) => c.trim());
    const features = cols.flatMap((c, i) => (COLUMNS[c] && cells[i]?.startsWith('✅') ? [COLUMNS[c]] : []));
    rows.push({ name: cells[0], features });
  }
  return rows;
}

export function buildVerified(md) {
  const out = { games: {}, hacks: {} };
  const add = (kind, ref, features, source) => {
    const [id, code] = ref.split(':');
    const e = (out[kind][id] ||= { features: [], sources: [], codes: [], anyCode: false });
    // (a row without a code: every cart of the entry was played – the Game Boy carts have none)
    if (code) {
      if (!e.codes.includes(code)) e.codes.push(code);
    } else e.anyCode = true;
    for (const f of features) if (!e.features.includes(f)) e.features.push(f);
    if (!e.sources.includes(source)) e.sources.push(source);
  };
  for (const r of matrixRows(md)) {
    const ids = ROWS[r.name];
    if (!ids) throw new Error(`${DOC}: matrix row "${r.name}" has no entry in scripts/build-verified.mjs ROWS`);
    if (!r.features.length) continue;
    for (const id of ids.games || []) add('games', id, r.features, `${DOC} – ${HEADING.replace(/^#+ /, '')}: ${r.name}`);
    for (const id of ids.hacks || []) add('hacks', id, r.features, `${DOC} – ${HEADING.replace(/^#+ /, '')}: ${r.name}`);
  }
  for (const l of LIVE) {
    for (const id of l.games || []) add('games', id, l.features, l.source);
    for (const id of l.hacks || []) add('hacks', id, l.features, l.source);
  }
  const order = Object.values(COLUMNS);
  const sort = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, {
    features: o[k].features.sort((a, b) => order.indexOf(a) - order.indexOf(b)),
    ...(o[k].codes.length && !o[k].anyCode ? { codes: o[k].codes.sort() } : {}),
    sources: o[k].sources,
  }]));
  return {
    _doc: 'Generated by scripts/build-verified.mjs from docs/TESTED_GAMES.md – do not edit. What souldew was seen reading live in a running game, per feature: `games` by memory table entry (addresses.json id – a retail ROM of that entry; `codes`: only the carts with these game codes were played), `hacks` by catalog hack id. Everything else souldew reads is "recognised, not checked yet" (shared/live/features.mjs featureConfidence).',
    games: sort(out.games),
    hacks: sort(out.hacks),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const md = readFileSync(join(root, DOC), 'utf8');
  const json = JSON.stringify(buildVerified(md), null, 1) + '\n';
  const file = join(root, 'shared', 'data', 'verified.json');
  if (process.argv.includes('--check')) {
    const now = readFileSync(file, 'utf8');
    if (now !== json) {
      console.error('shared/data/verified.json is out of date – run node scripts/build-verified.mjs');
      process.exit(1);
    }
    console.log('shared/data/verified.json is up to date');
  } else {
    writeFileSync(file, json);
    const v = JSON.parse(json);
    console.log(`${Object.keys(v.games).length} games, ${Object.keys(v.hacks).length} hacks → shared/data/verified.json`);
  }
}
