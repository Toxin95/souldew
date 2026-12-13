// Builds souldew's 3DS part into tools/ctr/<platform>-<arch>/ (bundled with the app like the JRE, see package.json):
//   ctrhost[.exe]            native/ctr-host/ctrhost.c – the host that runs the core with Vulkan (needs the Vulkan headers)
//   azahar_libretro.*        Azahar's libretro core with native/azahar-patch/*.patch applied (live data: reading game
//                            memory; music from the ROM: the game's RomFS reads; sound effects in fast-forward: the
//                            game's sound without the voices that play its streamed music) – and without keys: no
//                            built-in key blob, no key file read (souldew-without-keys.patch, -DENABLE_BUILTIN_KEYBLOB=OFF;
//                            --check fails on a core that still holds the blob, scripts/ctrkeys.mjs)
//   libMoltenVK.dylib        macOS only – Vulkan on Metal, from Azahar's own macOS release
//   SOULDEW_CORE             marker: the core has the souldew patch
//
//   node scripts/build-ctr.mjs [--azahar <tag>] [--src <dir>] [--core <built core>] [--moltenvk <dylib>] [--host-only]
//   node scripts/build-ctr.mjs --check      (npm run dist: fails when the 3DS part is missing or lacks the souldew patch;
//                                            SLS_NO_3DS=1 builds without it – 3DS games then open in Azahar itself)
//   node scripts/build-ctr.mjs --platform win32-x64 --host-only    (the Windows host from macOS / Linux with MinGW-w64)
//   node scripts/build-ctr.mjs --platform darwin-x64               (the Intel Mac part – host, core and an x86_64 MoltenVK –
//                                                                    cross-built on an Apple Silicon Mac, as Azahar's own CI)
//
// Windows: MinGW-w64 or clang; the Vulkan loader (vulkan-1.dll) comes with the graphics driver. Linux: gcc/clang,
// libvulkan1 on the system. The core for both is built like Azahar's own CI (.github/workflows/ctr.yml).
//
// --src reuses an Azahar checkout (with submodules); without it the tag is cloned into _ref/azahar-<tag>. --core
// skips building the core (copies a built one). Needs git, cmake, ninja, a C/C++ compiler, the Vulkan headers and – on
// macOS – spirv-tools (as Azahar's own CI: brew install cmake ninja spirv-tools vulkan-headers).
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync, rmSync, readdirSync, chmodSync, readFileSync } from 'node:fs';
import { coreStamp as stampOf, staleCore } from './ctrstamp.mjs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { prefixMapFlags, prefixMapEnv, prefixMapCmake, filesWithPath } from './buildpaths.mjs';
import { hasKeyBlob } from './ctrkeys.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def = null) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const has = (name) => args.includes(`--${name}`);
const TAG = opt('azahar', '2126.2');
const plat = opt('platform', `${process.platform}-${process.arch}`);
const [os, arch] = plat.split('-');
const cross = plat !== `${process.platform}-${process.arch}`;
// the other Mac architecture on a Mac (darwin-x64 on Apple Silicon): Apple's compilers build for either one, so this
// cross build needs no other toolchain – CMAKE_APPLE_SILICON_PROCESSOR makes CMake see an x86_64 system throughout
const MAC_ARCH = arch === 'arm64' ? 'arm64' : 'x86_64';
const MAC_CROSS = os === 'darwin' && process.platform === 'darwin' && cross;
if (MAC_CROSS) process.env.CMAKE_APPLE_SILICON_PROCESSOR = MAC_ARCH; // (every build step's environment)
const out = join(root, 'tools', 'ctr', plat);
const ext = os === 'win32' ? 'dll' : os === 'darwin' ? 'dylib' : 'so';
// native/azahar-patch/*.patch, applied in name order: souldew-memory (live data), souldew-romfs (music from the ROM),
// souldew-sfx (the sound effects without the music while fast-forwarding), souldew-state (save states that stop the game
// only while its memory is copied – zstd runs on a thread), souldew-stream-buffer (a stream buffer whose preferred
// memory type can't be allocated from is made from plain host-visible memory – NVIDIA on Windows, azahar#2819),
// souldew-without-keys (no built-in key blob, no key file)
const PATCH_NAMES = readdirSync(join(root, 'native', 'azahar-patch')).filter((n) => n.endsWith('.patch')).sort();
const PATCHES = PATCH_NAMES.map((n) => join(root, 'native', 'azahar-patch', n));
const coreStamp = () => stampOf(TAG, PATCH_NAMES, (n) => readFileSync(join(root, 'native', 'azahar-patch', n), 'utf8'));
if (has('check')) {
  const need = [os === 'win32' ? 'ctrhost.exe' : 'ctrhost', `azahar_libretro.${ext}`, 'SOULDEW_CORE', ...(os === 'darwin' ? ['libMoltenVK.dylib'] : [])];
  const missing = need.filter((f) => !existsSync(join(out, f)));
  const stale = !missing.length && staleCore(readFileSync(join(out, 'SOULDEW_CORE'), 'utf8'), coreStamp());
  // (built on this computer: no file may carry its home folder – the account name – scripts/buildpaths.mjs)
  const leaks = existsSync(out) ? filesWithPath(out) : [];
  if (leaks.length) {
    console.error(`3DS part: ${leaks.join(', ')} in ${out} contain this computer's home folder – rebuild them with \`npm run ctr\` (it maps the paths away).`);
    process.exit(1);
  }
  // (a core with Azahar's built-in key blob never ships – not even with SLS_NO_3DS: the folder would be bundled as it is)
  const core = join(out, `azahar_libretro.${ext}`);
  if (existsSync(core) && hasKeyBlob(core)) {
    console.error(`3DS part: ${core} holds Azahar's built-in key blob – rebuild it with \`npm run ctr\` (souldew's core is built without keys).`);
    process.exit(1);
  }
  if (!missing.length && !stale) {
    console.log(`3DS part: ${out} ✓`);
    process.exit(0);
  }
  const msg = stale ? `3DS part in ${out} is out of date: its core was ${stale}. Rebuild it with \`npm run ctr\` (see docs/DEVELOPMENT.md › "Nintendo 3DS").`
    : `3DS part incomplete in ${out} (missing: ${missing.join(', ')}). Build it with \`npm run ctr\` (see docs/DEVELOPMENT.md › "Nintendo 3DS").`;
  if (process.env.SLS_NO_3DS) {
    console.warn(`${msg}\nSLS_NO_3DS is set: building without it – 3DS games open in Azahar itself.`);
    process.exit(0);
  }
  console.error(`${msg}\nOr set SLS_NO_3DS=1 to build without it.`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
// every compile maps the checkout and the home folder away (no account name in the binaries – scripts/buildpaths.mjs)
const PREFIX_MAP = prefixMapFlags(root);
const run = (cmd, a, o = {}) => {
  console.log(`$ ${cmd} ${a.join(' ')}`);
  const r = spawnSync(cmd, a, { stdio: 'inherit', env: prefixMapEnv(PREFIX_MAP), ...o });
  if (r.status !== 0) throw new Error(`${cmd} failed (${r.status})`);
};

// ---- the host -------------------------------------------------------------------------------------------------------
function buildHost() {
  const src = join(root, 'native', 'ctr-host');
  const exe = join(out, os === 'win32' ? 'ctrhost.exe' : 'ctrhost');
  const inc = ['-I', src];
  // the Vulkan headers (only the types are used – the loader is opened at run time)
  // (CTR_VULKAN_INCLUDE first – e.g. Azahar's externals/vulkan-headers/include; a cross build never takes the
  // system's /usr/include, it would bring the build machine's C headers along – Homebrew's is only libraries)
  const env = process.env;
  const fromAzahar = azahar && join(azahar, 'externals', 'vulkan-headers', 'include'); // the checkout that builds the core
  const dirs = [env.CTR_VULKAN_INCLUDE, env.VULKAN_SDK && join(env.VULKAN_SDK, 'include'), env.VULKAN_SDK && join(env.VULKAN_SDK, 'Include'), '/opt/homebrew/include', '/usr/local/include', ...(cross ? [] : ['/usr/include']), fromAzahar];
  for (const d of dirs.filter(Boolean)) {
    if (existsSync(join(d, 'vulkan', 'vulkan.h'))) {
      inc.push('-I', d);
      break;
    }
  }
  const cc = process.env.CC || (os === 'win32' ? (cross ? 'x86_64-w64-mingw32-gcc' : 'gcc') : 'cc');
  const libs = os === 'linux' ? ['-ldl', '-lpthread', '-lm'] : os === 'win32' ? ['-static', '-lm'] : [];
  const archFlags = MAC_CROSS ? ['-arch', MAC_ARCH, '-mmacosx-version-min=11.0'] : [];
  run(cc, ['-O2', '-Wall', ...PREFIX_MAP, ...archFlags, ...inc, '-o', exe, join(src, 'ctrhost.c'), ...libs]);
  if (os !== 'win32') chmodSync(exe, 0o755);
}

// ---- the core -------------------------------------------------------------------------------------------------------
function buildCore() {
  const given = opt('core');
  const target = join(out, `azahar_libretro.${ext}`);
  if (given) {
    copyFileSync(given, target);
  } else {
    const src = azahar;
    // apply the patches once each, in name order. A checkout that has some already: the last one applied is the last
    // whose reverse applies (an earlier one's doesn't once a later patch changed lines around it) – the rest go on top.
    let applied = 0;
    for (let k = PATCHES.length; k > 0 && !applied; k--) if (spawnSync('git', ['apply', '--reverse', '--check', PATCHES[k - 1]], { cwd: src }).status === 0) applied = k;
    // (a patch added later that sorts before the last one applied – souldew-stream-buffer.patch on a checkout that has
    // souldew-without-keys.patch: it applies cleanly where it isn't in yet, one that is in doesn't)
    for (const patch of PATCHES.slice(0, applied)) if (spawnSync('git', ['apply', '--check', patch], { cwd: src }).status === 0) run('git', ['apply', patch], { cwd: src });
    for (const patch of PATCHES.slice(applied)) run('git', ['apply', patch], { cwd: src });
    const build = join(src, MAC_CROSS ? `build-souldew-${plat}` : 'build-souldew');
    if (cross && !MAC_CROSS) throw new Error('building the core for another platform: use --core with a built one (.github/workflows/ctr.yml builds them)');
    const extra = process.platform === 'darwin' ? [`-DCMAKE_OSX_ARCHITECTURES=${MAC_ARCH}`, ...(MAC_CROSS ? [`-DCMAKE_APPLE_SILICON_PROCESSOR=${MAC_ARCH}`, '-DCMAKE_OSX_DEPLOYMENT_TARGET=11.0'] : [])]
      : process.platform === 'linux' ? ['-DENABLE_LTO=OFF'] : [];
    // no keys: no built-in key blob, no key file (souldew-without-keys.patch makes these the defaults; said here as well)
    run('cmake', ['-G', 'Ninja', '-DENABLE_LIBRETRO=ON', '-DCMAKE_BUILD_TYPE=Release', '-DENABLE_BUILTIN_KEYBLOB=OFF', '-DSOULDEW_NO_KEYS=ON', ...prefixMapCmake(PREFIX_MAP), ...extra, '-S', src, '-B', build]);
    run('cmake', ['--build', build, '--target', 'citra_libretro', '--config', 'Release']);
    const found = [join(build, 'bin', 'Release', `azahar_libretro.${ext}`), join(build, 'bin', `azahar_libretro.${ext}`)].find(existsSync);
    if (!found) throw new Error('built core not found');
    copyFileSync(found, target);
  }
  if (hasKeyBlob(target)) {
    rmSync(target, { force: true });
    throw new Error(`the core ${given ? `(${given}) ` : ''}holds Azahar's built-in key blob – build it with -DENABLE_BUILTIN_KEYBLOB=OFF and native/azahar-patch/souldew-without-keys.patch`);
  }
  writeFileSync(join(out, 'SOULDEW_CORE'), coreStamp());
}

// ---- MoltenVK (macOS) -----------------------------------------------------------------------------------------------
function moltenVk() {
  if (os !== 'darwin') return;
  const given = opt('moltenvk');
  const target = join(out, 'libMoltenVK.dylib');
  // Azahar's is universal (arm64 + x86_64): the Intel part keeps only its own architecture (the app's Mach-O files are
  // x86_64 only – no arm64 code in an Intel build)
  const thin = () => {
    if (!MAC_CROSS) return;
    const archs = spawnSync('lipo', ['-archs', target], { encoding: 'utf8' }).stdout?.trim().split(/\s+/) || [];
    if (!archs.includes(MAC_ARCH)) throw new Error(`libMoltenVK.dylib has no ${MAC_ARCH} code (${archs.join(', ')})`);
    if (archs.length > 1) run('lipo', [target, '-thin', MAC_ARCH, '-output', target]);
  };
  if (given) {
    copyFileSync(given, target);
    return thin();
  }
  if (existsSync(target)) return thin();
  // the one Azahar ships with its macOS build (the same version the core is tested with)
  const tmp = join(tmpdir(), `souldew-mvk-${process.pid}`);
  mkdirSync(tmp, { recursive: true });
  try {
    const zip = join(tmp, 'azahar.zip');
    run('curl', ['-fL', '-o', zip, `https://github.com/azahar-emu/azahar/releases/download/${TAG}/azahar-macos-universal-${TAG}.zip`]);
    run('ditto', ['-x', '-k', zip, tmp]);
    const find = (d) => {
      for (const n of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, n.name);
        if (n.isFile() && n.name === 'libMoltenVK.dylib') return p;
        if (n.isDirectory()) {
          const r = find(p);
          if (r) return r;
        }
      }
      return null;
    };
    const mvk = find(tmp);
    if (!mvk) throw new Error('libMoltenVK.dylib not in the Azahar release');
    copyFileSync(mvk, target);
    thin();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// Azahar's source: the core is built from it, and its Vulkan headers serve the host where the system has none
let azahar = null;
if (!has('host-only') && !opt('core')) {
  azahar = opt('src');
  if (!azahar) {
    azahar = join(root, '_ref', `azahar-${TAG}`);
    if (!existsSync(azahar)) run('git', ['clone', '--depth', '1', '--branch', TAG, '--recurse-submodules', '--shallow-submodules', 'https://github.com/azahar-emu/azahar.git', azahar]);
  }
} else if (opt('src')) azahar = opt('src');
buildHost();
writeFileSync(join(out, 'LICENSES.txt'), `souldew's Nintendo 3DS part
ctrhost – native/ctr-host/ctrhost.c, souldew (GPL-3.0); libretro headers MIT
azahar_libretro – Azahar ${TAG} (GPL-2.0-or-later), https://github.com/azahar-emu/azahar, built with
  ${PATCH_NAMES.map((n) => `native/azahar-patch/${n}`).join(' and ')} from the souldew repository (the corresponding
  source: that tag + the patches), configured with -DENABLE_BUILTIN_KEYBLOB=OFF -DSOULDEW_NO_KEYS=ON (no keys)
libMoltenVK – MoltenVK (Apache-2.0), https://github.com/KhronosGroup/MoltenVK, from Azahar's macOS release
`);
if (!has('host-only')) {
  buildCore();
  moltenVk();
}
if (os === 'darwin' && process.platform === 'darwin') {
  // ad-hoc signatures so the hardened runtime of the packaged app may load them
  for (const f of readdirSync(out)) if (/\.(dylib)$|^ctrhost$/.test(f)) spawnSync('codesign', ['--force', '-s', '-', join(out, f)]);
}
console.log(`3DS part in ${out}:`, readdirSync(out).join(', '));

