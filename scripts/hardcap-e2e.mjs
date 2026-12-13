#!/usr/bin/env node
// The hard level cap against a hostile player (dev tool, docs/DEVELOPMENT.md › "Hard level cap"): the real app with a
// run whose host switched the rule on (scripts/app-drive.mjs, a scratch data folder, muted), a GBA game in the fast
// player from a save state in its first battle. Every scenario starts from that state (loaded the way the play view
// loads one – the game is held at level 1 until its cap is read again), changes the team the way a cheat would (an
// encrypted party write) and plays the battle out frame by frame, reading the team after every single frame and the
// battle text every second frame:
//
//   atCap      the lead at the cap, a huge award (the opponent at level 255)          → no EXP, no message, no level
//   capMinus1  the lead one below, holding a Lucky Egg, the same award                 → up to the cap, never past it
//   share      the lead below the cap, a second Pokémon at the cap with an Exp. Share  → the lead gains, the holder not
//   (with --free <state>, a state outside battles) rareCandy: a Rare Candy from the bag on the Pokémon at the cap
//                                                                                     → "It won’t have any effect."
//
// --control runs the same with the rule off: the game's own behaviour (the leak the rule closes). Results: <out>/
// result.json (every frame's levels and EXP per scenario), screenshots of the app window. Never commit ROMs, saves,
// states or the screenshots.
//
//   node scripts/hardcap-e2e.mjs --rom <gba> --battle <state> [--free <state>] --out <dir> [--control [--cap n]] [--switch-on] [--candy-only] [--port 7481]
import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d = null) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const flag = (n) => args.includes(`--${n}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rom = resolve(opt('rom'));
const out = resolve(opt('out'));
const control = flag('control');
const port = Number(opt('port', '7481'));
const ctl = port + 1;
mkdirSync(out, { recursive: true });
const code = readFileSync(rom).subarray(0xac, 0xb0).toString('latin1');

// the games' RAM (shared/data/addresses.json; SaveBlock pointers and bag offsets: pokeemerald / pokefirered / pokeruby)
const GAMES = {
  BPEE: { name: 'Emerald', party: 0x020244ec, count: 0x020244e9, bmons: 0x02024084, inBattle: 0x030026f9, sb1Ptr: 0x03005d8c, sb2Ptr: 0x03005d90, items: 0x560, itemSlots: 30, key: 0xac },
  BPRE: { name: 'FireRed', party: 0x02024284, count: 0x02024029, bmons: 0x02023be4, inBattle: 0x03003529, sb1Ptr: 0x03005008, sb2Ptr: 0x0300500c, items: 0x310, itemSlots: 42, key: 0xf20 },
  BPGE: { name: 'LeafGreen', party: 0x02024284, count: 0x02024029, bmons: 0x02023be4, inBattle: 0x03003529, sb1Ptr: 0x03005008, sb2Ptr: 0x0300500c, items: 0x310, itemSlots: 42, key: 0xf20 },
  AXVE: { name: 'Ruby', party: 0x03004360, count: 0x03004350, bmons: 0x02024a80, inBattle: 0x03001bad, sb1: 0x02025734, items: 0x560, itemSlots: 20, key: null },
  AXPE: { name: 'Sapphire', party: 0x03004360, count: 0x03004350, bmons: 0x02024a80, inBattle: 0x03001bad, sb1: 0x02025734, items: 0x560, itemSlots: 20, key: null },
};
const G = GAMES[code];
if (!G) throw new Error(`not a game this test knows: ${code}`);

// ---- in the play view: the Gen 3 party codec and the frame-by-frame player ----------------------------------------
const PAGE = `window.__hc = (() => {
  const G = ${JSON.stringify(G)};
  const ORD = ['GAEM','GAME','GEAM','GEMA','GMAE','GMEA','AGEM','AGME','AEGM','AEMG','AMGE','AMEG','EGAM','EGMA','EAGM','EAMG','EMGA','EMAG','MGAE','MGEA','MAGE','MAEG','MEGA','MEAG'];
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const p32 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; b[o + 2] = (v >>> 16) & 255; b[o + 3] = (v >>> 24) & 255; };
  const enc = (s) => [...s].map((c) => c === ' ' ? 0 : c >= 'a' && c <= 'z' ? 0xd5 + c.charCodeAt(0) - 97 : c >= 'A' && c <= 'Z' ? 0xbb + c.charCodeAt(0) - 65 : c === '!' ? 0xab : c === '.' ? 0xad : c === "'" ? 0xb4 : 0);
  const TEXT = { gained: enc('gained'), grew: enc('grew to'), evolving: enc('is evolving'), noEffect: enc('have any effect') };
  const em = () => document.querySelector('iframe[src^="/playernative.html"]').contentWindow.__emu;
  // (SetMonData decrypts the whole box data, changes it and encrypts it again – a frame can end in between: then the
  // data stands in RAM decrypted ("plain"). A frame whose bytes fit neither is torn and counts as unreadable, never as a level.)
  function decode(raw) {
    const pid = u32(raw, 0), ot = u32(raw, 4), key = (pid ^ ot) >>> 0;
    const g = ORD[pid % 24].indexOf('G') * 12;
    const sumOf = (d) => { let s = 0; for (let i = 0; i < 48; i += 2) s = (s + u16(d, i)) & 0xffff; return s; };
    const d = raw.slice(32, 80);
    for (let i = 0; i < 48; i += 4) p32(d, i, (u32(d, i) ^ key) >>> 0);
    let ok = sumOf(d) === u16(raw, 28), plain = false, v = d;
    if (!ok) { const p = raw.slice(32, 80); if (sumOf(p) === u16(raw, 28)) { ok = true; plain = true; v = p; } }
    return { pid, ot, key, d, g, ok, plain, species: u16(v, g), item: u16(v, g + 2), exp: u32(v, g + 4), level: raw[84], hp: u16(raw, 86) };
  }
  const mon = (e, i) => { const r = e.read(G.party + 100 * i, 100); return r ? decode(r) : null; };
  function writeMon(e, i, patch) {
    const raw = e.read(G.party + 100 * i, 100);
    const m = decode(raw);
    if (!m.ok) throw new Error('party checksum');
    if (patch.item !== undefined) { m.d[m.g + 2] = patch.item & 255; m.d[m.g + 3] = patch.item >> 8; }
    if (patch.exp !== undefined) p32(m.d, m.g + 4, patch.exp);
    let sum = 0;
    for (let i = 0; i < 48; i += 2) sum = (sum + u16(m.d, i)) & 0xffff;
    raw[28] = sum & 255; raw[29] = sum >> 8;
    for (let i = 0; i < 48; i += 4) p32(raw, 32 + i, (u32(m.d, i) ^ m.key) >>> 0);
    if (patch.level !== undefined) raw[84] = patch.level;
    return e.writeChecked(G.party + 100 * i, raw);
  }
  function find(b, pat) {
    outer: for (let i = 0; i + pat.length <= b.length; i++) { for (let j = 0; j < pat.length; j++) if (b[i + j] !== pat[j]) continue outer; return i; }
    return -1;
  }
  function texts(e) {
    const b = e.read(0x02000000, 0x40000);
    const out = [];
    for (const [k, p] of Object.entries(TEXT)) if (find(b, p) >= 0) out.push(k);
    return out;
  }
  // (the bag: the items pocket in SaveBlock1, quantities xor the SaveBlock2 key in Emerald and FireRed/LeafGreen)
  function giveItem(e, id, n) {
    const sb1 = G.sb1 || u32(e.read(G.sb1Ptr, 4), 0);
    const k = G.key === null ? 0 : u16(e.read(u32(e.read(G.sb2Ptr, 4), 0) + G.key, 2), 0);
    for (let i = 0; i < G.itemSlots; i++) {
      const a = sb1 + G.items + 4 * i;
      const s = e.read(a, 4);
      if (u16(s, 0) === id || u16(s, 0) === 0) { const q = (n ^ k) & 0xffff; return e.writeChecked(a, new Uint8Array([id & 255, id >> 8, q & 255, q >> 8])); }
    }
    return false;
  }
  function itemCount(e, id) {
    const sb1 = G.sb1 || u32(e.read(G.sb1Ptr, 4), 0);
    const k = G.key === null ? 0 : u16(e.read(u32(e.read(G.sb2Ptr, 4), 0) + G.key, 2), 0);
    for (let i = 0; i < G.itemSlots; i++) { const s = e.read(sb1 + G.items + 4 * i, 4); if (u16(s, 0) === id) return (u16(s, 2) ^ k) & 0xffff; }
    return 0;
  }
  const inBattle = (e) => (e.read(G.inBattle, 1)[0] & 2) !== 0;
  // Play \`frames\` frames one at a time: A for 2 frames out of every \`every\` (the menus: FIGHT, the first move, the
  // texts); after every frame the team, every second frame the battle text. Stops \`after\` frames past the battle.
  async function play({ frames = 4000, every = 12, after = 240, slots = 1, keys = ['A'] }) {
    const e = em();
    await e.pause();
    const rows = [];
    let left = null;
    for (let f = 0; f < frames; f++) {
      e.hold(f % every < 2 ? keys : []);
      await e.step(1);
      const row = { f, b: inBattle(e) };
      for (let i = 0; i < slots; i++) { const m = mon(e, i); row['lv' + i] = m.level; row['xp' + i] = m.exp; row['sp' + i] = m.species; row['ok' + i] = m.ok; }
      if (f % 2 === 0) row.t = texts(e);
      rows.push(row);
      if (!row.b && left === null && f > 30) left = f;
      if (left !== null && f - left > after) break;
    }
    e.hold([]);
    return rows;
  }
  return { mon, writeMon, play, texts, giveItem, itemCount, inBattle, em };
})(); true`;

// ---- the app -----------------------------------------------------------------------------------------------------
// (--switch-on: the run starts without the rule and the host switches it on in the play view's Rules panel once the game
// runs – the game held nothing so far and must be armed then, frozen until its cap is read, then held at it)
const switchOn = flag('switch-on');
const rules = { levelCaps: true, hardCap: !control && !switchOn, cheats: true, cheatSet: 'all' };
// (an app-drive still running from before would answer instead of this run's)
const taken = (pt) => new Promise((r) => http.get(`http://127.0.0.1:${pt}/`, (res) => { res.resume(); r(true); }).on('error', () => r(false)));
if ((await taken(ctl)) || (await taken(port))) throw new Error(`port ${port} or ${ctl} is taken – an app-drive from an earlier run still running?`);
const drive = spawn(process.execPath, [join(root, 'scripts', 'app-drive.mjs'), '--rom', rom, '--data', join(out, 'data'), '--port', String(port), '--ctl', String(ctl),
  '--state', resolve(opt('battle')), '--rules', JSON.stringify(rules)], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let ready = false;
drive.stdout.on('data', (d) => { if (/app-drive: run/.test(String(d))) ready = true; });
drive.stderr.on('data', () => {});
// (node:http, not fetch: a battle played frame by frame can take longer than fetch waits for an answer)
const get = (path) => new Promise((res, rej) => {
  http.get(`http://127.0.0.1:${ctl}${path}`, (r) => { let b = ''; r.setEncoding('utf8'); r.on('data', (d) => (b += d)); r.on('end', () => res(b)); }).on('error', rej);
});
const emu = async (js) => {
  const t = await get(`/emu?js=${encodeURIComponent(js)}`);
  if (t.startsWith('error:')) throw new Error(t);
  return t === '' || t === 'undefined' ? undefined : JSON.parse(t);
};
const ev = async (js) => {
  const t = await get(`/eval?js=${encodeURIComponent(js)}`);
  if (t.startsWith('error:')) throw new Error(t);
  return t === '' || t === 'undefined' ? undefined : JSON.parse(t);
};
const shot = (name) => get(`/shot?file=${encodeURIComponent(join(out, `${name}.png`))}`);
const result = { game: G.name, code, control, scenarios: {} };
const finish = (code0) => {
  writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 1));
  get('/quit').catch(() => {});
  // (and whatever is left of it – app-drive starts Electron as a child of its own: a copy left running would keep the
  // ports and answer the next run's requests)
  setTimeout(() => {
    try {
      process.kill(-drive.pid, 'SIGKILL');
    } catch {
      // already gone
    }
    process.exit(code0);
  }, 3000);
};

