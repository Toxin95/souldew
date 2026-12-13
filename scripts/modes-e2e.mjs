#!/usr/bin/env node
// End-to-end check of the challenge modes in a real SoulLink (docs/MULTIPLAYER.md › "Challenge modes"): two souldew
// servers with scratch data folders (Sam hosts, Tim joins – two players on this computer), a run built with Hardcore
// Roulette, the Bomb and Random link on, both pages in Electron (hidden, muted), both playing their own copy of a Gen 3
// game in the fast player from the same save state. Each game's party is filled to six the way a catch fills it (an
// encrypted party write: five more Pokémon met on five different routes, the player's own OT) – live tracking files
// them, so both teams hold six linked pairs. Then:
//   1. the host's app spins the roulette ("full") and places the bomb – Tim's app must hold the same draws, signed by
//      the host's key (checked here with shared/hostrules.mjs), and refuse a forged one
//   2. a Pokémon of Sam's that is neither the pick nor the carrier faints in Sam's game (its HP set to 0): the pair dies
//      on both computers, the host draws the Random link, Tim's victim moves – the same on both
//   3. the bomb's carrier faints in Tim's game: the bomb goes off, the run is over ("bomb") on both, the run-over
//      notice with the blame verdict on both
//   4. Sam plays on; the host places a new bomb; the roulette's pick faints in Sam's game → run over ("roulette")
// Screenshots of both windows go to --out (boards, play views, the notices, the Stream page's mode widgets); checks to
// <out>/result.json. Never commit ROMs, saves, states or screenshots.
//
//   node scripts/modes-e2e.mjs --rom <gen 3 game.gba> --state <overworld state, one Pokémon in the party> --data <dir> --out <dir> [--port-base 7491]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, copyFileSync, constants as fsConstants } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (n, d = null) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

if (!process.versions.electron) {
  const electron = (await import('electron')).default;
  const p = spawn(electron, [fileURLToPath(import.meta.url), ...args], { stdio: 'inherit' });
  p.on('exit', (c) => process.exit(c ?? 1));
} else {
  const { app } = await import('electron');
  app.commandLine.appendSwitch('mute-audio');
  app.setPath('userData', join(resolve(opt('data')), 'electron'));
  app.dock?.hide?.();
  app.on('window-all-closed', () => {});
  app.whenReady().then(main);
}

// the games' RAM (pokeemerald / pokefirered): the party, its count, the SaveBlock2 pointer (the player's OT id)
const GAMES = {
  BPEE: { name: 'Emerald', party: 0x020244ec, count: 0x020244e9 },
  BPRE: { name: 'FireRed', party: 0x02024284, count: 0x02024029 },
  BPGE: { name: 'LeafGreen', party: 0x02024284, count: 0x02024029 },
};
// five more Pokémon (internal = national number below 252), each met on another route (Gen 3 map sections 0x11… =
// Route 102 …) – different evolution lines, so the dupes clause takes every one of them
const EXTRA = [[25, 0x11, 'PIKACHU'], [43, 0x12, 'ODDISH'], [41, 0x13, 'ZUBAT'], [74, 0x1a, 'GEODUDE'], [129, 0x1f, 'MAGIKARP']];

