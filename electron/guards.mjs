// Security checks for the Electron shell: navigation, external links, permissions and IPC senders – and the window size.
// Pure functions (no 'electron' import), so they are testable with node --test (test/guards.test.mjs).

/** Origin of a URL ('http://localhost:47390'), or null when it can't be parsed / has no real origin. */
export function originOf(url) {
  try {
    const o = new URL(url).origin;
    return o && o !== 'null' ? o : null;
  } catch {
    return null;
  }
}

/**
 * Same scheme, host and port. Unlike `url.startsWith(appUrl)` this can't be fooled by
 * 'http://localhost:47390@evil.com/' or 'http://localhost:473901/'.
 */
export function sameOrigin(url, appUrl) {
  const a = originOf(url);
  return !!a && a === originOf(appUrl);
}

/** The URL to hand to shell.openExternal, or null: only https:, never with user name / password. */
export function safeExternalUrl(url) {
  if (typeof url !== 'string' || url.length > 4096) return null;
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname) return null;
  return u.href;
}

/**
 * The sign-in page of the souldew accounts service for shell.openExternal, or null: https without user info, or – for a
 * development service on this computer (SLS_ACCOUNTS_URL) – http on 127.0.0.1 / localhost / [::1]. Only the local
 * server's account module asks for this, with the address it built itself.
 */
export function signInUrl(url) {
  if (typeof url !== 'string' || url.length > 4096) return null;
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.username || u.password || !u.hostname) return null;
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
  if (u.protocol === 'https:' || (u.protocol === 'http:' && local)) return u.href;
  return null;
}

/** Where a subframe (the emulator iframe) may navigate: the app itself, or an empty document. */
export function subframeNavigationAllowed(url, appUrl) {
  return sameOrigin(url, appUrl) || url === 'about:blank' || url === 'about:srcdoc';
}

/**
 * Permissions the app actually uses: fullscreen (Play view + emulator iframe) and writing text to the
 * clipboard (copy buttons, navigator.clipboard.writeText). Audio autoplay is a command-line switch, not a
 * permission; WebRTC with a canvas stream needs no 'media' permission; pointer lock is disabled on purpose
 * (web/player.html). Everything else is denied.
 */
export const APP_PERMISSIONS = new Set(['fullscreen', 'clipboard-sanitized-write']);

/** Allow `permission` only for the app's own origin (`requestingUrl` may be a full URL or an origin). */
export function permissionAllowed(permission, requestingUrl, appUrl) {
  return APP_PERMISSIONS.has(permission) && !!appUrl && sameOrigin(requestingUrl, appUrl);
}

/**
 * IPC may only come from the app window's main frame while it shows the app origin (not from an iframe,
 * another window or a page it navigated to). `event` is an ipcMain event, `webContents` the app window's.
 */
export function isTrustedIpcSender(event, webContents, appUrl) {
  if (!event || !webContents || !appUrl) return false;
  if (event.sender !== webContents) return false;
  const frame = event.senderFrame;
  if (!frame) return false; // the frame navigated away or was destroyed meanwhile
  const main = webContents.mainFrame;
  const isMain = frame === main || (!frame.parent && !!main && frame.processId === main.processId && frame.routingId === main.routingId);
  return isMain && sameOrigin(frame.url, appUrl);
}

/**
 * Colours for the Windows title bar buttons, sent by the page ({ color, symbolColor }): only plain #rrggbb values
 * are passed on to win.setTitleBarOverlay – anything else is ignored (null).
 */
export function titleBarColors(colors) {
  if (!colors || typeof colors !== 'object') return null;
  const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : null);
  const color = hex(colors.color);
  const symbolColor = hex(colors.symbolColor);
  return color && symbolColor ? { color, symbolColor } : null;
}

/**
 * The window's first size: 1360×880 (at least 980×640), but never larger than the screen's work area – the Steam Deck
 * has 1280×800, small laptops less. `workArea` is screen.getPrimaryDisplay().workAreaSize (null: unknown).
 */
export function initialWindowSize(workArea) {
  const size = { width: 1360, height: 880, minWidth: 980, minHeight: 640 };
  const w = Number(workArea?.width);
  const h = Number(workArea?.height);
  if (!(w > 0 && h > 0)) return size;
  const width = Math.min(size.width, Math.floor(w));
  const height = Math.min(size.height, Math.floor(h));
  return { width, height, minWidth: Math.min(size.minWidth, width), minHeight: Math.min(size.minHeight, height) };
}

// ---- the run overview in a window of its own (electron/main.mjs openOverview, web/overview.html) ----------------------

