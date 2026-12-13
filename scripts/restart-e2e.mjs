// End-to-end check of "a partner started a new attempt → Join" (ticket #69) in the real app: two souldew servers with
// scratch data folders (two players on this computer), one SoulLink run (built on A, joined on B), both pages in
// Electron (hidden, muted). B plays its game; A's run fails (as live tracking writes a wipe), A starts the new attempt
// from the "Run failed" notice; B gets the offer and presses Join. Then: what is open on B (every dialog), where B is,
// whether the game is closed, and whether B's page still reacts to a real click. Writes result.json and screenshots to
// --out. Never commit ROMs, saves or screenshots.
//   node scripts/restart-e2e.mjs --rom <game> --data <scratch dir> --out <dir> [--port-base 7481] [--no-play] [--browser]
//        [--b-restart]  (B also presses "New attempt …" in its notice before A's offer arrives)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, copyFileSync, constants as fsConstants } from 'node:fs';
import { join, basename, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (n, d = null) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const flag = (n) => args.includes(`--${n}`);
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

async function main() {
  const { app, BrowserWindow } = await import('electron');
  const data = resolve(opt('data'));
  const out = resolve(opt('out'));
  mkdirSync(out, { recursive: true });
  const rom = resolve(opt('rom'));
  const portBase = Number(opt('port-base', '7481'));
  const result = { checks: {}, console: [] };
  const servers = [];
  const profiles = [['A', 'Sam', portBase], ['B', 'Tim', portBase + 1]].map(([id, name, port]) => {
    const dir = join(data, id);
    const lib = join(dir, 'roms');
    mkdirSync(lib, { recursive: true });
    copyFileSync(rom, join(lib, basename(rom)), fsConstants.COPYFILE_FICLONE);
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ onboarded: true, lang: 'en', playerName: name, libraryFolders: [lib], bootAnimation: false, sounds: false, nativeCore: !flag('browser'), whatsNewSeen: '9.9.9' }));
    const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1', SLS_DATA_DIR: dir, PORT: String(port), NO_OPEN: '1', SLS_E2E: '1', SOULDEW_LINK_ICE: 'off' };
    const p = spawn(process.execPath, [join(root, 'server', 'index.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    p.stderr.on('data', (d) => process.stderr.write(`[${id}] ${d}`));
    servers.push(p);
    return { id, name, port, base: `http://127.0.0.1:${port}` };
  });
  const finish = (code) => {
    writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 2));
    for (const p of servers) p.kill();
    app.exit(code);
  };
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => finish(130));
  const api = async (pr, path, body) => {
    const r = await fetch(pr.base + path, { method: body !== undefined ? 'POST' : 'GET', headers: { 'x-soullink': '1', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const t = await r.text();
    if (!r.ok) throw new Error(`${pr.id} ${path}: ${r.status} ${t.slice(0, 300)}`);
    try { return JSON.parse(t); } catch { return t; }
  };
  const log = (...a) => console.log('[r69]', ...a);
  try {
    for (const pr of profiles) for (let i = 0; i < 150; i++) { try { await api(pr, '/api/status'); break; } catch { await sleep(200); } }
    const [A, B] = profiles;
    const libA = await api(A, '/api/library');
    const romA = libA.roms[0];
    const built = await api(A, '/api/runs/build', { romId: romA.id, randomize: false, mode: 'soullink', players: { p1: { name: 'Sam' }, p2: { name: 'Tim' } }, buildFor: ['p1'], gameId: romA.gameId, name: 'Restart test', rules: {} });
    const runId = built.manifest.id;
    const run = await api(A, `/api/runs/${runId}`);
    const pack = run.manifest?.pack || run.pack;
    const imported = await api(B, '/api/runs/import', { pack });
    const libB = await api(B, '/api/library');
    await api(B, '/api/runs/build', { runId: imported.id, romId: libB.roms[0].id, randomize: false, values: {}, seeds: {}, players: pack.players, buildFor: ['p2'], name: pack.name, mode: 'soullink', expectedOutputs: pack.outputs, gameId: libB.roms[0].gameId });
    log('run', runId);

    const wins = profiles.map((pr) => {
      const w = new BrowserWindow({ width: 1200, height: 800, show: false, webPreferences: { partition: `r69-${pr.id}`, backgroundThrottling: false } });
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
    const shot = async (name) => {
      for (let i = 0; i < 2; i++) writeFileSync(join(out, `${name}-${profiles[i].id}.png`), (await wins[i].webContents.capturePage()).toPNG());
    };
    // what's open on a page: every open <dialog> (title, buttons, size), the :modal one, the address
    const state = (i) => ev(i, `JSON.stringify({ hash: location.hash, modal: (() => { const m = document.querySelector('dialog:modal'); return m ? (m.querySelector('h2')?.textContent || '(no title)') + ' ' + m.getBoundingClientRect().width + 'x' + m.getBoundingClientRect().height : null; })(),
      dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => ({ title: d.querySelector('h2')?.textContent || null, modal: d.matches(':modal'), size: [Math.round(d.getBoundingClientRect().width), Math.round(d.getBoundingClientRect().height)], buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim() + (b.disabled ? ' [disabled]' : '')).filter(Boolean) })),
      session: !!document.querySelector('.session'), alerts: [...document.querySelectorAll('[role=alert]')].map((x) => x.textContent.slice(0, 200)) })`).then(JSON.parse);
    const click = (i, text) => ev(i, `(() => { const ds = [...document.querySelectorAll('dialog[open]')]; const d = ds.find((x) => x.matches(':modal')) || ds.at(-1);
      const b = [...(d || document).querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(text)}) && !x.disabled); if (!b) return false; b.click(); return true; })()`);
    // a real click (input event) on the rail's "Library": does the page react?
    const reacts = async (i) => {
      const before = await ev(i, 'location.hash');
      const p = JSON.parse(await ev(i, `(() => { const a = document.querySelector('.nav a[href="#/library"]') || document.querySelector('.nav a'); const r = a.getBoundingClientRect(); return JSON.stringify({ x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), href: a.getAttribute('href') }); })()`));
      wins[i].webContents.sendInputEvent({ type: 'mouseMove', x: p.x, y: p.y });
      wins[i].webContents.sendInputEvent({ type: 'mouseDown', x: p.x, y: p.y, button: 'left', clickCount: 1 });
      wins[i].webContents.sendInputEvent({ type: 'mouseUp', x: p.x, y: p.y, button: 'left', clickCount: 1 });
      await sleep(800);
      const after = await ev(i, 'location.hash');
      return { before, after, target: p.href, reacted: before !== after || after === p.href };
    };

    await until('B linked to A', () => ev(1, 'window.__slLink?.sync?.linkDirect("p1")'), 180000);
    log('linked');
    if (!flag('no-play')) {
      await ev(1, `location.hash = '#/play?run=${runId}'; true`);
      await until('B\'s game runs', () => ev(1, `(() => { const f = document.querySelector('iframe'); return !!f?.contentWindow?.__emu?.ready || !!document.querySelector('.session canvas'); })()`), 120000).catch((e) => log('game', e.message));
      await sleep(4000);
      log('B playing', JSON.stringify(await state(1)));
    }
    // A's run fails (a wipe – as live tracking writes it): the notice on both pages
    await ev(0, `(() => { const d = window.__slLink.sync.doc; d.set('run:status', { state: 'failed', at: Date.now(), by: 'p1', auto: true, note: null, reason: 'wipe' }); return true; })()`);
    await until('notice on A', async () => (await state(0)).dialogs.some((d) => /failed/i.test(d.title || '')), 20000);
    await until('notice on B', async () => (await state(1)).dialogs.some((d) => /failed/i.test(d.title || '')), 30000);
    result.notice = { A: await state(0), B: await state(1) };
    await shot('01-notice');
    if (flag('b-restart')) {
      await click(1, 'New attempt');
      await sleep(500);
      result.bRestart = await state(1);
    }
    // A: "New attempt …" → "Start new attempt"
    await click(0, 'New attempt');
    await sleep(600);
    await click(0, 'Start new attempt');
    log('A building');
    await until('A switched to the new run', async () => !(await state(0)).dialogs.some((d) => /attempt/i.test(d.title || '')), 180000);
    // B: the offer
    await until('offer on B', async () => (await state(1)).dialogs.some((d) => /started a new attempt/i.test(d.title || '')), 60000);
    result.offer = await state(1);
    await shot('02-offer');
    await click(1, 'Join');
    log('B joins');
    const t0 = Date.now();
    const seen = [];
    for (let k = 0; k < 30; k++) {
      await sleep(500);
      const s = await state(1);
      const sig = JSON.stringify(s);
      if (seen.at(-1)?.sig !== sig) seen.push({ ms: Date.now() - t0, sig, s });
      if (k === 6) await shot('03-after-join');
    }
    result.afterJoin = seen.map((x) => ({ ms: x.ms, ...x.s }));
    await shot('04-end');
    result.reactsB = await reacts(1);
    result.reactsA = await reacts(0);
    result.final = { A: await state(0), B: await state(1) };
    // what a player needs: B ends up on the new run's join page with nothing in the way, the old game closed
    result.checks.noDialogLeft = result.final.B.dialogs.length === 0 && result.afterJoin.at(-1).dialogs.length === 0;
    result.checks.onJoinPage = result.afterJoin.at(-1).hash === '#/soullink?join=';
    result.checks.gameClosed = !result.afterJoin.at(-1).session;
    result.checks.bReacts = result.reactsB.reacted;
    await shot('05-final');
    log('done', JSON.stringify(result.checks));
    finish(Object.values(result.checks).every(Boolean) ? 0 : 1);
  } catch (e) {
    result.error = String(e.stack || e);
    log('ERROR', e.message);
    finish(1);
  }
}