const PAGE = (G) => `window.__me2e = (() => {
  const G = ${JSON.stringify(G)};
  const ORD = ['GAEM','GAME','GEAM','GEMA','GMAE','GMEA','AGEM','AGME','AEGM','AEMG','AMGE','AMEG','EGAM','EGMA','EAGM','EAMG','EMGA','EMAG','MGAE','MGEA','MAGE','MAEG','MEGA','MEAG'];
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const p32 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; b[o + 2] = (v >>> 16) & 255; b[o + 3] = (v >>> 24) & 255; };
  const name = (s) => { const out = new Array(10).fill(0xff); [...s].slice(0, 10).forEach((c, i) => { out[i] = c >= 'A' && c <= 'Z' ? 0xbb + c.charCodeAt(0) - 65 : 0; }); return out; };
  const em = () => document.querySelector('iframe[src^="/playernative.html"]').contentWindow.__emu;
  // the four 12-byte blocks of a party struct, decrypted, by letter
  function blocks(raw) {
    const pid = u32(raw, 0), key = (pid ^ u32(raw, 4)) >>> 0;
    const d = raw.slice(32, 80);
    for (let i = 0; i < 48; i += 4) p32(d, i, (u32(d, i) ^ key) >>> 0);
    const o = ORD[pid % 24];
    return Object.fromEntries([...'GAEM'].map((L) => [L, d.slice(o.indexOf(L) * 12, o.indexOf(L) * 12 + 12)]));
  }
  function build(raw, B, pid) {
    const out = raw.slice();
    p32(out, 0, pid);
    const key = (pid ^ u32(out, 4)) >>> 0;
    const o = ORD[pid % 24];
    const d = new Uint8Array(48);
    for (const L of 'GAEM') d.set(B[L], o.indexOf(L) * 12);
    let sum = 0;
    for (let i = 0; i < 48; i += 2) sum = (sum + u16(d, i)) & 0xffff;
    out[28] = sum & 255; out[29] = sum >> 8;
    for (let i = 0; i < 48; i += 4) p32(out, 32 + i, (u32(d, i) ^ key) >>> 0);
    return out;
  }
  // the party to six: copies of the lead with another PID, species, nickname and catch route
  async function fill(extra) {
    const e = em();
    const lead = e.read(G.party, 100);
    const B0 = blocks(lead);
    const pid0 = u32(lead, 0);
    const writes = [];
    extra.forEach(([species, met, nick], i) => {
      const B = { G: B0.G.slice(), A: B0.A.slice(), E: B0.E.slice(), M: B0.M.slice() };
      B.G[0] = species & 255; B.G[1] = species >> 8; B.G[2] = 0; B.G[3] = 0;
      B.M[1] = met;
      const raw = build(lead, B, (pid0 + 0x01010101 * (i + 1) + 7 * i) >>> 0);
      raw.set(name(nick), 8);
      writes.push(e.writeChecked(G.party + 100 * (i + 1), raw));
    });
    writes.push(e.writeChecked(G.count, new Uint8Array([1 + extra.length])));
    return (await Promise.all(writes)).every(Boolean);
  }
  const hpOf = (i) => u16(em().read(G.party + 100 * i, 100), 86);
  const faint = (i) => em().writeChecked(G.party + 100 * i + 86, new Uint8Array([0, 0]));
  const species = (i) => u16(blocks(em().read(G.party + 100 * i, 100)).G, 0);
  return { fill, hpOf, faint, species };
})(); true`;

