#!/usr/bin/env node
// The hard level cap in a link session (shared/live/hardcap.mjs, docs/DEVELOPMENT.md › "Hard level cap"): the real link
// host with two consoles of the same Gen 3 game started from one save state in a wild battle – seat 0 held at a cap
// (its --patch, as server/lib/native.mjs startLink writes it), seat 1 not – both leads at the cap with EXP just short of
// the next level, the opponent at level 255 with 1 HP. Both are played frame by frame with the same buttons; after every
// frame both teams are read. Seat 0 must never level, never change its EXP or species and never show "gained" / "grew
// to" / "is evolving"; seat 1 (the control in the same run) must level up – else the test proves nothing.
//
//   node scripts/hardcap-link-e2e.mjs --rom <game.gba> --state <battle.state> --out <dir> [--frames 3000]
//
// A dev tool: never commit ROMs, saves or states (the output folder is outside the repo).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { linkTool, hardCapSeatPatch } from '../server/lib/native.mjs';
import { startHost, png, sideBySide } from './link-drive.mjs';

const args = process.argv.slice(2);
const opt = (n, d = null) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const rom = resolve(opt('rom'));
const out = resolve(opt('out'));
const frames = Number(opt('frames', '3000'));
mkdirSync(out, { recursive: true });

const GAMES = {
  BPEE: { name: 'Emerald', party: 0x020244ec, bmons: 0x02024084, inBattle: 0x030026f9 },
  BPRE: { name: 'FireRed', party: 0x02024284, bmons: 0x02023be4, inBattle: 0x03003529 },
  BPGE: { name: 'LeafGreen', party: 0x02024284, bmons: 0x02023be4, inBattle: 0x03003529 },
  AXVE: { name: 'Ruby', party: 0x03004360, bmons: 0x02024a80, inBattle: 0x03001bad },
  AXPE: { name: 'Sapphire', party: 0x03004360, bmons: 0x02024a80, inBattle: 0x03001bad },
};
const G = GAMES[readFileSync(rom).subarray(0xac, 0xb0).toString('latin1')];
if (!G) throw new Error('not a game this test knows');

const ORD = ['GAEM', 'GAME', 'GEAM', 'GEMA', 'GMAE', 'GMEA', 'AGEM', 'AGME', 'AEGM', 'AEMG', 'AMGE', 'AMEG', 'EGAM', 'EGMA', 'EAGM', 'EAMG', 'EMGA', 'EMAG', 'MGAE', 'MGEA', 'MAGE', 'MAEG', 'MEGA', 'MEAG'];
const enc = (s) => Buffer.from([...s].map((c) => (c === ' ' ? 0 : c >= 'a' && c <= 'z' ? 0xd5 + c.charCodeAt(0) - 97 : 0)));
const TEXT = { gained: enc('gained'), grew: enc('grew to'), evolving: enc('is evolving') };
const sumOf = (d) => { let s = 0; for (let i = 0; i < 48; i += 2) s = (s + d.readUInt16LE(i)) & 0xffff; return s; };
/** The Gen 3 party struct: decrypted (or standing decrypted mid-SetMonData – "plain"), else torn (ok false). */
function decode(raw) {
  const pid = raw.readUInt32LE(0), key = (pid ^ raw.readUInt32LE(4)) >>> 0;
  const g = ORD[pid % 24].indexOf('G') * 12;
  const d = Buffer.from(raw.subarray(32, 80));
  for (let i = 0; i < 48; i += 4) d.writeUInt32LE((d.readUInt32LE(i) ^ key) >>> 0, i);
  let v = d, ok = sumOf(d) === raw.readUInt16LE(28);
  if (!ok && sumOf(raw.subarray(32, 80)) === raw.readUInt16LE(28)) { ok = true; v = raw.subarray(32, 80); }
  return { key, d, g, ok, species: v.readUInt16LE(g), exp: v.readUInt32LE(g + 4), level: raw[84] };
}
function encodeMon(raw, { level, exp }) {
  const m = decode(raw);
  if (!m.ok) throw new Error('party checksum');
  m.d.writeUInt32LE(exp, m.g + 4);
  const b = Buffer.from(raw);
  b.writeUInt16LE(sumOf(m.d), 28);
  for (let i = 0; i < 48; i += 4) b.writeUInt32LE((m.d.readUInt32LE(i) ^ m.key) >>> 0, 32 + i);
  b[84] = level;
  return b;
}
const xp = (n) => Math.floor(1.2 * n ** 3 - 15 * n ** 2 + 100 * n - 140); // Medium Slow (the starters)

