// Build hygiene for 3.0.1: native binaries without the build machine's paths (scripts/buildpaths.mjs – the home folder
// holds the account name, often the owner's own), the tests on Node 22 like CI, and the signed macOS release build
// (scripts/dist-mac-signed.mjs: Developer ID, hardened runtime, the programs souldew starts with their JIT
// entitlements, the certificate's name never printed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { prefixMapFlags, prefixMapEnv, prefixMapCmake, filesWithPath } from '../scripts/buildpaths.mjs';
import { redact, signedConfig, CHILD_PROGRAMS, JIT_ENTITLEMENTS, TEAM_ID, childPrograms, macArch, appDir, dmgName, LIPO_ARCH, isJavaClass } from '../scripts/dist-mac-signed.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('buildpaths: the checkout and the home folder are mapped away – for the compilers called directly, CMake and make', () => {
  assert.deepEqual(prefixMapFlags('/Users/kim/souldew', '/Users/kim'), ['-ffile-prefix-map=/Users/kim/souldew=/souldew', '-ffile-prefix-map=/Users/kim=/build']);
  assert.deepEqual(prefixMapFlags('/home/runner/work/souldew', '/home/runner'), ['-ffile-prefix-map=/home/runner/work/souldew=/souldew', '-ffile-prefix-map=/home/runner=/build']);
  assert.deepEqual(prefixMapFlags('/src', '/'), ['-ffile-prefix-map=/src=/souldew'], 'no home to map');
  const env = prefixMapEnv(['-ffile-prefix-map=/a=/b'], { CFLAGS: '-O2', PATH: '/bin' });
  assert.equal(env.CFLAGS, '-O2 -ffile-prefix-map=/a=/b');
  assert.equal(env.CXXFLAGS, '-ffile-prefix-map=/a=/b');
  assert.equal(env.OBJCFLAGS, '-ffile-prefix-map=/a=/b');
  assert.equal(env.PATH, '/bin');
  assert.deepEqual(prefixMapCmake(['-X'], {}), ['-DCMAKE_C_FLAGS=-X', '-DCMAKE_CXX_FLAGS=-X', '-DCMAKE_OBJC_FLAGS=-X', '-DCMAKE_OBJCXX_FLAGS=-X']);
});

