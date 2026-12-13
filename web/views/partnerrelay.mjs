// The partners' pictures in a window of their own (web/overview.mjs – the companion window or "Partner screens" on
// their own): the app window keeps the one stream per partner it has (lib/sync.mjs) and passes its frames on over a
// BroadcastChannel – no window ever opens a second stream.
//
// A video stream goes over as its decoded frames, as they are (VideoFrame.copyTo – the planes, no encoding, no
// decoding: measured, encoding three partners as WebP took about half a processor core), up to RELAY_FPS a second; the
// window puts them back into a stream of its own (a track generator, else a canvas), so the tiles there play it like
// any partner's video. Where the frames can't be read as planes, they go as pixels read from a small canvas; where
// none of that exists, as WebP stills. A partner who sends stills: their still, as it is. Nothing is passed on while
// no window that shows partners is visible (each says so: hello / vis / bye).
//
// The window side (relayLink) looks like a SyncLink to views/partnerscreen.mjs (watchPartnerScreen).
import { html, useEffect, useRef, useCallback, useState } from '/vendor/htm-preact.mjs';
import { Watch } from './partnerscreen.mjs';
import { viewMeta, cleanRelayMessage, cleanReceiverMessage } from '../lib/relaymsg.mjs';

export { viewMeta, cleanRelayMessage };

export const FRAMES_CHANNEL = 'souldew-frames';
/** Frames a second per partner while a window shows them (the partners' own video runs at 30). */
export const RELAY_FPS = 30;
/** The WebP fallback's rate (encoding is the expensive part). */
const STILL_FPS = 10;

// ---- the app window: reading a frame ------------------------------------------------------------------------------

/** A video frame's planes as they are: { data, format, codedWidth, codedHeight, layout, w, h } – or null (opaque). */
async function planes(frame) {
  if (!frame.format) return null;
  try {
    const data = new ArrayBuffer(frame.allocationSize());
    const layout = await frame.copyTo(data);
    return { kind: 'planes', data, format: frame.format, codedWidth: frame.codedWidth, codedHeight: frame.codedHeight, layout, w: frame.displayWidth, h: frame.displayHeight };
  } catch {
    return null;
  }
}

/** Pixels from a small canvas (a frame without readable planes, a video element): RGBA. */
function pixels(src, w, h, canvasRef) {
  if (!(w > 0 && h > 0)) return null;
  let c = canvasRef.current;
  if (!c || c.width !== w || c.height !== h) {
    c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    canvasRef.current = c;
  }
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h);
  return { kind: 'planes', data: d.data.buffer, format: 'RGBA', codedWidth: w, codedHeight: h, layout: [{ offset: 0, stride: w * 4 }], w, h };
}

/** A WebP (or JPEG) still – the last way out, where frames can't be rebuilt in the window. */
async function encode(src, w, h, canvasRef) {
  if (!(w > 0 && h > 0)) return null;
  let c = canvasRef.current;
  if (!c || c.width !== w || c.height !== h) {
    c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    canvasRef.current = c;
  }
  c.getContext('2d').drawImage(src, 0, 0, w, h);
  if (c.convertToBlob) {
    const b = await c.convertToBlob({ type: 'image/webp', quality: 0.92 }).catch(() => null);
    return b?.type === 'image/webp' ? b : c.convertToBlob({ type: 'image/jpeg', quality: 0.92 }).catch(() => null);
  }
  return new Promise((r) => c.toBlob((b) => r(b), 'image/webp', 0.92));
}

/** Frames can be rebuilt on the window's side (VideoFrame from planes). */
const rawOk = () => typeof window.VideoFrame === 'function';

/**
 * Pumps a video stream's frames to `send(msg)` until the returned stop() – with the browser's track processor where
 * there is one (a copy of the track, so the tile's own picture is never touched), else from a hidden video element.
 * msg: { kind: 'planes', … } or { kind: 'still', blob }.
 */
