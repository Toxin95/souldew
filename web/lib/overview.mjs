// The play view's areas in windows of their own (electron/main.mjs openUndock): "Everything but the game" – the
// companion window, a dashboard – or one area (place and rules, the battle helper, the linked groups, the partners'
// games) beside the game, on another screen if you like.
//
// The app window owns everything: its play view (views/play.mjs) sends the run's doc, the run and what live tracking
// reads (team, battle, place) over a BroadcastChannel – a full picture when a window says hello or the run changes,
// then each doc change and each new live reading. The window's page (web/overview.mjs) only mirrors it: its doc
// (MirrorDoc) takes entries from the channel and nothing else – it never writes, never saves, never syncs. What a
// window asks for ("Back to the main window") comes back over the same channel as an action the app window checks and
// carries out itself. The partners' pictures come the same way, as frames (views/partnerrelay.mjs) – never a second
// stream. Only the desktop app has the windows (window.sls.undock, electron/preload.cjs); in a browser none of this shows.
import { useState, useEffect, useRef, useCallback } from '/vendor/htm-preact.mjs';
import { RunDoc } from './doc.mjs';
import { currentLang } from './i18n.mjs';
import { romTypesNow } from './data.mjs';
import { UNDOCK_GROUPS, cleanUndockList, awayOf, cleanAction } from '/shared/playlayouts.mjs';

export { cleanUndockList, awayOf, cleanAction };

export const OVERVIEW_CHANNEL = 'souldew-overview';

/** The desktop app can open the overview window (not in a browser, not in the overview window itself). */
export const overviewAvailable = () => typeof window !== 'undefined' && !!window.sls?.native && !!window.sls.undock?.open;

/** Message → postMessage; something the structured clone can't take (it shouldn't happen) goes as JSON, without runData. */
function post(ch, msg) {
  if (!ch) return;
  try {
    ch.postMessage(msg);
  } catch {
    try {
      ch.postMessage(JSON.parse(JSON.stringify({ ...msg, runData: null })));
    } catch {
      // the window misses this one – the next change or hello brings it up to date
    }
  }
}

/** The look of this page: colour scheme, souldew+ skin (with its stylesheet), streamer mode – the window copies it. */
function lookNow() {
  const r = document.documentElement;
  const skin = r.dataset.skin || null;
  return {
    theme: r.dataset.theme || null,
    skin,
    skinCss: skin ? document.querySelector(`style[data-cos-skin="${CSS.escape(skin)}"]`)?.textContent || null : null,
    streamer: r.classList.contains('streamer'),
  };
}

function snapshot({ doc, manifest, runData, me, live }) {
  const run = !!(doc && manifest && doc.runId === manifest.id);
  return {
    type: 'snap', lang: currentLang(), look: lookNow(), romTypes: romTypesNow(), live,
    runId: run ? doc.runId : null, manifest: run ? manifest : null, entries: run ? doc.entries : null, runData: run ? runData : null, me: run ? me : null,
  };
}

let sessions = 0; // play views mounted right now (a game reopened mounts the new one before the old one is gone)

/**
 * The app window's side, early in the play view: which area windows are open (the main process says so), open and
 * close them. When the game closes the windows close too – not when the same game only reopens (a new clock), which
 * mounts a new play view right away.
 */
export function useUndock() {
  const [list, setList] = useState([]);
  const available = overviewAvailable();
  useEffect(() => {
    if (!available) return undefined;
    sessions++;
    let live = true;
    window.sls.undock.state().then((v) => live && setList(cleanUndockList(v)), () => {});
    const off = window.sls.on('undock', (v) => setList(cleanUndockList(v)));
    return () => {
      live = false;
      off?.();
      sessions--;
      setTimeout(() => {
        if (sessions === 0) window.sls.undock.close(null).catch(() => {});
      }, 1500);
    };
  }, [available]);
  const open = useCallback((group) => {
    if (available && UNDOCK_GROUPS.includes(group)) window.sls.undock.open(group).catch(() => {});
  }, [available]);
  const close = useCallback((group = null) => {
    if (available) window.sls.undock.close(group && UNDOCK_GROUPS.includes(group) ? group : null).catch(() => {});
  }, [available]);
  return { available, list, any: list.length > 0, has: (g) => list.some((x) => x.group === g), away: (id) => awayOf(list, id), open, close };
}