test('buildpaths: --check finds a built file that still holds the home folder (any depth, binary or text)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sls-buildpaths-'));
  try {
    mkdirSync(join(dir, 'sub'));
    writeFileSync(join(dir, 'clean.dylib'), Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 1, 2, 3]));
    writeFileSync(join(dir, 'sub', 'leaky.dylib'), Buffer.concat([Buffer.from([0xcf, 0xfa, 0xed, 0xfe]), Buffer.from(`assert failed: /Users/kim/souldew/_ref/x.c:12\0`)]));
    assert.deepEqual(filesWithPath(dir, '/Users/kim'), ['sub/leaky.dylib']);
    assert.deepEqual(filesWithPath(dir, '/Users/sam'), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('buildpaths: both build scripts compile with it and their --check refuses a leak', () => {
  for (const f of ['scripts/build-native.mjs', 'scripts/build-ctr.mjs']) {
    const s = read(f);
    assert.match(s, /const PREFIX_MAP = prefixMapFlags\(root\);/, f);
    assert.match(s, /env: prefixMapEnv\(PREFIX_MAP\)/, `${f}: every step's environment`);
    assert.match(s, /prefixMapCmake\(PREFIX_MAP\)/, `${f}: CMake's own variables (a cached build folder)`);
    assert.match(s, /const leaks = existsSync\(out\) \? filesWithPath\(out\) : \[\];/, `${f}: --check`);
  }
  assert.match(read('scripts/build-native.mjs'), /const words = cmd === cc \|\| cmd === cxx \? \[\.\.\.PREFIX_MAP, \.\.\.a\] : a;/);
  assert.match(read('scripts/build-ctr.mjs'), /run\(cc, \['-O2', '-Wall', \.\.\.PREFIX_MAP,/);
});

test('npm run test:node22: the whole suite on Node 22, as CI runs it', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['test:node22'], 'npx -y node@22 --test --test-timeout=600000 "test/*.test.mjs"');
  assert.equal(pkg.scripts.test, 'node --test --test-timeout=600000 "test/*.test.mjs"', 'the same files and timeout');
  assert.equal(pkg.scripts['dist:mac-signed'], 'node scripts/dist-mac-signed.mjs');
});

test('signed macOS build: the certificate\'s name (a legal name) never reaches the output', () => {
  const name = 'Developer ID Application: Kim Example (VWQM7SSK3D)';
  assert.equal(redact(`signing file=souldew.app identityName=${name}`, name), 'signing file=souldew.app identityName=<Developer ID>');
  assert.equal(redact('Authority=Developer ID Application: Kim Example (VWQM7SSK3D)\nTeamIdentifier=VWQM7SSK3D', name), 'Authority=<Developer ID>\nTeamIdentifier=VWQM7SSK3D');
  assert.equal(redact('a line naming Kim Example alone', name), 'a line naming <name> alone');
  assert.equal(redact('nothing to hide', null), 'nothing to hide');
  // nothing in the repository names the account holder or holds the certificate
  const script = read('scripts/dist-mac-signed.mjs');
  assert.doesNotMatch(script, /Developer ID Application: [A-Z]/, 'no certificate name in the script');
  assert.match(script, /'-P', pass, /, 'the password goes to security import only');
  assert.match(script, /secret: \[pass\]/, 'and is never printed');
  assert.match(script, /delete-keychain/, 'the build keychain goes');
  assert.match(script, /run\('\/usr\/bin\/security', \['list-keychains', '-d', 'user', '-s', \.\.\.listed\]/, 'the keychain search list is put back as it was');
});

test('signed macOS build: the config – identity from the build keychain, hardened runtime, entitlements, notarization, a signed DMG', () => {
  const base = JSON.parse(read('package.json')).build;
  const cfg = signedConfig(base, { identity: 'A'.repeat(40), out: '/tmp/out', notarize: true });
  assert.equal(cfg.mac.identity, 'A'.repeat(40));
  assert.equal(cfg.mac.hardenedRuntime, true);
  assert.equal(cfg.mac.notarize, true);
  assert.equal(cfg.mac.entitlements, 'build/entitlements.mac.plist');
  assert.equal(cfg.mac.entitlementsInherit, 'build/entitlements.mac.inherit.plist');
  assert.equal(cfg.dmg.sign, true);
  assert.equal(cfg.directories.output, '/tmp/out');
  assert.deepEqual(cfg.mac.extraResources, base.mac.extraResources, 'the same parts as `npm run dist`');
  assert.equal(base.mac.identity, '-', 'npm run dist stays ad hoc');
  assert.equal(signedConfig(base, { identity: 'x', out: 'o', notarize: false }).mac.notarize, false);
  assert.equal(TEAM_ID, 'VWQM7SSK3D');
  // the programs souldew starts get the JIT (Java's HotSpot, melonDS / mGBA, Azahar's dynarmic)
  for (const f of ['build/entitlements.mac.plist', 'build/entitlements.mac.inherit.plist']) {
    const plist = read(f);
    for (const k of JIT_ENTITLEMENTS) assert.match(plist, new RegExp(`<key>${k.replace(/\./g, '\\.')}</key>\\s*<true/>`), `${f}: ${k}`);
    assert.doesNotMatch(plist, /app-sandbox|device\.camera|device\.audio-input/, `${f}: nothing more`);
  }
  assert.deepEqual(CHILD_PROGRAMS.map((p) => p.split('/').pop()), ['java', 'retrohost', 'linkhost', 'ctrhost']);
});

test('signed macOS build: no "Open Anyway" / right-click hints for the Mac app any more', () => {
  for (const f of ['README.md', 'site/index.html', 'site/de/index.html', 'web/views/update.mjs', 'web/i18n/en.json', 'web/i18n/de.json']) {
    const s = read(f);
    assert.doesNotMatch(s, /Open Anyway|Dennoch öffnen|not notarized|nicht notarisiert|upd\.gatekeeper/, f);
  }
  assert.ok(!homedir() || !read('scripts/dist-mac-signed.mjs').includes(homedir()), 'no home folder in the script');
});

test('signed macOS build: --arch x64 builds the Intel DMG from the darwin-x64 parts – arm64 stays the default', () => {
  const pkg = JSON.parse(read('package.json'));
  const base = pkg.build;
  assert.deepEqual(signedConfig(base, { identity: 'x', out: 'o', notarize: true }).mac.target, [{ target: 'dmg', arch: ['arm64'] }]);
  assert.deepEqual(signedConfig(base, { identity: 'x', out: 'o', notarize: true, arch: 'x64' }).mac.target, [{ target: 'dmg', arch: ['x64'] }]);
  assert.throws(() => signedConfig(base, { identity: 'x', out: 'o', notarize: true, arch: 'universal' }), /--arch must be/);
  assert.equal(macArch(), 'arm64');
  assert.throws(() => macArch('ia32'), /--arch must be/);
  // one config for both: electron-builder's ${arch} picks tools/*/darwin-arm64 or darwin-x64
  assert.deepEqual(base.mac.extraResources.map((r) => r.from), ['tools/jre/darwin-${arch}', 'tools/ctr/darwin-${arch}', 'tools/native/darwin-${arch}']);
  for (const r of base.mac.extraResources) assert.equal(r.to, r.from, 'bundled at the path the server looks for (<platform>-<process.arch>)');
  assert.deepEqual(base.mac.target, [{ target: 'dmg', arch: ['arm64'] }], '`npm run dist` without an arch flag: arm64 as before');
  assert.match(pkg.scripts.dist, /--mac dmg --arm64$/);
  assert.match(pkg.scripts['dist:x64'], /fetch-jre\.mjs x64 .*build-ctr\.mjs --check --platform darwin-x64 .*build-native\.mjs --check --platform darwin-x64 .*--mac dmg --x64$/);
  // names electron-builder gives them (release.mjs picks up dist/souldew-<v>-x64.dmg) – its default leaves the arch out for x64
  assert.equal(base.dmg.artifactName, '${productName}-${version}-${arch}.${ext}');
  assert.equal(dmgName('3.0.1', 'x64'), 'souldew-3.0.1-x64.dmg');
  assert.equal(dmgName('3.0.1'), 'souldew-3.0.1-arm64.dmg');
  assert.equal(appDir('x64'), 'mac');
  assert.equal(appDir('arm64'), 'mac-arm64');
  assert.deepEqual(childPrograms('x64'), ['tools/jre/darwin-x64/bin/java', 'tools/native/darwin-x64/retrohost', 'tools/native/darwin-x64/linkhost', 'tools/ctr/darwin-x64/ctrhost']);
  assert.deepEqual(CHILD_PROGRAMS, childPrograms('arm64'));
  assert.deepEqual(LIPO_ARCH, { arm64: 'arm64', x64: 'x86_64' });
  // a Java class file shares the fat Mach-O magic – it has no architecture to check
  assert.equal(isJavaClass(Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 61])), true);
  assert.equal(isJavaClass(Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 2])), false, 'a universal binary with 2 slices');
  assert.equal(isJavaClass(Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 7, 0, 0, 1])), false);
  const script = read('scripts/dist-mac-signed.mjs');
  assert.match(script, /`--\$\{arch\}`/, 'electron-builder gets --arm64 / --x64');
  assert.match(script, /not \$\{LIPO_ARCH\[arch\]\} only/, 'the Intel build refuses Mach-O files with arm64 code');
});