const host = linkTool();
if (!host) throw new Error('link host not built (node scripts/build-native.mjs --only link)');
const state = resolve(opt('state'));
// (the cap: the lead's level as it is in the state – held right there)
const probe = startHost(host, ['--rom', rom, '--rom', rom, '--state', state, '--state', state, '--rtc', '1763200000000']);
await probe.loaded;
const lead0 = decode(await probe.read(0, G.party, 100));
probe.proc.kill();
const cap = Math.max(5, lead0.level);
const patch = hardCapSeatPatch(rom, cap);
if (!patch) throw new Error('no patch for this ROM');
const h = startHost(host, ['--rom', rom, '--state', state, '--patch', patch, '--rom', rom, '--state', state, '--patch', '-', '--rtc', '1763200000000']);
const loaded = await h.loaded;
if (loaded.event?.event !== 'loaded') throw new Error(`host: ${JSON.stringify(loaded.event)}`);
const result = { game: G.name, cap, patch, seats: {} };
// the bytes at the patched sites, per console (seat 0: the cap and "at least"; seat 1: the game's own)
const sites = patch.split(',').map((w) => parseInt(w.split(':')[0], 16));
result.siteBytes = await Promise.all([0, 1].map(async (s) => Promise.all(sites.map(async (a) => (await h.read(s, a, 4)).toString('hex')))));

const before = {};
for (const s of [0, 1]) {
  const raw = await h.read(s, G.party, 100);
  h.poke(s, G.party, encodeMon(raw, { level: cap, exp: xp(cap + 1) - 5 }));
  const foe = G.bmons + 0x58;
  h.poke(s, foe + 0x2a, [255]);
  h.poke(s, foe + 0x28, [1, 0]);
  h.poke(s, foe + 6, [1, 0]);
}
await h.step(1);
for (const s of [0, 1]) before[s] = decode(await h.read(s, G.party, 100));
const shot = async (name) => writeFileSync(join(out, `${name}.png`), png(...(() => { const r = sideBySide([0, 1].map((s) => h.frames[s])); return [r.w, r.h, r.rgba]; })()));
for (const s of [0, 1]) await h.view(s);
await shot('0-before');

const rows = { 0: [], 1: [] };
const seen = { 0: new Set(), 1: new Set() };
let left = null;
for (let f = 0; f < frames; f++) {
  const keys = f % 12 < 2 ? 1 << 8 : 0; // A for 2 frames of every 12
  h.hold(0, keys);
  h.hold(1, keys);
  await h.step(1);
  let inB = false;
  for (const s of [0, 1]) {
    const m = decode(await h.read(s, G.party, 100));
    rows[s].push({ f, lv: m.level, xp: m.exp, sp: m.species, ok: m.ok });
    if (((await h.read(s, G.inBattle, 1))[0] & 2) !== 0) inB = true;
    if (f % 4 === 0) {
      const ram = await h.read(s, 0x02000000, 0x40000);
      for (const [k, p] of Object.entries(TEXT)) if (ram.indexOf(p) >= 0) seen[s].add(k);
    }
  }
  if (f % 100 === 0) console.error(`frame ${f}: seat 0 lv ${rows[0].at(-1).lv} exp ${rows[0].at(-1).xp}, seat 1 lv ${rows[1].at(-1).lv} exp ${rows[1].at(-1).xp}, battle ${inB}`);
  if (!inB && left === null && f > 30) left = f;
  if (left !== null && f - left > 240) break;
}
for (const s of [0, 1]) await h.view(s);
await shot('1-after');
for (const s of [0, 1]) {
  const r = rows[s];
  const okRows = r.filter((x) => x.ok);
  result.seats[s] = {
    held: s === 0, before: { level: before[s].level, exp: before[s].exp, species: before[s].species },
    maxLevel: Math.max(...r.map((x) => x.lv)), maxExp: Math.max(...okRows.map((x) => x.xp)), species: [...new Set(okRows.map((x) => x.sp))],
    torn: r.length - okRows.length, frames: r.length, texts: [...seen[s]],
  };
}
h.proc.kill();
const a = result.seats[0], b = result.seats[1];
result.verdict = {
  held: a.maxLevel === cap && a.maxExp === xp(cap + 1) - 5 && a.species.length === 1 && !a.texts.length,
  control: b.maxLevel > cap,
  bytes: result.siteBytes[0].every((x) => parseInt(x.slice(0, 2), 16) === cap) && result.siteBytes[1].every((x) => x.startsWith('64')),
};
writeFileSync(join(out, 'result.json'), JSON.stringify({ ...result, rows }, null, 1));
console.log(`${G.name} link: seat 0 held at ${cap}: ${result.verdict.held ? 'PASS' : 'FAIL'} (max level ${a.maxLevel}, EXP ${a.before.exp} → max ${a.maxExp}, texts ${a.texts.join(',') || '-'}, ${a.frames} frames); seat 1 (no cap) levelled: ${result.verdict.control ? 'yes' : 'NO'} (max level ${b.maxLevel}, texts ${b.texts.join(',') || '-'}); site bytes ${result.verdict.bytes ? 'ok' : 'WRONG'} ${JSON.stringify(result.siteBytes)}`);
process.exit(Object.values(result.verdict).every(Boolean) ? 0 : 1);
