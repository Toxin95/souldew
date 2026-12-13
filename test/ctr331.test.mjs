// 3.3.1, 3DS: "auto" retries Vulkan after an update (#97, #98 – an NVIDIA card stuck on the slow Software renderer since
// 3.0.1's crash), a .cia goes to Azahar instead of the built-in player (which can't start it), and the "no picture"
// text names the common causes first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { cia, cci } from './fixtures/ctr.mjs';

const TMP = mkdtempSync(join(tmpdir(), 'sls-ctr331-'));
test.after(() => rmSync(TMP, { recursive: true, force: true }));
process.env.SLS_DATA_DIR = join(TMP, 'data');
process.env.SLS_TOOLS_DIR = join(TMP, 'tools');
const { PLATFORM_DIR } = await import('../server/lib/ctr.mjs');
const { LIBRARY_DIR, CONFIG_PATH } = await import('../server/lib/paths.mjs');
const { gpuKey, memoKey } = await import('../server/lib/ctrrenderer.mjs');
const { ctrInstallOnly, CTR_EXTENSIONS, CTR_BOOTABLE } = await import('../shared/ctr.mjs');
const { souldewVersion } = await import('../server/lib/liveruns.mjs');
const LANGS = ['en', 'de', 'fr', 'es', 'it'];
const dict = (lang) => JSON.parse(readFileSync(new URL(`../web/i18n/${lang}.json`, import.meta.url), 'utf8'));

// stand-in 3DS tools (empty files: no host really runs)
const tools = join(TMP, 'tools', 'ctr', PLATFORM_DIR);
mkdirSync(tools, { recursive: true });
for (const f of ['ctrhost', 'ctrhost.exe', 'azahar_libretro.dylib', 'azahar_libretro.dll', 'azahar_libretro.so', 'libMoltenVK.dylib', 'vulkan-1.dll', 'libvulkan.so.1']) writeFileSync(join(tools, f), '');

