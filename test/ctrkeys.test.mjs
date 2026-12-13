// The 3DS core holds no keys (3.0.2): Azahar 2126.2 compiles an obfuscated blob of the console's AES keys in unless it
// is built with -DENABLE_BUILTIN_KEYBLOB=OFF. souldew's core is built without it (native/azahar-patch/
// souldew-without-keys.patch, scripts/build-ctr.mjs, .github/workflows/ctr.yml), and `build-ctr.mjs --check` (npm run
// dist, CI) refuses a core that still holds it (scripts/ctrkeys.mjs). The error for an encrypted game names no tool.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY_BLOB, rollOf, fingerprintOf, findWindow, hasKeyBlob } from '../scripts/ctrkeys.mjs';

const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('ctrkeys: the blob is known by a rolling hash and a SHA-256 of its first 64 bytes – not by the bytes', () => {
  assert.equal(KEY_BLOB.len, 64);
  assert.ok(Number.isInteger(KEY_BLOB.roll) && KEY_BLOB.roll >= 0 && KEY_BLOB.roll < 2 ** 32);
  assert.match(KEY_BLOB.sha256, /^[0-9a-f]{64}$/);
  // no byte list anywhere in the module (the fingerprint is all it carries)
  assert.doesNotMatch(read('scripts/ctrkeys.mjs'), /0x[0-9A-Fa-f]{2},\s*0x[0-9A-Fa-f]{2}/);
});

test('ctrkeys: the window is found at any offset in one pass – at the start, the end, the middle, or not at all', () => {
  const win = randomBytes(64);
  const fp = fingerprintOf(win);
  assert.equal(fp.roll, rollOf(win));
  for (const at of [0, 1, 4093, 200000 - 64]) {
    const buf = randomBytes(200000);
    win.copy(buf, at);
    assert.equal(findWindow(buf, fp), at, `at ${at}`);
  }
  assert.equal(findWindow(randomBytes(200000), fp), -1);
  assert.equal(findWindow(win.subarray(0, 63), fp), -1, 'shorter than the window');
  // a rolling-hash hit that isn't the window (same hash, other bytes) is not taken for it
  assert.equal(findWindow(Buffer.from(win), { ...fp, sha256: '0'.repeat(64) }), -1);
  // the blob itself is not in random data or in an empty file
  assert.equal(hasKeyBlob(randomBytes(100000)), false);
  assert.equal(hasKeyBlob(Buffer.alloc(0)), false);
});

