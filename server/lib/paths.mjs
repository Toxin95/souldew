// Path layout. Code (web/, shared/, bundled tools) can live read-only inside the .app bundle / the install folder;
// everything the app writes goes to the data directory (~/Library/Application Support/SoulLink Studio on macOS,
// %APPDATA%\SoulLink Studio on Windows, ~/.config/SoulLink Studio on Linux when running as an app, the project folder
// in development).
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve, isAbsolute, sep } from 'node:path';

export const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const DEV = !process.env.SLS_DATA_DIR;
export const DATA_DIR = process.env.SLS_DATA_DIR ? resolve(process.env.SLS_DATA_DIR) : APP_ROOT;

/** Tools shipped with the app (randomizer, bridge, Java runtime). */
export const BUNDLED_TOOLS = process.env.SLS_TOOLS_DIR ? resolve(process.env.SLS_TOOLS_DIR) : join(APP_ROOT, 'tools');
/** Tools downloaded at runtime (emulators, randomizer fallback). */
export const TOOLS_DIR = DEV ? join(APP_ROOT, 'tools') : join(DATA_DIR, 'tools');

export const RUNS_DIR = join(DATA_DIR, 'runs');
export const LIBRARY_DIR = DEV ? join(APP_ROOT, 'library') : join(DATA_DIR, 'Library');
export const CACHE_DIR = DEV ? join(APP_ROOT, 'runs', '.cache') : join(DATA_DIR, 'cache');
export const CONFIG_PATH = join(DATA_DIR, DEV ? 'runs/config.json' : 'config.json');

export const WEB_DIR = join(APP_ROOT, 'web');
export const SHARED_DIR = join(APP_ROOT, 'shared');
export const NODE_MODULES = join(APP_ROOT, 'node_modules');

// ---- a data folder that was moved (Settings › Games › Data folder, server/lib/datamove.mjs) ----------------------------
// Save files, save states and the 3DS / core save folders of a library game are keyed by the game's path – which
// starts with the data folder when the game is in souldew's own library. So that a move doesn't lose them, keys are
// always made from the path as it was in the folder's first place (`origin`), and a path the page or a run still has
// from an earlier place (`previous`) is read as the same file in the folder's place now. The mover writes this file
// into the new folder; it never changes while the app runs (a move always ends in a restart).
export const HISTORY_FILE = 'data-folder.json';

function readHistory() {
  if (DEV) return { origin: null, previous: [] };
  try {
    const h = JSON.parse(readFileSync(join(DATA_DIR, HISTORY_FILE), 'utf8'));
    const abs = (p) => typeof p === 'string' && p.length < 4096 && isAbsolute(p);
    return { origin: abs(h?.origin) ? h.origin : null, previous: Array.isArray(h?.previous) ? h.previous.filter(abs).slice(-20) : [] };
  } catch {
    return { origin: null, previous: [] };
  }
}
export const DATA_HISTORY = readHistory();

const WIN = process.platform === 'win32';
const withSep = (p) => {
  const r = resolve(p);
  return r.endsWith(sep) ? r : r + sep;
};
const fold = (s) => (WIN ? s.toLowerCase().replaceAll('/', '\\') : s);
/** Replace a folder prefix (with its separator) wherever it occurs in `s`; longest prefixes first. */
function swapPrefixes(s, from, to) {
  let out = String(s);
  for (const f of [...new Set(from.map(withSep))].sort((a, b) => b.length - a.length)) {
    if (fold(f) === fold(to)) continue;
    let at = fold(out).indexOf(fold(f));
    while (at >= 0) {
      out = out.slice(0, at) + to + out.slice(at + f.length);
      at = fold(out).indexOf(fold(f), at + to.length);
    }
  }
  return out;
}

/**
 * The key a save of `s` (a library id, a save key) is filed under: the data folder's path in it as it was in the
 * folder's first place – the same before and after any move. Unchanged for a folder that never moved.
 */
export function stableKey(s, history = DATA_HISTORY, dataDir = DATA_DIR) {
  if (!history.origin || s == null) return s;
  return swapPrefixes(s, [dataDir, ...history.previous], withSep(history.origin));
}

/** A path from an earlier place of the data folder, as it is now (other paths unchanged). */
export function currentPath(p, history = DATA_HISTORY, dataDir = DATA_DIR) {
  if (!history.previous.length || typeof p !== 'string') return p;
  return swapPrefixes(p, history.previous, withSep(dataDir));
}
