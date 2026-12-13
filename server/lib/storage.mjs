// Settings › Games › Storage: how much of the disk each part of the data folder takes, and cleaning up what souldew
// makes again by itself (the cache) or what the player threw away (deleted runs, runs/.trash).
import { lstat, readdir, rm } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

/** The parts, in the order the page lists them. `clean`: what "Clean up" may empty. */
export const PARTS = ['library', 'runs', 'builds3ds', 'saves', 'cache', 'trash', 'backups', 'tools', 'other'];
export const CLEANABLE = ['cache', 'trash'];

/** Which part a file belongs to, by its path inside the data folder (with `/`). */
export function partOf(rel, builds = new Set()) {
  if (builds.has(rel)) return 'builds3ds';
  const top = rel.split('/')[0];
  const low = top.toLowerCase();
  if (low === 'library') return 'library';
  if (rel.startsWith('runs/.trash/')) return 'trash';
  if (top === 'runs') return 'runs';
  if (top === 'Saves' || top === 'native' || top === 'intro-saves' || rel.startsWith('ctr/saves/')) return 'saves';
  // (the browser's own cache: "Cache/Cache_Data" – the same folder as souldew's cache on a disk that ignores case)
  if (/^cache\/cache_data(\/|$)/i.test(rel)) return 'other';
  if (low === 'cache') return 'cache'; // ("Cache" on a disk that ignores case: the browser made the folder first)
  if (top === 'backups') return 'backups';
  if (top === 'tools') return 'tools';
  return 'other';
}

/**
 * The 3DS game files built into runs: [{ rel, ended }] – a run's own copy of its game (1–4 GB each). `runs`: the run
 * manifests with `ended` (the run is over: won, failed or ended).
 */
export function ctrBuilds(runs, dataDir, runsDir) {
  const out = [];
  for (const r of runs || []) {
    if (r?.game?.system !== '3ds' || !r.outputs || typeof r.outputs !== 'object') continue;
    for (const o of Object.values(r.outputs)) {
      if (typeof o?.rom !== 'string' || !o.rom || o.rom.includes('/') || o.rom.includes('\\') || o.rom.startsWith('.')) continue;
      out.push({ rel: relative(dataDir, join(runsDir, r.id, o.rom)).split(sep).join('/'), ended: !!r.ended });
    }
  }
  return out;
}

/**
 * Sizes of the data folder's parts: { parts: { library: bytes, … }, total, endedBuilds3ds, sharedBuilds3ds }. Links are
 * not followed; a file with two names (a 3DS game linked from the library into its run) counts once – under the first
 * name found, and `sharedBuilds3ds` says how much of the runs' games are such links (they free nothing).
 */
export async function storageReport({ dataDir, runsDir, runs = [] }) {
  const builds = ctrBuilds(runs, dataDir, runsDir);
  const buildSet = new Set(builds.map((b) => b.rel));
  const endedSet = new Set(builds.filter((b) => b.ended).map((b) => b.rel));
  const parts = Object.fromEntries(PARTS.map((p) => [p, 0]));
  const seen = new Set();
  let total = 0;
  let endedBuilds3ds = 0;
  let sharedBuilds3ds = 0;
  let n = 0;
  const walk = async (dir) => {
    let names = [];
    try {
      names = await readdir(dir);
    } catch {
      return;
    }
    for (const name of names) {
      const p = join(dir, name);
      let st;
      try {
        st = await lstat(p);
      } catch {
        continue;
      }
      if (st.isDirectory()) {
        await walk(p);
        continue;
      }
      if (!st.isFile()) continue;
      const rel = relative(dataDir, p).split(sep).join('/');
      if (st.nlink > 1) {
        const key = `${st.dev}:${st.ino}`;
        if (seen.has(key)) {
          if (buildSet.has(rel)) sharedBuilds3ds += st.size;
          continue;
        }
        seen.add(key);
      }
      const part = partOf(rel, buildSet);
      parts[part] += st.size;
      total += st.size;
      if (endedSet.has(rel)) endedBuilds3ds += st.size;
      if (++n % 2000 === 0) await new Promise((r) => setImmediate(r));
    }
  };
  await walk(dataDir);
  return { parts, total, endedBuilds3ds, sharedBuilds3ds };
}

/**
 * Empty the parts asked for ('cache', 'trash') – their folders stay. The cache is made again when needed; deleted runs
 * (runs/.trash) are gone for good. → { freed } (bytes).
 */
export async function cleanStorage(what, { cacheDir, runsDir, dataDir, runs = [] }) {
  const list = (Array.isArray(what) ? what : [what]).filter((w) => CLEANABLE.includes(w));
  if (!list.length) return { freed: 0 };
  const before = await storageReport({ dataDir, runsDir, runs });
  for (const w of list) {
    const dir = w === 'cache' ? cacheDir : join(runsDir, '.trash');
    let names = [];
    try {
      names = await readdir(dir);
    } catch {
      continue;
    }
    for (const n of names) {
      if (w === 'cache' && n.toLowerCase() === 'cache_data') continue; // (the browser's, in use while the app runs)
      await rm(join(dir, n), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
    }
  }
  const after = await storageReport({ dataDir, runsDir, runs });
  return { freed: Math.max(0, before.total - after.total), report: after };
}