/**
 * The app window's side, next to the dock: while the overview window is open, send it what it shows. `live`: the play
 * view's reading – { label, isRun, here, liveOn, game, gen, battle, mine, liveGame, noMoves, noItems, status }.
 */
export function useOverviewSync(open, { doc, manifest, runData, me, live }, onAction = null) {
  const chan = useRef(null);
  const latest = useRef(null);
  latest.current = { doc, manifest, runData, me, live };
  const act = useRef(onAction);
  act.current = onAction;
  useEffect(() => {
    if (!open || typeof BroadcastChannel !== 'function') return undefined;
    const ch = new BroadcastChannel(OVERVIEW_CHANNEL);
    chan.current = ch;
    // "hello" (the whole picture again) and the few actions a window may ask for – checked here, carried out by the
    // play view (nothing a window sends ever writes the run)
    ch.onmessage = (e) => {
      if (e.data?.type === 'hello') post(ch, snapshot(latest.current));
      else if (e.data?.type === 'action') {
        const a = cleanAction(e.data);
        if (a) act.current?.(a);
      }
    };
    post(ch, snapshot(latest.current));
    // the colour scheme, a skin or streamer mode changed: the window follows
    const mo = new MutationObserver(() => post(ch, { type: 'look', look: lookNow() }));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin', 'class'] });
    return () => {
      mo.disconnect();
      post(ch, { type: 'bye' });
      ch.close();
      chan.current = null;
    };
  }, [open]);
  // every doc change, as it happens (own and the partners')
  useEffect(() => {
    if (!open || !doc) return undefined;
    return doc.subscribe((keys) => {
      const entries = {};
      for (const k of keys) entries[k] = Object.hasOwn(doc.entries, k) ? doc.entries[k] : null;
      post(chan.current, { type: 'doc', runId: doc.runId, entries });
    });
  }, [open, doc]);
  // another run, its data (the ROM's types arrive later) or who plays here: the whole picture again
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (open) post(chan.current, snapshot(latest.current));
  }, [doc, manifest, runData, me]);
  // the live reading: only when something in it changed (the play view reads the game's memory every 700 ms)
  const liveKey = open ? JSON.stringify(live) : '';
  const romTypes = open ? romTypesNow() : null;
  useEffect(() => {
    if (open) post(chan.current, { type: 'live', live, romTypes });
  }, [open, liveKey, romTypes]);
}

/** A window asks the app window (views/play.mjs) for something – what cleanAction lets through. */
export function askAppWindow(action) {
  if (typeof BroadcastChannel !== 'function') return;
  const ch = new BroadcastChannel(OVERVIEW_CHANNEL);
  try {
    ch.postMessage({ type: 'action', ...action });
  } finally {
    ch.close();
  }
}

/**
 * The overview window's copy of the run's doc: the app window's entries, read with RunDoc's own get / scan / subscribe.
 * Read-only – a write (a component that would change something) does nothing, nothing is saved or sent anywhere.
 */
export class MirrorDoc extends RunDoc {
  /** Take the app window's entries (all of them: `replace`; or only the ones that changed) and tell the subscribers. */
  mirror(entries, { replace = false } = {}) {
    if (replace) this.entries = {};
    const keys = [];
    for (const [k, e] of Object.entries(entries || {})) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (e && typeof e === 'object') this.entries[k] = e;
      else delete this.entries[k];
      keys.push(k);
    }
    if (replace || keys.length) for (const fn of this.listeners) fn(keys, true, null);
  }

  set() {}
  batch() {}
  setAt() {
    return false;
  }
  merge() {
    return [];
  }
  _persistSoon() {}
  _persistLocal() {}
  _saveToServer() {
    return Promise.resolve();
  }
  load() {
    return Promise.resolve(this);
  }
}