async function main() {
  const { app, BrowserWindow } = await import('electron');
  const { verifyHostDraw } = await import('../shared/hostrules.mjs');
  const data = resolve(opt('data'));
  const out = resolve(opt('out'));
  mkdirSync(out, { recursive: true });
  const rom = resolve(opt('rom'));
  const stateFile = resolve(opt('state'));
  const code = readFileSync(rom).subarray(0xac, 0xb0).toString('latin1');
  const G = GAMES[code];
  if (!G) throw new Error(`not a game this test knows: ${code}`);
  const portBase = Number(opt('port-base', '7491'));
  const result = { game: G.name, checks: {}, steps: {}, console: [] };
  const servers = [];
  const profiles = [['A', 'Sam', portBase], ['B', 'Tim', portBase + 1]].map(([id, name, port]) => {
    const dir = join(data, id);
    const lib = join(dir, 'roms');
    mkdirSync(lib, { recursive: true });
    copyFileSync(rom, join(lib, basename(rom)), fsConstants.COPYFILE_FICLONE);
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ onboarded: true, lang: 'en', playerName: name, libraryFolders: [lib], bootAnimation: false, sounds: false, nativeCore: true, whatsNewSeen: '9.9.9', discordActivity: false }));
    const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', SLS_DATA_DIR: dir, PORT: String(port), NO_OPEN: '1', SLS_E2E: '1', SOULDEW_LINK_ICE: 'off' };
    const p = spawn(process.execPath, [join(root, 'server', 'index.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stderr.on('data', (d) => process.stderr.write(`[${id}] ${d}`));
    servers.push(p);
    return { id, name, port, base: `http://127.0.0.1:${port}` };
  });
  const finish = (c) => {
    writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 2));
    for (const p of servers) p.kill();
    app.exit(c);
  };
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => finish(130));
  const api = async (pr, path, body) => {
    const r = await fetch(pr.base + path, { method: body !== undefined ? 'POST' : 'GET', headers: { 'x-soullink': '1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const t = await r.text();
    if (!r.ok) throw new Error(`${pr.id} ${path}: ${r.status} ${t.slice(0, 300)}`);
    try { return JSON.parse(t); } catch { return t; }
  };
  const log = (...a) => console.log('[modes]', ...a);
  const check = (name, ok, detail) => { result.checks[name] = !!ok; if (detail !== undefined) result.steps[name] = detail; log(ok ? 'PASS' : 'FAIL', name, detail !== undefined ? JSON.stringify(detail).slice(0, 300) : ''); };
  try {
    for (const pr of profiles) for (let i = 0; i < 150; i++) { try { await api(pr, '/api/status'); break; } catch { await sleep(200); } }
    const [A, B] = profiles;
    const libA = await api(A, '/api/library');
    const romA = libA.roms[0];
    const rules = { roulette: true, rouletteRespin: true, bomb: true, bombBlast: 'run', randomLink: true };
    const built = await api(A, '/api/runs/build', { romId: romA.id, randomize: false, mode: 'soullink', players: { p1: { name: 'Sam' }, p2: { name: 'Tim' } }, buildFor: ['p1'], gameId: romA.gameId, name: 'Modes test', rules });
    const runId = built.manifest.id;
    const run = await api(A, `/api/runs/${runId}`);
    const pack = run.manifest?.pack || run.pack;
    result.packFormat = pack?.format ?? pack?.v ?? null;
    const imported = await api(B, '/api/runs/import', { pack });
    const libB = await api(B, '/api/library');
    await api(B, '/api/runs/build', { runId: imported.id, romId: libB.roms[0].id, randomize: false, values: {}, seeds: {}, players: pack.players, buildFor: ['p2'], name: pack.name, mode: 'soullink', expectedOutputs: pack.outputs, gameId: libB.roms[0].gameId });
    log('run', runId);

    const wins = profiles.map((pr) => {
      const w = new BrowserWindow({ width: 1280, height: 860, show: false, webPreferences: { partition: `modes-${pr.id}`, backgroundThrottling: false } });
      w.webContents.setAudioMuted(true);
      w.webContents.on('console-message', (e) => {
        if (e.level === 'warning' || e.level === 'error') result.console.push(`${pr.id} ${e.level}: ${String(e.message).slice(0, 400)}`);
      });
      w.loadURL(`${pr.base}/#/soullink?run=${runId}`);
      return w;
    });
    const ev = (i, js) => wins[i].webContents.executeJavaScript(js, true);
    for (const [i, s] of [[0, 'p1'], [1, 'p2']]) {
      await new Promise((r) => (wins[i].webContents.isLoading() ? wins[i].webContents.once('did-finish-load', r) : r()));
      await ev(i, `localStorage.setItem(${JSON.stringify(`sl-me-${runId}`)}, ${JSON.stringify(JSON.stringify(s))}); localStorage.setItem('sl-e2e', 'true'); location.reload(); true`);
    }
    await sleep(2500);
    const until = async (what, fn, ms = 120000) => {
      const t = Date.now();
      for (;;) {
        const v = await fn().catch(() => null);
        if (v) return v;
        if (Date.now() - t > ms) throw new Error(`timeout: ${what}`);
        await sleep(300);
      }
    };
    const shot = async (name, which = [0, 1]) => {
      for (const i of which) writeFileSync(join(out, `${name}-${profiles[i].id}.png`), (await wins[i].webContents.capturePage()).toPNG());
    };
    const docGet = (i, key) => ev(i, `JSON.stringify(window.__slLink?.sync?.doc?.get(${JSON.stringify(key)}, null) ?? null)`).then(JSON.parse);
    const entry = (i, key) => ev(i, `JSON.stringify(window.__slLink?.sync?.doc?.entries?.[${JSON.stringify(key)}] ?? null)`).then(JSON.parse);
    const scan = (i, prefix) => ev(i, `JSON.stringify(window.__slLink?.sync?.doc?.scan(${JSON.stringify(prefix)}) ?? {})`).then(JSON.parse);
    const dialogs = (i) => ev(i, `JSON.stringify([...document.querySelectorAll('dialog[open]')].map((d) => ({ title: d.querySelector('h2')?.textContent || null, text: d.innerText.slice(0, 900) })))`).then(JSON.parse);
    const click = (i, text) => ev(i, `(() => { const ds = [...document.querySelectorAll('dialog[open]')]; const d = ds.find((x) => x.matches(':modal')) || ds.at(-1);
      if (!d) return false; // (only in a dialog: the play view has a "Close" of its own – it closes the game)
      const b = [...d.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(text)}) && !x.disabled); if (!b) return false; b.click(); return true; })()`);
    const go = async (i, hash) => { await ev(i, `location.hash = ${JSON.stringify(hash)}; true`); await sleep(1500); };

    await until('B linked to A', () => ev(1, 'window.__slLink?.sync?.linkDirect("p1")'), 180000);
    log('linked');
    const hostKey = await ev(0, 'window.__slLink.sync.doc.hostKey');
    check('hostKeyKnownToB', hostKey && hostKey === (await ev(1, 'window.__slLink.sync.doc.hostKey')), { hostKey });
    const rulesB = await docGet(1, 'rules');
    check('rulesSignedOnB', rulesB?.roulette === true && rulesB?.bomb === true && rulesB?.randomLink === true && !!rulesB?.sig, { roulette: rulesB?.roulette, bomb: rulesB?.bomb, randomLink: rulesB?.randomLink, signed: !!rulesB?.sig });

    // both play their game, from the same state; the party filled to six
    const FRAME = 'document.querySelector(\'iframe[src^="/playernative.html"]\')';
    const emu = (i, js) => ev(i, `(() => { const f = ${FRAME}; const e = f?.contentWindow?.__emu; return e ? (${js}) : null; })()`);
    const stateBytes = JSON.stringify([...readFileSync(stateFile)]);
    for (const i of [0, 1]) {
      await go(i, `#/play?run=${runId}`);
      await until(`${profiles[i].id}'s game runs`, () => emu(i, 'e.ready'), 180000);
      await sleep(1500);
      await emu(i, `e.loadState(new Uint8Array(${stateBytes}))`);
      await ev(i, PAGE(G));
    }
    await sleep(4000);
    for (const i of [0, 1]) check(`partyFilled${profiles[i].id}`, await ev(i, `window.__me2e.fill(${JSON.stringify(EXTRA)})`));
    // live tracking files the five catches, both teams link up – six pairs
    const linked = await until('six linked pairs on both', async () => {
      const pa = await docGet(0, 'party:p1'), pb = await docGet(1, 'party:p2');
      const pa2 = await docGet(1, 'party:p1'), pb2 = await docGet(0, 'party:p2');
      return pa?.length === 6 && pb?.length === 6 && pa2?.length === 6 && pb2?.length === 6 ? { p1: pa, p2: pb } : null;
    }, 120000);
    result.steps.parties = linked;
    await shot('01-play-six');

    // 1. the host's draws: roulette ("full") and the bomb – the same on B, signed by the host's key
    const pick = await until('roulette spun (A)', () => docGet(0, 'draw:roulette').then((v) => (v?.area ? v : null)), 60000);
    const bomb = await until('bomb placed (A)', () => docGet(0, 'draw:bomb').then((v) => (v?.area ? v : null)), 60000);
    await sleep(800);
    await shot('02-play-spin');
    const pickB = await until('roulette on B', () => entry(1, 'draw:roulette').then((e) => (e?.v?.area ? e : null)), 30000);
    const bombB = await until('bomb on B', () => entry(1, 'draw:bomb').then((e) => (e?.v?.area ? e : null)), 30000);
    check('rouletteSameOnB', pickB.v.area === pick.area && pickB.v.seq === pick.seq && pick.reason === 'full', { area: pick.area, reason: pick.reason, cands: pick.cands?.length });
    check('bombSameOnB', bombB.v.area === bomb.area && bombB.v.seq === bomb.seq, { area: bomb.area });
    check('rouletteSignatureVerifies', (await verifyHostDraw(runId, hostKey, 'draw:roulette', pickB.v, pickB.t)) === true);
    check('bombSignatureVerifies', (await verifyHostDraw(runId, hostKey, 'draw:bomb', bombB.v, bombB.t)) === true);
    const forged = { ...pickB.v, area: pick.cands.find((a) => a !== pick.area) };
    check('forgedDrawFails', (await verifyHostDraw(runId, hostKey, 'draw:roulette', forged, pickB.t)) === false);
    check('forgedDrawRefusedByBsGuard', (await ev(1, `Promise.resolve(window.__slLink.sync.doc.guard('draw:roulette', { v: ${JSON.stringify(forged)}, t: ${pickB.t} })).then((r) => r)`)) === false);
    // the play view's run strip: the pick and the carrier on both
    const strip = (i) => ev(i, `JSON.stringify([...document.querySelectorAll('.mm-rs')].map((x) => x.textContent.trim()))`).then(JSON.parse);
    const stripA = await strip(0), stripB = await strip(1);
    check('stripShowsModes', stripA.some((s) => /Roulette/.test(s)) && stripA.some((s) => /Bomb/.test(s)) && stripB.some((s) => /Roulette/.test(s)) && stripB.some((s) => /Bomb/.test(s)), { A: stripA, B: stripB });
    // the spin seen ("Got it"): the play view with the pick and the carrier marked
    for (const i of [0, 1]) await click(i, 'Got it');
    await sleep(1500);
    await shot('02b-play-markers');
    // the boards
    for (const i of [0, 1]) await go(i, `#/soullink?run=${runId}`);
    await sleep(1500);
    await shot('03-board-draws');
    for (const i of [0, 1]) await click(i, 'Got it');
    await sleep(1200);
    await shot('03b-board-modes');

    const partyA = linked.p1;
    // 2. a Pokémon of Sam's dies that is neither the pick nor the carrier → Random link draws a victim in Tim's team
    const d1 = partyA.find((a) => a !== pick.area && a !== bomb.area);
    for (const i of [0, 1]) await go(i, `#/play?run=${runId}`);
    await sleep(1500);
    await ev(0, `window.__me2e.faint(${partyA.indexOf(d1)})`);
    const dead1 = await until('pair dead on B', () => docGet(1, `pair:${d1}`).then((p) => (p?.state === 'dead' ? p : null)), 60000);
    const link = await until('random link drawn (B)', () => entry(1, `draw:link:${d1}`).then((e) => (e?.v?.victims ? e : null)), 60000);
    check('death1OnBothAndLinked', dead1.by === 'p1' && !!link.v.victims.p2, { area: d1, victim: link.v.victims.p2?.area, relink: dead1.relink });
    check('linkSignatureVerifies', (await verifyHostDraw(runId, hostKey, `draw:link:${d1}`, link.v, link.t)) === true);
    await sleep(3000);
    const v = link.v.victims.p2;
    const encA = await scan(0, 'enc:'), encB = await scan(1, 'enc:');
    const keysOf = (m) => Object.fromEntries(Object.entries(m).map(([k, x]) => [k, x?.key ?? null]));
    const ka = keysOf(encA), kb = keysOf(encB);
    const diff = [...new Set([...Object.keys(ka), ...Object.keys(kb)])].filter((k) => ka[k] !== kb[k]).map((k) => [k, ka[k], kb[k]]);
    const here = encB[`${d1}:p2`] ?? encB[`enc:${d1}:p2`], there = encB[`${v.area}:p2`] ?? encB[`enc:${v.area}:p2`];
    check('linkMovedTheSameOnBoth', !diff.length && here?.key === v.xEnc?.key && there?.key === v.bEnc?.key, { victimArea: v.area, victim: v.xEnc?.species, survivor: v.bEnc?.species, diff, here: here?.species, there: there?.species, sampleKeys: Object.keys(encB).slice(0, 3) });
    const status1 = await docGet(1, 'run:status');
    const expect1 = v.area === pick.area ? 'roulette' : v.area === bomb.area ? 'bomb' : null;
    check('death1Verdict', (status1?.reason ?? null) === expect1 && JSON.stringify(await docGet(0, 'run:status')) === JSON.stringify(status1), { expected: expect1, got: status1?.reason ?? null });
    await shot('04-play-after-link');
    result.steps.feed = Object.values(await scan(1, 'feed:')).filter((x) => x?.type === 'mode' || x?.type === 'death').map((x) => x.msg?.k || x.msg).slice(-8);

    // a team member of `slot` faints in that player's game: the Pokémon of the encounter at `area` (found by species –
    // Random link moves encounters between areas, the game's party order stays)
    const faintAt = async (i, slot, area) => {
      const enc = await docGet(i, `enc:${area}:${slot}`);
      // (the game's own species index: the national number below 252, the Hoenn starters' lines 25 above theirs)
      const internal = enc?.species >= 252 && enc.species <= 260 ? enc.species + 25 : Number(enc?.species);
      const idx = await ev(i, `(() => { const e = window.__me2e; for (let k = 0; k < 6; k++) if (e.species(k) === ${internal} && e.hpOf(k) > 0) return k; return -1; })()`);
      if (idx < 0) throw new Error(`no living ${enc?.species} in ${slot}'s party for ${area}`);
      await ev(i, `window.__me2e.faint(${idx})`);
      return { area, species: enc?.species, slot: idx };
    };
    const ended = async (what) => {
      const sA = await until(`run over on A (${what})`, () => docGet(0, 'run:status').then((x) => (x?.state === 'failed' ? x : null)), 60000);
      const sB = await until(`run over on B (${what})`, () => docGet(1, 'run:status').then((x) => (x?.state === 'failed' ? x : null)), 60000);
      return { A: sA.reason, B: sB.reason, by: sB.by };
    };
    const hasBlame = (ds, re) => ds.some((d) => /failed/i.test(d.title || '') && /Who messed up/.test(d.text) && re.test(d.text));
    const playOn = async (name) => {
      for (let k = 0; k < 20 && !(await click(0, 'Mistake – play on')); k++) await sleep(500);
      const ok = await until('run open again on both', async () => ((await docGet(0, 'run:status')) === null && (await docGet(1, 'run:status')) === null), 30000).catch(() => false);
      check(`playOn${name}`, ok);
      for (const i of [0, 1]) await click(i, 'Close').catch(() => {});
      // (the run's end paused both games – web/views/play.mjs – the players press play again)
      for (const i of [0, 1]) await emu(i, 'e.resume()').catch(() => {});
      await sleep(1500);
    };
    const deadNow = async (area) => (await docGet(0, `pair:${area}`))?.state === 'dead';
    if (expect1) {
      await sleep(2500);
      const re = expect1 === 'bomb' ? /bomb/i : /roulette/i;
      const na = await dialogs(0), nb = await dialogs(1);
      check('death1NoticeWithBlameOnBoth', hasBlame(na, re) && hasBlame(nb, re), { A: na.map((d) => d.text.slice(0, 200)), B: nb.map((d) => d.text.slice(0, 200)) });
      await shot(`05a-notice-${expect1}`);
      await playOn('AfterDeath1');
    }
    // 3. the bomb's carrier faints in Tim's game → the bomb goes off (or the roulette, when the carrier is the pick too)
    const bombNow = await until('a living carrier', async () => { const b = await docGet(0, 'draw:bomb'); return b?.area && !(await deadNow(b.area)) ? b : null; }, 60000);
    const pick3 = await docGet(0, 'draw:roulette');
    result.steps.bombFaint = await faintAt(1, 'p2', bombNow.area);
    const want3 = pick3?.area === bombNow.area ? 'roulette' : 'bomb';
    const e3 = await ended('bomb');
    check('bombEndsRunOnBoth', e3.A === want3 && e3.B === want3, { ...e3, expected: want3, area: bombNow.area });
    await sleep(2500);
    const na = await dialogs(0), nb = await dialogs(1);
    check('noticeWithBlameOnBoth', hasBlame(na, want3 === 'bomb' ? /bomb/i : /roulette/i) && hasBlame(nb, want3 === 'bomb' ? /bomb/i : /roulette/i), { A: na.map((d) => d.text.slice(0, 300)), B: nb.map((d) => d.text.slice(0, 300)) });
    await shot('05-notice-bomb');
    // 4. play on: the host places a new bomb (its carrier is dead); then the roulette's pick dies → over by the roulette
    await playOn('AfterBomb');
    const bomb2 = await until('new bomb (A)', () => docGet(0, 'draw:bomb').then((x) => (x?.seq > bombNow.seq ? x : null)), 60000);
    await sleep(1500);
    check('newBombAfterPlayOn', bomb2.area !== bombNow.area && (await entry(1, 'draw:bomb'))?.v?.seq === bomb2.seq, { from: bombNow.area, to: bomb2.area, kind: bomb2.kind });
    const pick4 = await until('a living pick', async () => { const r = await docGet(0, 'draw:roulette'); return r?.area && !(await deadNow(r.area)) ? r : null; }, 60000);
    result.steps.pickFaint = await faintAt(0, 'p1', pick4.area);
    const e4 = await ended('roulette');
    check('rouletteEndsRunOnBoth', e4.A === 'roulette' && e4.B === 'roulette', { ...e4, area: pick4.area, respun: pick4.seq !== pick.seq });
    await sleep(2500);
    await shot('06-notice-roulette');
    // the boards after the end: the banner with the blame account (both), the Stream page's mode widgets (A)
    for (const i of [0, 1]) { await click(i, 'To the board').catch(() => {}); await go(i, `#/soullink?run=${runId}`); }
    await sleep(2000);
    const banner = (i) => ev(i, `(() => { const b = document.querySelector('.run-banner'); return b ? b.innerText : null; })()`);
    const bA = await banner(0), bB = await banner(1);
    check('boardBannerShowsBlame', /Who messed up/.test(bA || '') && /Who messed up/.test(bB || ''), { A: (bA || '').slice(0, 300), B: (bB || '').slice(0, 300) });
    await shot('07-board-ended');
    await ev(0, `(() => { const t = [...document.querySelectorAll('[role=tab]')].find((x) => /Rules/.test(x.textContent)); t?.click(); return !!t; })()`);
    await sleep(1200);
    await shot('08-board-rules', [0]);
    await go(0, `#/stream?run=${runId}`);
    await sleep(3000);
    await shot('09-stream', [0]);
    await ev(0, `(() => { const h = [...document.querySelectorAll('h2,h3')].find((x) => /Challenge modes/i.test(x.textContent)); h?.scrollIntoView(); return !!h; })()`);
    await sleep(1500);
    await shot('10-stream-modes', [0]);
    result.ok = Object.values(result.checks).every(Boolean);
    log('done', result.ok ? 'ALL PASS' : 'SOME FAILED');
    finish(result.ok ? 0 : 1);
  } catch (e) {
    result.error = String(e.stack || e);
    log('ERROR', e.message);
    finish(1);
  }
}
