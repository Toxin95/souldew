// What crosses the partner-picture channel (views/partnerrelay.mjs): the app window's view of a partner's picture
// (without the stream or the still's address) and its frames – checked on the window's side. Pure (test/playlayouts.test.mjs).

export const SLOTS = ['p1', 'p2', 'p3', 'p4'];
/** The frame formats a window can rebuild a VideoFrame from. */
export const RAW_FORMATS = ['I420', 'I420A', 'I422', 'I444', 'NV12', 'RGBA', 'RGBX', 'BGRA', 'BGRX'];
/** What of a view crosses over (the stream and the still's address stay here). */
export function viewMeta(v) {
  if (!v || typeof v !== 'object') return { known: false };
  return { known: v.known !== false, active: !!v.active, paused: !!v.paused, held: !!v.held, system: typeof v.system === 'string' ? v.system : null, mode: v.mode === 'stream' || v.mode === 'image' ? v.mode : null };
}

/** A message from the channel as the window takes it (anything else: null). */
export function cleanRelayMessage(m) {
  if (!m || typeof m !== 'object' || !SLOTS.includes(m.slot)) return null;
  if (m.type === 'view') return { type: 'view', slot: m.slot, view: viewMeta(m.view) };
  // a video frame's planes (VideoFrame.copyTo): a format VideoFrame can be made from, sizes that fit the data
  if (m.type === 'raw' && m.data instanceof ArrayBuffer && RAW_FORMATS.includes(m.format)) {
    const int = (v) => Number.isInteger(v) && v > 0 && v <= 4096;
    if (!int(m.codedWidth) || !int(m.codedHeight) || !int(m.w) || !int(m.h) || m.data.byteLength > 4096 * 4096 * 4) return null;
    if (!Array.isArray(m.layout) || m.layout.length > 4 || !m.layout.every((p) => p && Number.isInteger(p.offset) && p.offset >= 0 && Number.isInteger(p.stride) && p.stride > 0)) return null;
    return { type: 'raw', slot: m.slot, data: m.data, format: m.format, codedWidth: m.codedWidth, codedHeight: m.codedHeight, w: m.w, h: m.h,
      layout: m.layout.map((p) => ({ offset: p.offset, stride: p.stride })), at: Number.isFinite(m.at) ? m.at : Date.now() };
  }
  if (m.type === 'frame' && typeof Blob === 'function' && m.blob instanceof Blob && m.blob.size > 0 && m.blob.size < 8e6 && /^image\/(webp|jpeg|png)$/.test(m.blob.type)) {
    return { type: 'frame', slot: m.slot, blob: m.blob, at: Number.isFinite(m.at) ? m.at : Date.now() };
  }
  return null;
}


/** What a window says on the channel (the app window only sends frames while one that shows partners is visible). */
export function cleanReceiverMessage(m) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !/^w[a-z0-9]{1,16}$/.test(m.id)) return null;
  if (m.type === 'hello' || m.type === 'vis') return { type: m.type, id: m.id, visible: m.visible !== false };
  if (m.type === 'bye') return { type: 'bye', id: m.id };
  return null;
}