try {
  for (let i = 0; i < 600 && !ready; i++) await sleep(250);
  if (!ready) throw new Error('app-drive did not start');
  await ev(PAGE);
  const s0 = await emu('e.getState().then((b) => { window.__s0 = b; return b ? b.length : 0; })');
  if (!s0) throw new Error('no state');
  // the cap the play view sends for this game (0 badges: the first leader's ace, read from the ROM's trainers)
  const capNow = async (ms = 60000) => {
    for (let t = 0; t < ms; t += 250) {
      const c = await emu('e.levelCap()');
      if (control || (c?.settled && c.cap > 1)) return c;
      await sleep(250);
    }
    return emu('e.levelCap()');
  };
  if (switchOn) {
    // (a page that booted before the run's doc was there boots held and lets go once it sees the rule off)
    for (let t = 0; t < 40 && (await emu('e.levelCap()'))?.cap != null; t++) await sleep(250);
    result.beforeSwitch = await emu('e.levelCap()');
    if (result.beforeSwitch?.cap != null) throw new Error(`held before the switch: ${JSON.stringify(result.beforeSwitch)}`);
    await ev("document.querySelector('.rs-rules').click(); true");
    await sleep(1000);
    const on = await ev("(() => { const i = document.querySelector('.rule-sub input[type=checkbox]'); if (!i || i.checked) return false; i.scrollIntoView({ block: 'center' }); i.click(); return i.checked; })()");
    if (!on) throw new Error('no hard cap switch in the Rules panel');
    await sleep(1000);
    await shot('switch-1-rules-panel');
    await ev("document.querySelector('.rules-drawer-head button')?.click(); true");
  }
  const boot = await capNow();
  result.boot = boot;
  const cap = control ? Number(opt('cap', '15')) : boot.cap;
  result.cap = cap;
  if (!control && !(cap > 1)) throw new Error(`no cap: ${JSON.stringify(boot)}`);
  const lead = await ev('(() => { const m = window.__hc.mon(window.__hc.em(), 0); return { species: m.species, level: m.level, exp: m.exp, ok: m.ok }; })()');
  result.lead = lead;
  // Medium Slow (every starter of these games): the EXP at the start of a level
  const xp = (n) => Math.floor(1.2 * n ** 3 - 15 * n ** 2 + 100 * n - 140);
  const LUCKY_EGG = 197;
  const EXP_SHARE = 182;
  const RARE_CANDY = 68;

  /** One scenario: the state again, the team changed, the opponent at level 255 with 1 HP, the battle played out. */
  async function scenario(name, { party, slots = 1 }) {
    await emu('e.loadState(window.__s0)');
    const c = await capNow();
    const pre = [];
    await emu('e.pause()');
    // the team as a cheat would make it (encrypted, checksummed); a second Pokémon: a copy of the lead
    if (slots > 1) {
      const raw = await ev(`Array.from(window.__hc.em().read(${G.party}, 100))`);
      await emu(`e.writeChecked(${G.party + 100}, new Uint8Array(${JSON.stringify(raw)}))`);
      await emu(`e.writeChecked(${G.count}, new Uint8Array([2]))`);
    }
    for (const [i, p] of party.entries()) pre.push(await ev(`window.__hc.writeMon(window.__hc.em(), ${i}, ${JSON.stringify(p)})`));
    // the opponent: level 255 (EXP = yield × level / 7), 1 HP, speed 1 – it faints to the first hit, before it moves
    const foe = G.bmons + 0x58;
    await emu(`Promise.all([e.writeChecked(${foe + 0x2a}, new Uint8Array([255])), e.writeChecked(${foe + 0x28}, new Uint8Array([1, 0])), e.writeChecked(${foe + 6}, new Uint8Array([1, 0]))])`);
    const before = await ev(`(() => { const e = window.__hc.em(); return [0, 1].slice(0, ${slots}).map((i) => { const m = window.__hc.mon(e, i); return { level: m.level, exp: m.exp, item: m.item, species: m.species, ok: m.ok }; }); })()`);
    await shot(`${name}-0-before`);
    const rows = await ev(`window.__hc.play({ slots: ${slots} })`);
    await shot(`${name}-1-after`);
    await emu('e.resume()');
    const after = await ev(`(() => { const e = window.__hc.em(); return [0, 1].slice(0, ${slots}).map((i) => { const m = window.__hc.mon(e, i); return { level: m.level, exp: m.exp, item: m.item, species: m.species, ok: m.ok }; }); })()`);
    // (the level byte sits outside the encrypted data: every frame counts; EXP and species only from frames that decode)
    const maxLv = (i) => Math.max(...rows.map((r) => r[`lv${i}`]));
    const maxXp = (i) => Math.max(...rows.filter((r) => r[`ok${i}`]).map((r) => r[`xp${i}`]));
    const seen = [...new Set(rows.flatMap((r) => r.t || []))];
    const r = { cap: c, writes: pre, before, after, frames: rows.length, battleFrames: rows.filter((x) => x.b).length, maxLevel: [0, 1].slice(0, slots).map(maxLv), maxExp: [0, 1].slice(0, slots).map(maxXp),
      species: [0, 1].slice(0, slots).map((i) => [...new Set(rows.filter((x) => x[`ok${i}`]).map((x) => x[`sp${i}`]))]),
      torn: [0, 1].slice(0, slots).map((i) => rows.filter((x) => !x[`ok${i}`]).length), texts: seen, rows };
    result.scenarios[name] = r;
    return r;
  }

  const log = (name, r, verdict) => console.log(`${G.name} ${control ? 'CONTROL ' : ''}${name}: ${verdict ? 'PASS' : 'FAIL'} – before ${JSON.stringify(r.before.map((m) => [m.level, m.exp]))} after ${JSON.stringify(r.after.map((m) => [m.level, m.exp]))} max ${JSON.stringify(r.maxLevel)} texts ${r.texts.join(',') || '-'} (${r.frames} frames, ${r.battleFrames} in battle)`);
  const verdicts = {};

  // (--make-free <file>: a state outside any battle for the Rare Candy – the battle state's fight won, every text after
  // it pressed away (--make-free-key a: a dialog that only YES ends); written to <file>, nothing tested)
  if (opt('make-free')) {
    await emu('e.pause()');
    const foe = G.bmons + 0x58;
    await emu(`Promise.all([e.writeChecked(${foe + 0x28}, new Uint8Array([1, 0])), e.writeChecked(${foe + 6}, new Uint8Array([1, 0]))])`);
    await ev('window.__hc.play({ after: 30 })');
    await emu('e.resume()');
    const n = Number(opt('make-free-b', '80'));
    const key = opt('make-free-key', 'b');
    for (let i = 0; i < n; i++) { await get(`/press?keys=${key}&f=4`); await get('/wait?f=40'); }
    await shot('make-free');
    const b64 = await emu('e.getState().then((b) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); })');
    writeFileSync(resolve(opt('make-free')), Buffer.from(b64, 'base64'));
    console.log(`free state: ${resolve(opt('make-free'))}`);
    finish(0);
    await new Promise(() => {});
  }
  // 1. at the cap, EXP near the next level, a huge award
  if (!flag('candy-only')) {
    const r = await scenario('atCap', { party: [{ level: cap, exp: xp(cap + 1) - 5 }] });
    verdicts.atCap = control ? r.maxLevel[0] > cap : r.maxLevel[0] === cap && r.maxExp[0] === xp(cap + 1) - 5 && !r.texts.includes('gained') && !r.texts.includes('grew') && !r.texts.includes('evolving') && r.species[0].length === 1 && r.battleFrames > 0 && r.after[0].ok;
    log('atCap', r, verdicts.atCap);
  }
  // 2. one below the cap with a Lucky Egg: up to the cap (its message is fine), never past it – no evolution
  if (!flag('candy-only')) {
    const r = await scenario('capMinus1', { party: [{ level: cap - 1, exp: xp(cap - 1), item: LUCKY_EGG }] });
    verdicts.capMinus1 = control ? r.maxLevel[0] > cap : r.maxLevel[0] === cap && r.after[0].level === cap && r.maxExp[0] < xp(cap + 1) && !r.texts.includes('evolving') && r.species[0].length === 1 && r.after[0].ok;
    log('capMinus1', r, verdicts.capMinus1);
  }
  // 3. Exp. Share: the lead below the cap fights, the holder at the cap gets nothing
  if (!flag('candy-only')) {
    const r = await scenario('share', { slots: 2, party: [{ level: cap - 4, exp: xp(cap - 4), item: 0 }, { level: cap, exp: xp(cap + 1) - 5, item: EXP_SHARE }] });
    verdicts.share = control ? r.maxLevel[1] > cap : r.maxLevel[1] === cap && r.maxExp[1] === xp(cap + 1) - 5 && r.maxExp[0] > xp(cap - 4) && r.maxLevel[0] <= cap && r.after[1].ok;
    log('share', r, verdicts.share);
  }
  result.verdicts = verdicts;

  // 4. the Rare Candy, from the bag outside a battle (a second state)
  if (opt('free')) {
    // (the state goes into the page in parts – a whole one doesn't fit into a URL)
    const free = readFileSync(resolve(opt('free'))).toString('base64');
    await ev('window.__free = ""; true');
    for (let i = 0; i < free.length; i += 3000) if (!(await ev(`window.__free += ${JSON.stringify(free.slice(i, i + 3000))}; true`))) throw new Error(`state part ${i} lost`); // (a request line under 16 KB)
    result.freeLen = await ev('[window.__free.length, atob(window.__free).length]');
    console.log('free state in the page:', JSON.stringify(result.freeLen), free.length);
    const loaded = await ev('window.__hc.em().loadState(Uint8Array.from(atob(window.__free), (c) => c.charCodeAt(0)))');
    if (!loaded) throw new Error('the overworld state didn’t load');
    const c = await capNow();
    await emu('e.pause()');
    await ev(`window.__hc.writeMon(window.__hc.em(), 0, ${JSON.stringify({ level: cap, exp: xp(cap + 1) - 5 })})`);
    await ev(`window.__hc.giveItem(window.__hc.em(), ${RARE_CANDY}, 3)`);
    await emu('e.resume()');
    result.rareCandy = { cap: c, steps: [] };
    const press = async (k, f = 6, wait = 40) => { await get(`/press?keys=${k}&f=${f}`); await get(`/wait?f=${wait}`); };
    // START → BAG (second entry, no Pokédex yet) → the items pocket's first item → USE → the first Pokémon
    const steps = flag('candy-steps') ? JSON.parse(opt('candy-steps')) : [['START', 30], ['DOWN', 20], ['A', 90], ['A', 30], ['A', 60], ['A', 120]];
    await shot('rareCandy-0-start');
    for (const [i, [k, w]] of steps.entries()) {
      await press(k, 6, w);
      result.rareCandy.steps.push([k, await ev('window.__hc.texts(window.__hc.em())')]);
      await shot(`rareCandy-step${i + 1}-${k}`);
    }
    await shot('rareCandy-1-message');
    const seen = await ev('window.__hc.texts(window.__hc.em())');
    const m = await ev('(() => { const m = window.__hc.mon(window.__hc.em(), 0); return { level: m.level, exp: m.exp }; })()');
    const left = await ev(`window.__hc.itemCount(window.__hc.em(), ${RARE_CANDY})`);
    Object.assign(result.rareCandy, { texts: seen, mon: m, candiesLeft: left });
    // (the game prints "It won't have any effect." straight from the ROM – no copy in RAM to find: the screenshot shows it;
    // what counts is the level, the EXP and the candy still in the bag)
    verdicts.rareCandy = control ? m.level > cap && left < 3 : m.level === cap && m.exp === xp(cap + 1) - 5 && left === 3;
    console.log(`${G.name} ${control ? 'CONTROL ' : ''}rareCandy: ${verdicts.rareCandy ? 'PASS' : 'FAIL'} – level ${m.level}, candies ${left}, texts ${JSON.stringify(result.rareCandy.steps)}`);
    for (let i = 0; i < 8; i++) await press('B', 4, 20);
  }
  await shot('z-end');
  finish(Object.values(verdicts).every(Boolean) ? 0 : 1);
} catch (err) {
  console.error(err);
  result.error = String(err?.stack || err);
  finish(2);
}
