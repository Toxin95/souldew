// Moving the data folder (Settings › Games › Data folder): runs, saves, the library, the browser storage – everything
// souldew writes – to another folder or drive, safely.
//
// Where the data folder is: by default the app's userData (~/Library/Application Support/SoulLink Studio, %APPDATA%\
// SoulLink Studio, ~/.config/SoulLink Studio). A moved one is named by a small pointer file NEXT TO that default folder
// (souldew-data-folder.json in the same parent): the desktop app reads it first thing at start-up, so the place
// survives updates, new shortcuts and deep links (a --user-data-dir shortcut doesn't). An explicit --user-data-dir still
// wins (tests, a second profile).
//
// How a move goes (electron/main.mjs + electron/maintenance.mjs):
//   1. In the app: the player picks a folder; checkTarget() says where the data would go and whether it fits. Never
//      while a game runs. The pointer gets `move: { from, to }` and the app restarts.
//   2. That start doesn't open the data at all (a separate, empty browser profile shows the progress): performMove()
//      lists every file (planCopy), checks the free space, copies (copyData – files already there with the same size
//      and time are kept, so a move cut off by a crash or a power cut goes on where it was), compares every copied
//      file with its original byte for byte (verifyData) and only then switches: the pointer names the new folder
//      (one atomic write). The old folder is left as it was.
//   3. The app starts from the new folder. Settings offers to remove the old copy (removeOldCopy): only the files that
//      were copied, and only those still the same size – nothing else in that folder is touched.
// A move can be called off while it copies (discardCopy: the copied files go again, the old folder stays in use).
import { existsSync, readFileSync, statfsSync, mkdirSync, readdirSync, rmdirSync, unlinkSync, lstatSync, chmodSync, writeFileSync, rmSync, statSync, openSync, writeSync, fsyncSync, closeSync } from 'node:fs';
import { copyFile, link, lstat, mkdir, readdir, readlink, symlink, unlink, utimes, chmod, stat, rm, rmdir, open } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { dirname, join, resolve, isAbsolute, parse, sep } from 'node:path';
import { samePath, isInside, safeJoin, realPathOf, renameRetry } from './fsutil.mjs';

/** The pointer, next to the default data folder. */
export const POINTER_FILE = 'souldew-data-folder.json';
/** In a data folder that was moved: its earlier places (server/lib/paths.mjs reads it). */
export const HISTORY_FILE = 'data-folder.json';
/** In the new data folder after a move: what was copied from where – removeOldCopy removes exactly that. */
export const MOVED_FILE = 'data-folder-moved.json';
/** In the OLD folder after a move: where the data went (that folder is an out-of-date copy now). */
export const MOVED_AWAY_FILE = 'data-folder-moved-away.json';
/** In the target while a copy is under way (whose copy it is – discardCopy only touches a target that has it). */
export const MOVE_MARK = '.souldew-move.json';
/** The folder made inside a picked folder that isn't empty (or is a drive's root). */
export const SUBFOLDER = 'souldew';
/** Files up to this size are kept with their SHA-1 in the list of copied files (removeOldCopy checks it again). */
const SMALL = 64 * 1024 * 1024;
/** Free space a move always leaves on the target drive. */
export const HEADROOM = 512 * 1024 * 1024;

/**
 * Never copied (top level of the data folder): the browser's caches – it makes them again – and the lock files of a
 * running app. They stay in the old folder and go with it when it's removed. (The browser's own "Cache" folder is the
 * same folder as souldew's "cache" on a disk that ignores case – macOS and Windows; on Linux it is a folder of its own.
 * Either way only its Cache_Data is left out – SKIP_PATH ignores case – and removeOldCopy takes it with every spelling.)
 */
export const SKIP_TOP = new Set(['Code Cache', 'GPUCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'GrShaderCache',
  'GraphiteDawnCache', 'ShaderCache', 'Crashpad', 'Shared Dictionary', 'SingletonLock', 'SingletonSocket', 'SingletonCookie', 'DevToolsActivePort',
  'lockfile', MOVE_MARK]);
/** Never copied, by relative path (with `/`): souldew's temporary work folders. */
const SKIP_PATH = [/^cache\/(cache_data|tmp|upr-work|upr-3ds)(\/|$)/i];
/** What may be in a folder that still counts as empty (what the system puts there). */
const JUNK = new Set(['.DS_Store', '.localized', 'Thumbs.db', 'desktop.ini', '$RECYCLE.BIN', 'System Volume Information', '.Spotlight-V100', '.fseventsd',
  '.Trashes', '.TemporaryItems', '.DocumentRevisions-V100', 'lost+found']);

const abs = (p) => typeof p === 'string' && p.length > 0 && p.length < 4096 && isAbsolute(p) && !p.includes('\0');
const sleepTick = () => new Promise((r) => setImmediate(r));