async function withServer(fn) {
  const { startServer } = await import('../server/app.mjs');
  const { server, url } = await startServer({ port: 0, background: false });
  const get = (path) => fetch(`${url}${path}`, { headers: { 'x-soullink': '1' } }).then((r) => r.json());
  const post = (path, body) => fetch(`${url}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-soullink': '1' }, body: JSON.stringify(body) });
  try {
    await fn({ get, post });
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test('#97/#98: a step down remembered by an older souldew no longer counts – the next 3DS game tries Vulkan; one remembered for this build does', async () => {
  const card = gpuKey({ vendor: '10de', device: '2484', driver: '581.57' });
  // this build: the app version and the stand-in core (no stamp, 0 bytes)
  const build = `${souldewVersion()}/${createHash('sha1').update('|0').digest('hex').slice(0, 8)}`;
  mkdirSync(join(TMP, 'data'), { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify({ ctrLastGpu: card, ctrRendererMemo: { [card]: 'software' } }));
  await withServer(async ({ get }) => {
    assert.equal((await get('/api/status')).ctr.renderer, 'vulkan');
  });
  writeFileSync(CONFIG_PATH, JSON.stringify({ ctrLastGpu: card, ctrRendererMemo: { [card]: 'software', [memoKey(card, build)]: 'software' } }));
  await withServer(async ({ get }) => {
    assert.equal((await get('/api/status')).ctr.renderer, 'software');
  });
  writeFileSync(CONFIG_PATH, '{}');
});

test('ctrInstallOnly: a .cia / .zcia (CTR_EXTENSIONS, not CTR_BOOTABLE) by name, path or ROM address – the rest not', () => {
  assert.deepEqual(CTR_EXTENSIONS.filter((e) => !CTR_BOOTABLE.includes(e)), ['cia', 'zcia']);
  for (const s of ['Pokemon Y.cia', 'C:\\Games\\Pokemon Y.CIA', '/api/library/rom?id=%2FUsers%2Fme%2FPokemon%20Y.cia', '/api/library/rom?id=x.zcia',
    '/api/library/patched?romId=%2Fg%2FPokemon%20Y.cia&patchId=%2Fg%2Fhack.ips', '/api/runs/0123abcd/file?inline=1&name=Pokemon%20Y.cia']) {
    assert.equal(ctrInstallOnly(s), true, s);
  }
  for (const s of ['Pokemon Y.3ds', 'Pokemon Y.cxi', 'x.zcci', 'x.3dsx', '/api/library/rom?id=%2Fg%2FPokemon%20Y.cci', '/api/runs/0123abcd/file?inline=1&name=Pokemon%20Y.3ds',
    '/api/library/rom?id=%2Fg%2Fciarra.3ds', 'Pokemon.cia.backup', '100%.3ds', '', null]) {
    assert.equal(ctrInstallOnly(s), false, String(s));
  }
});

test('/api/ctr/start: a .cia is refused with its own code (Azahar plays it) – a .3ds of the same library still starts', async () => {
  mkdirSync(LIBRARY_DIR, { recursive: true });
  writeFileSync(join(LIBRARY_DIR, 'Pokemon Y.cia'), cia({ titleId: '0004000000055E00', productCode: 'CTR-P-EK2A' }));
  writeFileSync(join(LIBRARY_DIR, 'Pokemon X.3ds'), cci());
  await withServer(async ({ get, post }) => {
    const lib = await get('/api/library');
    const y = lib.roms.find((r) => r.name === 'Pokemon Y.cia');
    assert.ok(y, 'the .cia is listed');
    const res = await post('/api/ctr/start', { rom: `/api/library/rom?id=${encodeURIComponent(y.id)}`, key: 'solo-y' });
    const j = await res.json();
    assert.equal(res.status, 409);
    assert.equal(j.code, 'ctrCia');
    const x = lib.roms.find((r) => r.name === 'Pokemon X.3ds');
    const r2 = await post('/api/ctr/start', { rom: `/api/library/rom?id=${encodeURIComponent(x.id)}`, key: 'solo-x' });
    const j2 = await r2.json();
    assert.equal(r2.status, 200, JSON.stringify(j2));
    await post('/api/ctr/stop', { id: j2.id });
  });
  // its text in all five languages, and it names Azahar's way – not security software
  const errors = readFileSync(new URL('../web/lib/errors.mjs', import.meta.url), 'utf8');
  assert.match(errors, /\bctrCia: /);
  const src = errors.match(/t\('err\.ctrCia', '([^']*)'\)/)[1];
  assert.equal(dict('en')['err.ctrCia'], src, 'en.json = the source text');
  for (const lang of LANGS) {
    const s = dict(lang)['err.ctrCia'];
    assert.ok(s, `${lang} err.ctrCia`);
    assert.match(s, /Azahar/);
    assert.match(s, /CIA/);
  }
});

test('"no picture": the game file and the renderer come first, security software last – in every language, with the real menu path', () => {
  const player = readFileSync(new URL('../web/lib/ctrplayer.mjs', import.meta.url), 'utf8');
  assert.equal(dict('en')['ctr.noPicture'], player.match(/t\('ctr\.noPicture', '([^']*)'\)/)[1], 'en.json = the source text');
  const security = { en: /Security software/, de: /Sicherheitssoftware/, fr: /logiciel de sécurité/i, es: /software de seguridad/i, it: /software di sicurezza/i };
  for (const lang of LANGS) {
    const d = dict(lang);
    const s = d['ctr.noPicture'];
    assert.match(s, /\.3ds, \.cci (or|oder|ou|o) \.cxi/, lang);
    assert.match(s, /\.cia/, lang);
    // the renderer setting by the names the settings page shows (Settings › About › 3DS renderer)
    const path = `${d['nav.settings']} › ${d['set.about']} › ${d['set.ctrRenderer']}`;
    assert.ok(s.includes(path), `${lang}: ${path}`);
    assert.ok(s.includes(d['set.ctrRendererSoftware']), `${lang}: Software`);
    const sec = s.search(security[lang]);
    assert.ok(sec > s.indexOf(path) && sec > s.indexOf('.cia'), `${lang}: security software last`);
  }
});