function pumpStream(stream, send) {
  let stop = false;
  let last = 0;
  let busy = false;
  const canvas = { current: null };
  const raw = rawOk();
  const fps = raw ? RELAY_FPS : STILL_FPS;
  const due = () => !busy && performance.now() - last >= 1000 / fps - 2;
  const out = async (src, w, h, frame) => {
    busy = true;
    last = performance.now();
    try {
      const m = raw ? (frame && (await planes(frame))) || pixels(src, w, h, canvas) : await encode(src, w, h, canvas).then((blob) => blob && { kind: 'still', blob });
      if (m && !stop) send(m);
    } catch {
      // the next frame
    } finally {
      busy = false;
    }
  };
  const track = stream?.getVideoTracks?.()[0];
  if (!track) return () => {};
  if (typeof window.MediaStreamTrackProcessor === 'function') {
    const copy = track.clone();
    const reader = new window.MediaStreamTrackProcessor({ track: copy, maxBufferSize: 1 }).readable.getReader();
    (async () => {
      while (!stop) {
        const { value: frame, done } = await reader.read().catch(() => ({ done: true }));
        if (done || !frame) break;
        if (due()) await out(frame, frame.displayWidth, frame.displayHeight, frame);
        frame.close();
      }
    })();
    return () => {
      stop = true;
      reader.cancel().catch(() => {});
      copy.stop();
    };
  }
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  v.setAttribute('aria-hidden', 'true');
  v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(v);
  v.play?.().catch(() => {});
  let rv = 0;
  const tick = () => {
    if (stop) return;
    if (due() && v.videoWidth) out(v, v.videoWidth, v.videoHeight, null);
    rv = v.requestVideoFrameCallback ? v.requestVideoFrameCallback(tick) : setTimeout(tick, 1000 / fps);
  };
  tick();
  return () => {
    stop = true;
    if (v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(rv);
    clearTimeout(rv);
    v.srcObject = null;
    v.remove();
  };
}

/**
 * The app window's side: while a window may show the partners (mounted then), one watcher per partner – and their
 * frames over the channel while one of those windows is visible. Draws nothing.
 */
export function PartnerRelay({ link, slots }) {
  const chan = useRef(null);
  const last = useRef({}); // slot → { meta, still } – a window that says hello gets them at once
  const pumps = useRef({}); // slot → { stream, stop }
  const streams = useRef({}); // slot → the partner's video stream now
  const urls = useRef({}); // slot → the still being fetched
  const receivers = useRef(new Map()); // window id → visible
  const [watching, setWatching] = useState(false); // a window that shows partners is visible
  const watchingRef = useRef(false);
  watchingRef.current = watching;
  const post = (m) => {
    try {
      chan.current?.postMessage(m);
    } catch {
      // a frame the channel can't take: the next one comes
    }
  };
  const frame = (slot, m) => {
    const at = Date.now();
    if (m.kind === 'still') {
      last.current[slot] = { ...(last.current[slot] || {}), still: m.blob, at };
      post({ type: 'frame', slot, blob: m.blob, at });
    } else {
      const { data, format, codedWidth, codedHeight, layout, w, h } = m;
      post({ type: 'raw', slot, at, data, format, codedWidth, codedHeight, layout, w, h });
    }
  };
  // a partner's video pumps only while someone looks
  const sync = () => {
    for (const [slot, stream] of Object.entries(streams.current)) {
      const p = pumps.current[slot];
      const want = watchingRef.current && stream;
      if (p && (!want || p.stream !== stream)) {
        p.stop();
        delete pumps.current[slot];
      }
      if (want && !pumps.current[slot]) pumps.current[slot] = { stream, stop: pumpStream(stream, (m) => frame(slot, m)) };
    }
  };
  useEffect(() => {
    if (typeof BroadcastChannel !== 'function') return undefined;
    const ch = new BroadcastChannel(FRAMES_CHANNEL);
    chan.current = ch;
    ch.onmessage = (e) => {
      const m = cleanReceiverMessage(e.data);
      if (!m) return;
      if (m.type === 'bye') receivers.current.delete(m.id);
      else receivers.current.set(m.id, m.visible);
      setWatching([...receivers.current.values()].some(Boolean));
      if (m.type === 'hello') {
        for (const [slot, l] of Object.entries(last.current)) {
          if (l.meta) post({ type: 'view', slot, view: l.meta });
          if (l.still) post({ type: 'frame', slot, blob: l.still, at: l.at });
        }
      }
    };
    ch.postMessage({ type: 'ask' }); // (windows opened before this say hello again)
    return () => {
      for (const p of Object.values(pumps.current)) p.stop();
      pumps.current = {};
      ch.close();
      chan.current = null;
    };
  }, []);
  useEffect(sync, [watching]);
  const onView = useCallback((slot, v) => {
    const meta = viewMeta(v);
    last.current[slot] = { ...(last.current[slot] || {}), meta };
    post({ type: 'view', slot, view: meta });
    streams.current[slot] = v?.mode === 'stream' ? v.stream : null;
    sync();
    if (v?.mode === 'image' && v.url && urls.current[slot] !== v.url) {
      urls.current[slot] = v.url;
      fetch(v.url).then((r) => r.blob()).then((b) => b && urls.current[slot] === v.url && frame(slot, { kind: 'still', blob: b })).catch(() => {});
    }
  }, []);
  // a partner who left the list: their pump stops
  useEffect(() => {
    for (const s of Object.keys(streams.current)) if (!slots.includes(s)) streams.current[s] = null;
    sync();
  }, [slots.join(',')]);
  if (!link) return null;
  return html`${slots.map((slot) => html`<${Watch} key=${slot} link=${link} slot=${slot} onView=${onView} />`)}`;
}

// ---- the window ---------------------------------------------------------------------------------------------------

/** A stream the window plays a partner's frames into: a track generator, else a canvas that is captured. */
function frameSink() {
  if (typeof window.MediaStreamTrackGenerator === 'function') {
    const gen = new window.MediaStreamTrackGenerator({ kind: 'video' });
    const writer = gen.writable.getWriter();
    let busy = false;
    return {
      stream: new MediaStream([gen]),
      put(vf) {
        if (busy) return vf.close(); // (the sink is behind: this frame goes, the next one comes)
        busy = true;
        writer.write(vf).catch(() => {}).finally(() => { busy = false; });
      },
      close: () => writer.close().catch(() => {}),
    };
  }
  const c = document.createElement('canvas');
  const stream = c.captureStream?.() || null;
  return {
    stream,
    put(vf) {
      if (c.width !== vf.displayWidth || c.height !== vf.displayHeight) {
        c.width = vf.displayWidth;
        c.height = vf.displayHeight;
      }
      c.getContext('2d').drawImage(vf, 0, 0);
      vf.close();
    },
    close() {},
  };
}

/**
 * The window's side: something that looks like a SyncLink to views/partnerscreen.mjs (watchPartnerScreen) and gets
 * its pictures from the channel. It says when the window is visible (the app window only sends then). close() when
 * the window goes.
 */
export function relayLink() {
  const subs = new Map(); // slot → Set(cb)
  const state = {}; // slot → { meta, url, at, sink, stream }
  const urls = {}; // slot → [older still URLs to let go]
  const id = `w${Math.random().toString(36).slice(2, 10)}`;
  const ch = typeof BroadcastChannel === 'function' ? new BroadcastChannel(FRAMES_CHANNEL) : null;
  const viewOf = (slot) => {
    const s = state[slot];
    if (!s) return { known: false };
    const base = { ...s.meta, known: true, active: s.meta?.active !== false };
    if (s.stream) return { ...base, mode: 'stream', stream: s.stream, at: s.at || 0 };
    return { ...base, mode: s.url ? 'image' : null, url: s.url || null, at: s.at || 0 };
  };
  const tell = (slot) => {
    for (const cb of subs.get(slot) || []) cb(viewOf(slot));
  };
  const visible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
  const onVis = () => ch?.postMessage({ type: 'vis', id, visible: visible() });
  if (ch) {
    ch.onmessage = (e) => {
      if (e.data?.type === 'ask') return void ch.postMessage({ type: 'hello', id, visible: visible() });
      const m = cleanRelayMessage(e.data);
      if (!m) return;
      const s = (state[m.slot] ||= { meta: { known: true }, url: null, at: 0 });
      if (m.type === 'view') {
        s.meta = m.view;
        tell(m.slot);
        return;
      }
      if (m.type === 'raw') {
        let vf;
        try {
          vf = new window.VideoFrame(new Uint8Array(m.data), { format: m.format, codedWidth: m.codedWidth, codedHeight: m.codedHeight, layout: m.layout,
            displayWidth: m.w, displayHeight: m.h, timestamp: m.at * 1000 });
        } catch {
          return; // a format this window can't take
        }
        const fresh = !s.sink;
        s.sink ||= frameSink();
        s.stream = s.sink.stream;
        s.at = m.at;
        s.sink.put(vf);
        if (fresh) tell(m.slot); // (the stream plays on by itself – the tiles only need it once)
        return;
      }
      const url = URL.createObjectURL(m.blob);
      // (the picture before stays until the new one has drawn – the one before that can go)
      const old = (urls[m.slot] ||= []);
      old.push(url);
      while (old.length > 3) URL.revokeObjectURL(old.shift());
      s.url = url;
      s.at = m.at;
      tell(m.slot);
    };
    ch.postMessage({ type: 'hello', id, visible: visible() });
    document.addEventListener?.('visibilitychange', onVis);
    addEventListener?.('pagehide', () => ch.postMessage({ type: 'bye', id }));
  }
  return {
    watchPartnerScreen(cb, slot) {
      if (!subs.has(slot)) subs.set(slot, new Set());
      subs.get(slot).add(cb);
      cb(viewOf(slot));
      return () => subs.get(slot)?.delete(cb);
    },
    close() {
      document.removeEventListener?.('visibilitychange', onVis);
      try {
        ch?.postMessage({ type: 'bye', id });
      } catch {
        // closed
      }
      ch?.close();
      for (const s of Object.values(state)) s.sink?.close();
      for (const list of Object.values(urls)) for (const u of list) URL.revokeObjectURL(u);
    },
  };
}