/** Flush a folder's entries to the disk (POSIX – a rename or a new file survives a power cut); Windows can't, skipped. */
function syncDir(dir) {
  if (process.platform === 'win32') return;
  let fd;
  try {
    fd = openSync(dir, 'r');
    fsyncSync(fd);
  } catch {
    // a file system that can't (some network / FUSE ones): as good as it gets
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/**
 * Write a file so that it is whole after a power cut: a temporary file, flushed to the disk, renamed over the target,
 * and the folder flushed too – a crash leaves the old version or the new one, never a short or empty file.
 */
export function writeFileDurable(path, data) {
  const tmp = `${path}.${process.pid}.tmp`;
  try {
    const fd = openSync(tmp, 'w');
    try {
      writeSync(fd, typeof data === 'string' ? Buffer.from(data) : data);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameRetry(tmp, path);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
  syncDir(dirname(path));
}
const writeFileAtomic = writeFileDurable;

/** Flush one copied file's bytes to the disk (Windows needs a handle that may write). */
async function syncFile(path) {
  let h = null;
  try {
    h = await open(path, 'r+').catch(() => open(path, 'r'));
    await h.sync();
  } catch {
    // (a file system that can't: as good as it gets)
  } finally {
    await h?.close().catch(() => {});
  }
}

// ---- the pointer -------------------------------------------------------------------------------------------------------

/**
 * The pointer as it is: { dir, previous, move, broken }. `broken`: there is a pointer file, but it can't be read or names
 * no sane folder (cut off by a power cut, edited by hand) – then nobody knows where the data is: the app asks, it never
 * quietly starts from the standard folder.
 */
export function readPointer(appData) {
  const file = join(appData, POINTER_FILE);
  if (!existsSync(file)) return { dir: null, previous: null, move: null, broken: false };
  let p = null;
  let broken = false;
  try {
    p = JSON.parse(readFileSync(file, 'utf8'));
    if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('not an object');
  } catch {
    return { dir: null, previous: null, move: null, broken: true };
  }
  if (p.dir != null && !abs(p.dir)) broken = true;
  if (p.move != null && !(abs(p.move?.from) && abs(p.move?.to))) broken = true;
  const move = p.move && abs(p.move.from) && abs(p.move.to)
    ? { from: p.move.from, to: p.move.to, at: Number(p.move.at) || null, ...(abs(p.move.anchor) ? { anchor: p.move.anchor, dev: String(p.move.dev ?? '') } : {}) } : null;
  return { dir: abs(p.dir) ? p.dir : null, previous: abs(p.previous) ? p.previous : null, move, broken };
}

/** Write the pointer (atomically – a crash leaves the previous one). `dir` null = the default folder. */
export function writePointer(appData, { dir = null, previous = null, move = null } = {}) {
  mkdirSync(appData, { recursive: true });
  writeFileDurable(join(appData, POINTER_FILE), JSON.stringify({ v: 1, dir, previous, move }, null, 2));
}

/**
 * The move as it is put into the pointer: with the folder the target hangs from that exists now and the drive it is on
 * (`anchor`, `dev`) – a start that finds that drive gone (unplugged, an unmounted mount point on Linux) doesn't make the
 * folder somewhere else (on the system drive, under an empty mount point).
 */
export function moveEntry(from, to, now = Date.now()) {
  let anchor = resolve(to);
  while (!existsSync(anchor) && dirname(anchor) !== anchor) anchor = dirname(anchor);
  let dev = '';
  try {
    dev = String(statSync(anchor, { bigint: true }).dev);
  } catch {
    dev = '';
  }
  return { from, to, at: now, anchor, dev };
}

/** The note an old copy carries after a move: { to, at }, or null. */
export function movedAway(dir) {
  try {
    const m = JSON.parse(readFileSync(join(dir, MOVED_AWAY_FILE), 'utf8'));
    return abs(m?.to) ? { to: m.to, at: Number(m.at) || null } : null;
  } catch {
    return null;
  }
}
/** That folder is in use again (chosen on purpose): no longer an old copy. */
export function forgetMovedAway(dir) {
  rmSync(join(dir, MOVED_AWAY_FILE), { force: true });
}

/** Does this folder hold souldew data (a config, or the note a move leaves)? */
export function isDataFolder(dir) {
  return [HISTORY_FILE, 'config.json'].some((n) => existsSync(join(dir, n)));
}

/**
 * What this start does, before anything else: { mode: 'normal', dir } (the data folder to use), { mode: 'move', move }
 * (a move is due or was cut off – finish it first) or { mode: 'missing', dir } (the chosen folder isn't there: an
 * external drive that isn't plugged in – never quietly start empty somewhere else).
 */
export function startMode({ appData, defaultDir }) {
  const p = readPointer(appData);
  if (p.broken) return { mode: 'missing', dir: null, broken: true, pointer: p };
  if (p.move) return { mode: 'move', move: p.move, pointer: p };
  if (p.dir && !samePath(p.dir, defaultDir)) {
    return isDataFolder(p.dir) ? { mode: 'normal', dir: p.dir, pointer: p } : { mode: 'missing', dir: p.dir, pointer: p };
  }
  return { mode: 'normal', dir: defaultDir, pointer: p };
}

// ---- where the data would go -----------------------------------------------------------------------------------------

/** A drive's root (/, C:\, /Volumes/X is not – but the target never goes straight into one). */
export const isFsRoot = (p) => {
  const r = resolve(p);
  return parse(r).root === r || parse(r).root === r + sep;
};

/** Names in a folder that aren't the system's own bits ([] for a folder that isn't there). */
function realEntries(dir) {
  try {
    return readdirSync(dir).filter((n) => !JUNK.has(n) && !n.startsWith('._'));
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

/** Free bytes on the drive of `dir` (or of its nearest folder that exists), null when the system can't tell. */
export function freeSpace(dir) {
  let d = resolve(dir);
  for (let i = 0; i < 64; i++) {
    try {
      const s = statfsSync(d);
      return Number(s.bavail) * Number(s.bsize);
    } catch {
      const up = dirname(d);
      if (up === d) return null;
      d = up;
    }
  }
  return null;
}

/**
 * Where data picked to go into `picked` would land, and whether it can: { ok, to, reason }. The data goes straight into
 * an empty (or new) folder; into a "souldew" folder inside one that isn't empty or is a drive's root. Reasons: 'same'
 * (that's the folder in use), 'inside' (inside the folder in use), 'contains' (the folder in use is inside it),
 * 'network' (a network share – too slow and unreliable for saves), 'hasData' (souldew data is already there – it can
 * be used instead: adopt), 'oldCopy' (the out-of-date copy an earlier move left there – remove it first), 'notEmpty',
 * 'notWritable'.
 */
export function targetFor({ from, picked, platform = process.platform }) {
  if (platform === 'win32' && typeof picked === 'string' && /^[\\/]{2}/.test(picked)) return { ok: false, to: null, reason: 'network' };
  if (!abs(picked)) return { ok: false, to: null, reason: 'notWritable' };
  let to = resolve(picked);
  if (!samePath(to, from) && isDataFolder(to)) return { ok: false, to, reason: movedAway(to) ? 'oldCopy' : 'hasData' };
  if (isFsRoot(to) || (realEntries(to).length && !samePath(to, from))) to = join(to, SUBFOLDER);
  const where = nesting(from, to);
  if (where) return { ok: false, to, reason: where };
  if (existsSync(to) && isDataFolder(to)) return { ok: false, to, reason: movedAway(to) ? 'oldCopy' : 'hasData' };
  if (realEntries(to).length) return { ok: false, to, reason: 'notEmpty' };
  // can we write there? (a probe in the nearest folder that exists – nothing is left behind)
  let probeDir = to;
  while (!existsSync(probeDir) && dirname(probeDir) !== probeDir) probeDir = dirname(probeDir);
  const probe = join(probeDir, `.souldew-probe-${process.pid}`);
  try {
    writeFileSync(probe, 'ok');
    unlinkSync(probe);
  } catch {
    return { ok: false, to, reason: 'notWritable' };
  }
  return { ok: true, to, reason: null };
}

/**
 * Is `to` the folder `from`, inside it, or around it – by name and by where the names really lead (a link or a Windows
 * junction on the way can make two names one folder)? → 'same' | 'inside' | 'contains' | null.
 */
export function nesting(from, to) {
  const pairs = [[resolve(from), resolve(to)]];
  try {
    pairs.push([realPathOf(from), realPathOf(to)]);
  } catch {
    // (a path that can't be resolved: the names alone)
  }
  for (const [a, b] of pairs) {
    if (samePath(a, b)) return 'same';
    if (isInside(b, a)) return 'inside';
    if (isInside(a, b)) return 'contains';
  }
  return null;
}

// ---- FAT32: no file over 4 GB ----------------------------------------------------------------------------------------
export const FAT_MAX = 4 * 1024 ** 3 - 1;

/** Is `dir` on a FAT (FAT32 / FAT16) drive? true / false, null when the system doesn't say. `run`: for tests. */
export function onFatDrive(dir, { platform = process.platform, run = spawnSync, statfs = statfsSync } = {}) {
  let d = resolve(dir);
  while (!existsSync(d) && dirname(d) !== d) d = dirname(d);
  try {
    if (platform === 'linux') return Number(statfs(d).type) === 0x4d44; // MSDOS_SUPER_MAGIC
    if (platform === 'darwin') {
      // the mount the folder is on – the longest mount point it starts with: "… on /Volumes/USB (msdos, local …)"
      const real = realPathOf(resolve(dir)); // (a folder not made yet: its nearest real parent, the rest kept)
      const lines = String(run('/sbin/mount', [], { encoding: 'utf8', timeout: 5000 }).stdout || '').split('\n');
      let best = null;
      for (const l of lines) {
        const m = / on (.+) \(([^,)]+)/.exec(l);
        if (m && (samePath(m[1], real) || isInside(real, m[1])) && (!best || m[1].length > best[0].length)) best = [m[1], m[2]];
      }
      return best ? best[1] === 'msdos' : null;
    }
    if (platform === 'win32') {
      const drive = parse(d).root;
      const r = run('fsutil', ['fsinfo', 'volumeinfo', drive], { encoding: 'utf8', timeout: 5000, windowsHide: true });
      const m = /File System Name\s*:\s*(\S+)/i.exec(String(r.stdout || ''));
      return m ? /^FAT/i.test(m[1]) : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** The biggest file of a plan (bytes). */
export const largestFile = (plan) => plan.files.reduce((m, f) => Math.max(m, f.size), 0);

// ---- the plan: every file of the data folder -------------------------------------------------------------------------

/**
 * Every file under `from` (no links followed): files [{ rel, size, mtimeMs, mode, hard? }], links [{ rel, target }],
 * dirs [rel], bytes (what the copy needs – a second name of the same file, a hard link, counts once: a 3DS game linked
 * from the library into its run stays one file).
 */
export async function planCopy(from, { onProgress = null } = {}) {
  const files = [];
  const links = [];
  const dirs = [];
  const seen = new Map(); // dev:ino of files with more than one name → the first one's rel
  let bytes = 0;
  const walk = async (parts) => {
    let names = [];
    try {
      names = await readdir(join(from, ...parts));
    } catch (e) {
      if (!parts.length) throw e;
      return;
    }
    for (const n of names) {
      const p = [...parts, n];
      const rel = p.join('/');
      if (p.length === 1 && SKIP_TOP.has(n)) continue;
      if (SKIP_PATH.some((re) => re.test(rel))) continue;
      let st;
      try {
        st = await lstat(join(from, ...p));
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) {
        try {
          // (whether it leads to a folder: a folder link is made again as one – a Windows junction there)
          const dir = await stat(join(from, ...p)).then((x) => x.isDirectory(), () => false);
          links.push({ rel, target: await readlink(join(from, ...p)), dir });
        } catch {
          // unreadable link: nothing to copy
        }
      } else if (st.isDirectory()) {
        dirs.push(rel);
        await walk(p);
      } else if (st.isFile()) {
        const f = { rel, size: st.size, mtimeMs: st.mtimeMs, mode: st.mode & 0o777 };
        if (st.nlink > 1) {
          const big = await lstat(join(from, ...p), { bigint: true }).catch(() => null);
          const key = big ? `${big.dev}:${big.ino}` : null;
          if (key && seen.has(key)) f.hard = seen.get(key);
          else if (key) seen.set(key, rel);
        }
        if (!f.hard) bytes += st.size;
        files.push(f);
        if (onProgress && files.length % 500 === 0) onProgress({ phase: 'plan', files: files.length, bytes });
      }
    }
  };
  await walk([]);
  return { files, links, dirs, bytes };
}

const fileOf = (root, rel) => join(root, ...rel.split('/'));

/** Bytes of the plan that are already in `to` (the same size and time – a move that was cut off). */
export async function presentBytes(plan, to) {
  let n = 0;
  for (const f of plan.files) {
    if (f.hard) continue;
    const st = await stat(fileOf(to, f.rel)).catch(() => null);
    if (st && sameCopy(st, f)) n += f.size;
  }
  return n;
}
// (exFAT and FAT drives keep times to 10 ms / 2 s – a file within that of its original's time counts as copied)
const sameCopy = (st, f) => st.isFile() && st.size === f.size && Math.abs(st.mtimeMs - f.mtimeMs) <= 2000;

/** An error the progress window can say in words: e.code 'space' | 'access' | 'verify' | 'gone' | 'cancelled' | … */
export function moveError(code, message, extra = {}) {
  return Object.assign(new Error(message), { code, ...extra });
}
// (EFBIG: a FAT32 drive takes no file over 4 GB – a 3DS game often is)
const fsCode = (e) => (e?.code === 'EFBIG' ? 'tooBig' : e?.code === 'ENOSPC' ? 'space' : ['EACCES', 'EPERM', 'EROFS'].includes(e?.code) ? 'access' : ['ENOENT', 'ENOTDIR', 'ENODEV', 'EIO', 'ENXIO'].includes(e?.code) ? 'gone' : 'copy');

/** Where a copied link leads: a target given absolutely into the old folder leads into the new one (or it would break
 * when the old copy is removed); anything else as it was. */
export function linkTarget(l, from, to) {
  if (!isAbsolute(l.target)) return l.target;
  if (samePath(l.target, from)) return to;
  return isInside(l.target, from) ? join(to, resolve(l.target).slice(resolve(from).length + 1)) : l.target;
}

/**
 * Copy the plan from `from` into `to` (made if needed). A file that's already there whole (same size and time) is kept;
 * every other one is copied again – a clone where the file system can (APFS: instant, no space). Progress:
 * onProgress({ phase: 'copy', done, total, file }). `signal.aborted` stops it between files (code 'cancelled').
 */
export async function copyData({ from, to, plan, onProgress = () => {}, signal = null, sync = syncFile }) {
  await mkdir(to, { recursive: true });
  const mark = join(to, MOVE_MARK);
  if (!existsSync(mark)) writeFileAtomic(mark, JSON.stringify({ from, to, at: Date.now() }));
  for (const d of plan.dirs) await mkdir(fileOf(to, d), { recursive: true });
  const total = plan.bytes;
  let done = 0;
  let last = 0;
  const tell = (file, force) => {
    const now = Date.now();
    if (!force && now - last < 100) return;
    last = now;
    onProgress({ phase: 'copy', done, total, file });
  };
  const gone = [];
  for (const f of plan.files) {
    if (signal?.aborted) throw moveError('cancelled', 'cancelled');
    const src = fileOf(from, f.rel);
    const dst = fileOf(to, f.rel);
    try {
      if (f.hard) {
        // a second name of a file copied before: a second name here too (or a copy where links can't be made)
        await unlink(dst).catch(() => {});
        try {
          await link(fileOf(to, f.hard), dst);
        } catch {
          await copyFile(src, dst);
        }
        continue;
      }
      const have = await stat(dst).catch(() => null);
      if (!(have && sameCopy(have, f))) {
        if (have) await chmod(dst, 0o600).catch(() => {}); // (a read-only copy from before can't be overwritten on Windows)
        await copyFile(src, dst, constants.COPYFILE_FICLONE);
        await utimes(dst, new Date(), new Date(f.mtimeMs)).catch(() => {});
        // a private file stays private (the account, the host keys: 0600)
        if ((f.mode & 0o077) === 0) await chmod(dst, f.mode).catch(() => {});
      }
    } catch (e) {
      // gone since the plan was made (a journal of the browser storage): nothing to keep
      if (e?.code === 'ENOENT' && !existsSync(src)) {
        gone.push(f.rel);
        continue;
      }
      throw moveError(fsCode(e), e.message, { file: f.rel, sys: e.code || null });
    }
    done += f.size;
    tell(f.rel, false);
    if (plan.files.length > 2000) await sleepTick(); // (the progress window keeps drawing)
  }
  // every copied file onto the disk before anything says the copy is done (a power cut right after the switch must not
  // leave short files) – the folders' entries too
  for (const f of plan.files) {
    if (signal?.aborted) throw moveError('cancelled', 'cancelled');
    if (!f.hard) await sync(fileOf(to, f.rel));
  }
  for (const d of plan.dirs) syncDir(fileOf(to, d));
  syncDir(to);
  for (const l of plan.links) {
    const dst = fileOf(to, l.rel);
    await unlink(dst).catch(() => rmdir(dst).catch(() => {}));
    const target = linkTarget(l, from, to);
    try {
      // a folder link stays a folder link (Windows: a junction – it needs no extra rights, and an absolute target)
      if (l.dir) await symlink(process.platform === 'win32' ? resolve(dirname(dst), target) : target, dst, process.platform === 'win32' ? 'junction' : 'dir');
      else await symlink(target, dst, 'file');
    } catch (e) {
      // file links need extra rights on Windows: the file it leads to instead; a link that can't be made again stops the
      // move – never a library or a run folder that is quietly missing afterwards
      let copied = false;
      if (!l.dir) {
        try {
          const real = resolve(dirname(fileOf(from, l.rel)), l.target);
          if ((await stat(real)).isFile()) {
            await copyFile(real, dst);
            copied = true;
          }
        } catch {
          // a link to nothing: below
        }
        if (!copied && !existsSync(resolve(dirname(fileOf(from, l.rel)), l.target))) continue; // (it led nowhere before either)
      }
      if (!copied) throw moveError('link', e.message, { file: l.rel, sys: e.code || null });
    }
  }
  if (gone.length) {
    const g = new Set(gone);
    plan.files = plan.files.filter((f) => !g.has(f.rel));
  }
  tell('', true);
  return { done, gone: gone.length };
}

async function sha1Of(path, onBytes, signal) {
  const h = createHash('sha1');
  await new Promise((res, rej) => {
    const s = createReadStream(path, { highWaterMark: 1 << 20 });
    s.on('data', (b) => {
      if (signal?.aborted) s.destroy(moveError('cancelled', 'cancelled'));
      h.update(b);
      onBytes?.(b.length);
    });
    s.on('error', rej);
    s.on('end', res);
  });
  return h.digest('hex');
}

/**
 * Compare every copied file with its original, byte for byte (SHA-1 of both). → { bad: [rel] }. Progress:
 * onProgress({ phase: 'verify', done, total, file }) – `total` is the bytes of the originals.
 */
export async function verifyData({ from, to, plan, onProgress = () => {}, signal = null, only = null }) {
  const list = only ? plan.files.filter((f) => only.has(f.rel)) : plan.files;
  const total = list.reduce((n, f) => n + (f.hard ? 0 : f.size), 0);
  let done = 0;
  let last = 0;
  const bad = [];
  for (const f of list) {
    if (signal?.aborted) throw moveError('cancelled', 'cancelled');
    const dst = fileOf(to, f.rel);
    const st = await stat(dst).catch(() => null);
    if (!st || st.size !== f.size) {
      bad.push(f.rel);
      done += f.hard ? 0 : f.size;
      continue;
    }
    if (f.hard) continue; // (the same file as the one it's a second name of – checked there)
    let a;
    let b;
    try {
      [a, b] = await Promise.all([
        sha1Of(fileOf(from, f.rel), null, signal),
        sha1Of(dst, (n) => {
          done += n;
          const now = Date.now();
          if (now - last > 100) {
            last = now;
            onProgress({ phase: 'verify', done, total, file: f.rel });
          }
        }, signal),
      ]);
    } catch (e) {
      if (e?.code === 'cancelled') throw e;
      bad.push(f.rel);
      continue;
    }
    if (a !== b) bad.push(f.rel);
    else if (f.size <= SMALL) f.sha1 = a; // (kept in the list of copied files: the old copy is removed only while it's still this)
  }
  onProgress({ phase: 'verify', done: total, total, file: '' });
  return { bad };
}

// ---- switching over ------------------------------------------------------------------------------------------------

/** The earlier places of a data folder (paths.mjs DATA_HISTORY's file). */
export function readHistory(dir) {
  try {
    const h = JSON.parse(readFileSync(join(dir, HISTORY_FILE), 'utf8'));
    return { origin: abs(h?.origin) ? h.origin : null, previous: Array.isArray(h?.previous) ? h.previous.filter(abs) : [] };
  } catch {
    return { origin: null, previous: [] };
  }
}

/** library-index.json keys are `<path>|<size>|<mtime>`: the copied library's under its new path – no reading every ROM again. */
export function remapLibraryIndex(from, to) {
  const file = join(to, 'library-index.json');
  let index;
  try {
    index = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return 0;
  }
  if (!index || typeof index !== 'object') return 0;
  const out = {};
  let n = 0;
  for (const [key, v] of Object.entries(index)) {
    const m = /^(.*)\|(\d+)\|([\d.]+)$/.exec(key);
    if (!m || !(isInside(m[1], from))) {
      out[key] = v;
      continue;
    }
    const rel = resolve(m[1]).slice(resolve(from).length + 1);
    const now = join(to, rel);
    try {
      const st = statSync(now);
      if (st.size !== Number(m[2])) continue;
      out[`${now}|${st.size}|${st.mtimeMs}`] = v;
      n++;
    } catch {
      // not copied (gone): the scan finds out
    }
  }
  writeFileAtomic(file, JSON.stringify(out));
  return n;
}

/** config.json's included library folders that were inside the old data folder: in the new one. */
function remapConfig(from, to) {
  const file = join(to, 'config.json');
  try {
    const cfg = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(cfg?.libraryFolders)) return;
    let changed = false;
    cfg.libraryFolders = cfg.libraryFolders.map((f) => {
      if (typeof f === 'string' && (samePath(f, from) || isInside(f, from))) {
        changed = true;
        return join(to, resolve(f).slice(resolve(from).length + 1));
      }
      return f;
    });
    if (changed) writeFileAtomic(file, JSON.stringify(cfg, null, 2));
  } catch {
    // no config, or one that can't be read: nothing to change
  }
}

/**
 * The switch, after the copy is checked: the new folder learns its history (keys stay the same – paths.mjs stableKey),
 * the library index and included folders follow, the list of copied files is kept for removing the old copy, and
 * the pointer names the new folder – the one write that makes the move happen.
 */
export function finalizeMove({ appData, defaultDir, from, to, plan, now = Date.now() }) {
  const h = readHistory(from);
  const previous = [...h.previous.filter((p) => !samePath(p, from) && !samePath(p, to)), from].slice(-10);
  writeFileAtomic(join(to, HISTORY_FILE), JSON.stringify({ origin: h.origin || from, previous, movedAt: now }, null, 2));
  remapLibraryIndex(from, to);
  remapConfig(from, to);
  // (an old copy an earlier move left – not removed yet – stays on the list: A → B → C still offers A's copy)
  const earlier = oldCopies(from).filter((c) => !samePath(c.from, to) && !samePath(c.from, from)).map((c) => c.manifest);
  writeFileAtomic(join(to, MOVED_FILE), JSON.stringify({
    from, at: now, files: plan.files.map((f) => [f.rel, f.size, f.mtimeMs, f.sha1 || null]), links: plan.links.map((l) => l.rel), dirs: plan.dirs, earlier,
  }));
  rmSync(join(to, MOVE_MARK), { force: true });
  forgetMovedAway(to); // (moving back into a folder that once was an old copy)
  try {
    writeFileAtomic(join(from, MOVED_AWAY_FILE), JSON.stringify({ to, at: now }));
  } catch {
    // a read-only old folder: it just isn't marked
  }
  writePointer(appData, { dir: samePath(to, defaultDir) ? null : to, previous: from, move: null });
}

/**
 * The whole move (the progress window calls it): plan, free space, copy, verify (a file that differs is copied once
 * more), switch. onProgress({ phase: 'plan' | 'copy' | 'verify' | 'finish', … }). Throws a moveError on failure – the
 * old folder is then still the one in use.
 */
export async function performMove({ appData, defaultDir, from, to, anchor = null, dev = '', onProgress = () => {}, signal = null, free = freeSpace, fat = onFatDrive, sync = syncFile }) {
  if (!existsSync(from)) throw moveError('fromGone', 'the data folder is not there');
  // the drive the target is on must still be the one it was when the move was asked for – an unplugged drive (or an
  // unmounted mount point on Linux, now an empty folder on the system drive) gets nothing made on it
  if (anchor) {
    let now = null;
    try {
      now = String(statSync(anchor, { bigint: true }).dev);
    } catch {
      now = null;
    }
    if (now === null || (dev && now !== dev)) throw moveError('gone', 'the target drive is not there');
  }
  if (nesting(from, to)) throw moveError('target', 'bad target');
  onProgress({ phase: 'plan', files: 0, bytes: 0 });
  const plan = await planCopy(from, { onProgress });
  // a FAT32 drive takes no file over 4 GB (a 3DS game often is): said before anything is copied
  if (largestFile(plan) > FAT_MAX && fat(to) === true) throw moveError('tooBig', 'a file is too big for that drive', { size: largestFile(plan) });
  const have = await presentBytes(plan, to);
  const avail = free(to);
  const need = plan.bytes - have + HEADROOM;
  if (avail != null && avail < need) throw moveError('space', 'not enough space', { need: plan.bytes - have, free: avail });
  await copyData({ from, to, plan, onProgress, signal, sync });
  let { bad } = await verifyData({ from, to, plan, onProgress, signal });
  if (bad.length) {
    // once more for those (a drive that hiccuped), then they have to be right
    // (a file with several names: copied again as a whole group – its second names would still lead to the bad copy)
    const again = new Set(bad);
    for (const f of plan.files) if (f.hard && again.has(f.rel)) again.add(f.hard);
    for (const f of plan.files) if (f.hard && again.has(f.hard)) again.add(f.rel);
    for (const rel of again) await unlink(fileOf(to, rel)).catch(() => {});
    await copyData({ from, to, plan: { ...plan, files: plan.files.filter((f) => again.has(f.rel)), links: [], dirs: [] }, signal });
    ({ bad } = await verifyData({ from, to, plan, only: again, signal }));
    if (bad.length) throw moveError('verify', 'copies differ', { files: bad.slice(0, 5) });
  }
  if (signal?.aborted) throw moveError('cancelled', 'cancelled');
  onProgress({ phase: 'finish' });
  finalizeMove({ appData, defaultDir, from, to, plan });
  return { files: plan.files.length, bytes: plan.bytes };
}

/** Call a move off: the pointer forgets it (the old folder stays in use) and what was copied goes again. */
export async function cancelMove({ appData, from, to }) {
  const p = readPointer(appData);
  writePointer(appData, { dir: p.dir, previous: p.previous, move: null });
  if (to && from) await discardCopy({ from, to });
}

/**
 * Remove what a move copied into `to` – only when `to` carries this move's mark, and only the files of the data folder
 * (the plan, made again from `from`); the folder itself when it's empty then.
 */
export async function discardCopy({ from, to }) {
  let mark = null;
  try {
    mark = JSON.parse(readFileSync(join(to, MOVE_MARK), 'utf8'));
  } catch {
    return false;
  }
  if (!mark || !samePath(mark.from, from) || !samePath(mark.to, to)) return false;
  const plan = await planCopy(from).catch(() => ({ files: [], links: [], dirs: [] }));
  for (const f of [...plan.files, ...plan.links]) await unlink(fileOf(to, f.rel)).catch(() => {});
  for (const n of [HISTORY_FILE, MOVED_FILE]) await unlink(join(to, n)).catch(() => {});
  for (const d of [...plan.dirs].sort((a, b) => b.split('/').length - a.split('/').length)) await rmdir(fileOf(to, d)).catch(() => {});
  await unlink(join(to, MOVE_MARK)).catch(() => {});
  await rmdir(to).catch(() => {});
  return true;
}

// ---- the old copy ----------------------------------------------------------------------------------------------------

/** A manifest of copied files that is sane: { from, at, files, links, dirs } (or null). */
function cleanManifest(m) {
  if (!m || typeof m !== 'object' || !abs(m.from) || !Array.isArray(m.files)) return null;
  return { from: m.from, at: Number(m.at) || null, files: m.files, links: Array.isArray(m.links) ? m.links : [], dirs: Array.isArray(m.dirs) ? m.dirs : [] };
}

/** Every old copy a data folder knows of (newest first) that is still there: [{ from, at, files, bytes, manifest }]. */
export function oldCopies(dataDir) {
  let m;
  try {
    m = JSON.parse(readFileSync(join(dataDir, MOVED_FILE), 'utf8'));
  } catch {
    return [];
  }
  const list = [m, ...(Array.isArray(m?.earlier) ? m.earlier : [])].map(cleanManifest).filter(Boolean);
  return list.filter((c) => existsSync(c.from)).map((c) => ({
    from: c.from, at: c.at, files: c.files.length, bytes: c.files.reduce((n, f) => n + (Number(f?.[1]) || 0), 0), manifest: c,
  }));
}

/** What moves left behind: { from (the newest's), froms, at, files, bytes } over every old copy still there, or null. */
export function oldCopyInfo(dataDir) {
  const list = oldCopies(dataDir);
  if (!list.length) return null;
  return { from: list[0].from, froms: list.map((c) => c.from), at: list[0].at, files: list.reduce((n, c) => n + c.files, 0), bytes: list.reduce((n, c) => n + c.bytes, 0) };
}

/**
 * Remove the old copies after moves: of each, every file the move copied – only while it's still the file that was
 * copied (same size and time, and for files up to 64 MB the same bytes) and the new folder still has it (or at least
 * the folder it was in: the app rotates logs and the browser's databases) – the links, the browser caches that weren't
 * copied, then every folder that is empty afterwards, the old folder too. Anything else stays. → { removed, kept,
 * folderGone } (folderGone: every old folder went).
 */
export async function removeOldCopy({ dataDir, appData = null }) {
  let raw;
  try {
    raw = JSON.parse(readFileSync(join(dataDir, MOVED_FILE), 'utf8'));
  } catch {
    throw moveError('noOldCopy', 'no old copy');
  }
  const copies = [raw, ...(Array.isArray(raw?.earlier) ? raw.earlier : [])].map(cleanManifest).filter(Boolean);
  const bad = (from) => !abs(from) || isFsRoot(from) || nesting(from, dataDir) !== null;
  if (!copies.length || bad(copies[0].from)) throw moveError('noOldCopy', 'not an old copy');
  const total = { removed: 0, kept: 0, folderGone: true };
  for (const m of copies) {
    if (bad(m.from) || !existsSync(m.from)) continue;
    const r = await removeOne(m, dataDir);
    total.removed += r.removed;
    total.kept += r.kept;
    if (!r.folderGone) total.folderGone = false;
  }
  rmSync(join(dataDir, MOVED_FILE), { force: true });
  if (appData) {
    const p = readPointer(appData);
    if (p.previous && copies.some((c) => samePath(p.previous, c.from))) writePointer(appData, { dir: p.dir, previous: null, move: p.move });
  }
  return total;
}

/** Is the old file at `p` still exactly what was copied (manifest entry [rel, size, mtimeMs, sha1])? */
function unchanged(p, st, [, size, mtimeMs, sha1]) {
  if (!st.isFile() || st.size !== size) return false;
  if (typeof mtimeMs !== 'number' || Math.abs(st.mtimeMs - mtimeMs) > 1) return false;
  if (typeof sha1 === 'string' && size <= SMALL) {
    try {
      return createHash('sha1').update(readFileSync(p)).digest('hex') === sha1;
    } catch {
      return false;
    }
  }
  return true;
}

/** Does the data folder in use still have this file – or at least the folder it was in? */
function stillInNew(dataDir, rel) {
  const n = safeJoin(dataDir, rel);
  if (!n) return false;
  try {
    if (lstatSync(n).isFile()) return true;
  } catch {
    // not there (any more): its folder, below
  }
  try {
    return lstatSync(dirname(n)).isDirectory();
  } catch {
    return false;
  }
}

async function removeOne(m, dataDir) {
  const from = m.from;
  let removed = 0;
  let kept = 0;
  const dirs = new Set();
  const noteDirs = (rel) => {
    const parts = rel.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
  };
  for (const entry of m.files) {
    const rel = Array.isArray(entry) ? entry[0] : null;
    const p = typeof rel === 'string' ? safeJoin(from, rel) : null;
    if (!p || samePath(p, from)) continue;
    noteDirs(rel);
    let st;
    try {
      st = lstatSync(p);
    } catch {
      continue;
    }
    if (!unchanged(p, st, entry) || !stillInNew(dataDir, rel)) {
      kept++;
      continue;
    }
    try {
      unlinkSync(p);
      removed++;
    } catch (e) {
      // Windows: a read-only file is removed once it's writable
      try {
        if (e.code !== 'EPERM' && e.code !== 'EACCES') throw e;
        chmodSync(p, 0o666);
        unlinkSync(p);
        removed++;
      } catch {
        kept++;
      }
    }
    if (removed % 500 === 0) await sleepTick();
  }
  for (const rel of m.links) {
    const p = typeof rel === 'string' ? safeJoin(from, rel) : null;
    if (!p || samePath(p, from)) continue;
    noteDirs(rel);
    try {
      // the link itself – never what it leads to (a Windows junction goes with rmdir)
      if (lstatSync(p).isSymbolicLink()) {
        try {
          unlinkSync(p);
        } catch {
          rmdirSync(p);
        }
      }
    } catch {
      // gone already
    }
  }
  // (folders the move made again – empty ones too)
  for (const rel of m.dirs) if (typeof rel === 'string' && safeJoin(from, rel) && !rel.split('/').includes('..')) dirs.add(rel);
  rmSync(join(from, MOVED_AWAY_FILE), { force: true });
  // the browser's caches and lock files (not copied – caches it makes again)
  for (const n of SKIP_TOP) if (n !== MOVE_MARK) await rm(join(from, n), { recursive: true, force: true }).catch(() => {});
  // (and what the copy left out of a cache folder: souldew's temporary work folders and the browser's Cache_Data – on a
  // disk that tells case apart, Linux, the browser's "Cache" is a folder of its own next to souldew's "cache": both)
  for (const rel of leftOutOfCache(from)) {
    await rm(join(from, ...rel.split('/')), { recursive: true, force: true }).catch(() => {});
    dirs.add(rel.split('/')[0]); // (emptied by that: it goes with the folders below)
  }
  for (const rel of [...dirs].sort((a, b) => b.split('/').length - a.split('/').length)) {
    try {
      rmdirSync(join(from, ...rel.split('/')));
    } catch {
      // not empty: something souldew didn't copy is in it
    }
  }
  let folderGone = false;
  try {
    for (const n of readdirSync(from)) if (JUNK.has(n) && !isDirSafe(join(from, n))) unlinkSync(join(from, n));
    rmdirSync(from);
    folderGone = true;
  } catch {
    folderGone = !existsSync(from);
  }
  return { removed, kept, folderGone };
}

/** What the copy left out of the cache folders of `from` (SKIP_PATH, as relative paths) – every spelling of "cache" there
 * is (a real folder, never a link: only names inside the old folder itself go). */
function leftOutOfCache(from) {
  const out = [];
  let tops = [];
  try {
    tops = readdirSync(from);
  } catch {
    return out;
  }
  for (const top of tops) {
    if (top.toLowerCase() !== 'cache') continue;
    try {
      if (!lstatSync(join(from, top)).isDirectory()) continue;
      for (const n of readdirSync(join(from, top))) if (SKIP_PATH.some((re) => re.test(`${top}/${n}`))) out.push(`${top}/${n}`);
    } catch {
      // gone or unreadable: nothing of it
    }
  }
  return out;
}

function isDirSafe(p) {
  try {
    return lstatSync(p).isDirectory();
  } catch {
    return true;
  }
}