/** The one page the run overview window shows. */
export const OVERVIEW_PATH = '/overview.html';

/** Where the overview window may navigate (main frame, redirects): its own page on the app origin – nothing else. */
export function overviewNavigationAllowed(url, appUrl) {
  if (!sameOrigin(url, appUrl)) return false;
  try {
    return new URL(url).pathname === OVERVIEW_PATH;
  } catch {
    return false;
  }
}

/** The overview window's usual size and the smallest it can be made. */
export const OVERVIEW_SIZE = { width: 400, height: 760, minWidth: 320, minHeight: 360 };

const int = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
function rectOf(r) {
  const x = int(r?.x);
  const y = int(r?.y);
  const width = int(r?.width);
  const height = int(r?.height);
  return x !== null && y !== null && width > 0 && height > 0 ? { x, y, width, height } : null;
}
const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

/**
 * The windows of the play view's areas (electron/main.mjs openUndock – "Everything but the game" and one area on its
 * own): their usual size and the smallest they can be made. "all" is the companion window, a dashboard.
 */
export const UNDOCK_SIZES = {
  all: { width: 1280, height: 800, minWidth: 520, minHeight: 420 },
  place: { width: 420, height: 640, minWidth: 320, minHeight: 360 },
  battle: { width: 440, height: 800, minWidth: 320, minHeight: 360 },
  team: { width: 560, height: 720, minWidth: 340, minHeight: 360 },
  partners: { width: 960, height: 600, minWidth: 360, minHeight: 300 },
};

/**
 * Where an area's window opens. `saved`: its bounds from last time (config.json); `displays`: the work areas of the
 * connected screens ([{ x, y, width, height }], screen.getAllDisplays()); `main`: the app window's bounds; `size`: the
 * window's usual size (UNDOCK_SIZES / OVERVIEW_SIZE). The saved place while the window's title strip is still on one of
 * the screens (enough of it to grab and drag it) – smaller if that screen is smaller now. Otherwise (first time, a
 * screen unplugged since, nonsense in the config): with `other`, on another screen than the app window's when there is
 * one – the companion ("all") filling it, a single area in its middle; else right next to the app window on its screen
 * when there is room, else at that screen's right edge, over the app window. Without any display information only the
 * size ({ width, height }: the system places it).
 */
export function undockPlacement(saved, displays, main, size = OVERVIEW_SIZE, { other = false, fill = false } = {}) {
  const areas = (Array.isArray(displays) ? displays : []).map(rectOf).filter(Boolean);
  const { width: W, height: H, minWidth, minHeight } = size;
  const s = rectOf(saved);
  if (s && s.width >= minWidth && s.height >= minHeight && s.width <= 16384 && s.height <= 16384) {
    const on = areas.find((a) => overlap(s.x, s.x + s.width, a.x, a.x + a.width) >= 80 && overlap(s.y, s.y + 32, a.y, a.y + a.height) >= 24);
    if (on) return { x: s.x, y: s.y, width: Math.min(s.width, on.width), height: Math.min(s.height, on.height) };
  }
  const m = rectOf(main);
  const centre = m ? { x: m.x + m.width / 2, y: m.y + m.height / 2 } : null;
  const a = (centre && areas.find((d) => centre.x >= d.x && centre.x < d.x + d.width && centre.y >= d.y && centre.y < d.y + d.height)) || areas[0];
  if (!a) return { width: W, height: H };
  const elsewhere = other ? areas.find((d) => d !== a) : null;
  if (elsewhere) {
    if (fill) return { x: elsewhere.x, y: elsewhere.y, width: elsewhere.width, height: elsewhere.height };
    const width = Math.min(W, elsewhere.width);
    const height = Math.min(H, elsewhere.height);
    return { x: elsewhere.x + Math.round((elsewhere.width - width) / 2), y: elsewhere.y + Math.round((elsewhere.height - height) / 2), width, height };
  }
  const width = Math.min(W, a.width);
  const height = Math.min(Math.max(m ? m.height : H, 480), H, a.height);
  const gap = 8;
  const x = m && m.x + m.width + gap + width <= a.x + a.width ? m.x + m.width + gap : a.x + a.width - width;
  const y = m ? Math.min(Math.max(m.y, a.y), a.y + a.height - height) : a.y + Math.round((a.height - height) / 2);
  return { x, y, width, height };
}

/** Where the (pre-3.3) overview window opens – undockPlacement with its size, beside the app window. */
export function overviewPlacement(saved, displays, main) {
  return undockPlacement(saved, displays, main, OVERVIEW_SIZE);
}