test('the core is built without keys: the patch, the build script and the CI workflow', () => {
  const patch = read('native/azahar-patch/souldew-without-keys.patch');
  assert.match(patch, /^\+option\(ENABLE_BUILTIN_KEYBLOB "Enable the inclusion of the default crypto keys blob" OFF\)$/m, 'off by default in the patched source');
  assert.match(patch, /^-option\(ENABLE_BUILTIN_KEYBLOB "Enable the inclusion of the default crypto keys blob" ON\)$/m);
  assert.match(patch, /^\+option\(SOULDEW_NO_KEYS .* ON\)$/m);
  assert.match(patch, /FATAL_ERROR "SOULDEW_NO_KEYS needs -DENABLE_BUILTIN_KEYBLOB=OFF"/);
  assert.match(patch, /^\+#ifdef SOULDEW_NO_KEYS\n(\+ *\/\/.*\n)*\+ *return std::istringstream\(""\);\n\+#else$/m, 'no key file read either');
  // applied last (patches go in name order; build-ctr.mjs finds the last one applied in a reused checkout)
  const names = readdirSync(new URL('native/azahar-patch/', root)).filter((n) => n.endsWith('.patch')).sort();
  assert.equal(names.at(-1), 'souldew-without-keys.patch');
  const build = read('scripts/build-ctr.mjs');
  assert.match(build, /'-DENABLE_BUILTIN_KEYBLOB=OFF', '-DSOULDEW_NO_KEYS=ON'/);
  assert.match(build, /if \(existsSync\(core\) && hasKeyBlob\(core\)\)/, '--check');
  assert.match(build, /if \(hasKeyBlob\(target\)\)/, 'a built or given core');
  const ci = read('.github/workflows/ctr.yml');
  assert.match(ci, /static-cmake -DENABLE_LIBRETRO=ON -DENABLE_LTO=OFF -DENABLE_BUILTIN_KEYBLOB=OFF -DSOULDEW_NO_KEYS=ON /, 'Windows (MXE)');
  assert.match(ci, /node scripts\/build-ctr\.mjs --azahar "\$AZAHAR_TAG" --src/, 'Linux goes through build-ctr.mjs');
  assert.equal((ci.match(/build-ctr\.mjs (--platform win32-x64 )?--check/g) || []).length, 2, 'both platforms are checked');
});

test('build-ctr.mjs --check refuses a core with the key blob – also with SLS_NO_3DS', () => {
  // a stand-in core whose bytes match the fingerprint: the real blob's bytes aren't in the repository, so the test
  // points the check at a fingerprint of its own (CTRKEYS_TEST_FINGERPRINT, read only by this test's child)
  const plat = 'linux-keytest';
  const dir = fileURLToPath(new URL(`tools/ctr/${plat}/`, root));
  const win = randomBytes(64);
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(join(dir, 'azahar_libretro.so'), Buffer.concat([randomBytes(5000), win, randomBytes(5000)]));
    const fp = JSON.stringify(fingerprintOf(win));
    const run = (env) => spawnSync(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(`import { KEY_BLOB } from ${JSON.stringify(new URL('scripts/ctrkeys.mjs', root).href)}; Object.assign(KEY_BLOB, JSON.parse(process.env.CTRKEYS_TEST_FINGERPRINT));`),
      'scripts/build-ctr.mjs', '--check', '--platform', plat], { cwd: root, encoding: 'utf8', env: { ...process.env, CTRKEYS_TEST_FINGERPRINT: fp, ...env } });
    for (const env of [{}, { SLS_NO_3DS: '1' }]) {
      const r = run(env);
      assert.equal(r.status, 1, JSON.stringify(env));
      assert.match(r.stderr, /holds Azahar's built-in key blob/);
    }
    // without the blob: the usual answer (incomplete – no host, no stamp)
    writeFileSync(join(dir, 'azahar_libretro.so'), randomBytes(10000));
    const r = run({});
    assert.equal(r.status, 1);
    assert.doesNotMatch(r.stderr, /key blob/);
    assert.match(r.stderr, /incomplete/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a 3DS core built here holds no key blob (skipped without a built core)', (t) => {
  const core = fileURLToPath(new URL(`tools/ctr/${process.platform}-${process.arch}/azahar_libretro.${process.platform === 'win32' ? 'dll' : process.platform === 'darwin' ? 'dylib' : 'so'}`, root));
  if (!existsSync(core)) return t.skip('no 3DS core built in tools/ctr');
  assert.equal(hasKeyBlob(core), false, `${core} holds Azahar's built-in key blob – rebuild it with npm run ctr`);
});

test('an encrypted 3DS game: the message says what souldew plays, names no tool and no way to decrypt', () => {
  const texts = [read('web/lib/errors.mjs').match(/t\('err\.ctrEncrypted', '([^']*)'\)/)[1]];
  for (const lang of ['en', 'de', 'fr', 'it', 'es']) texts.push(JSON.parse(read(`web/i18n/${lang}.json`))['err.ctrEncrypted']);
  assert.equal(texts[0], texts[1], 'en.json = the source text');
  for (const s of texts) {
    assert.ok(s && s.length > 40);
    assert.doesNotMatch(s, /GodMode|GM9|Luma|3DS-?Rom-?Tool|Citra|\bkeys?\b|(^|\s)Schlüssel|\bclés?\b|\bchiav[ei]\b|\bclaves?\b/i);
    assert.match(s, /\.3ds, \.cci (or|oder|ou|o) \.cxi/);
  }
});
