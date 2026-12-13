// The profile pinboard (souldew-accounts docs/HUB.md §14): up to 6 blocks the owner pins to their profile – text, ASCII
// art, a picture or a GIF. Everything a player wrote is rendered as text (preact text nodes = textContent; ASCII art in
// a <pre>), never as markup, and links are not made clickable. Pictures come only from this app's own server
// (/api/account/hub/media/<id>, which asks the account service – it checks who may see them), never from another
// address. Your own pinboard has "Edit pinboard": add, edit, move and delete blocks right on the profile; someone
// else's has Report on every block.
import { html, useState, useRef } from '/vendor/htm-preact.mjs';
import { useApp } from '../lib/ui.mjs';
import { Icon } from '../lib/icons.mjs';
import { t } from '../lib/i18n.mjs';
import { settingsLink } from '../lib/settingsindex.mjs';
import { useHub, hub, hubErrorText, hubCode } from '../lib/hubapi.mjs';
import { HubIcon, ReportDialog } from './community/parts.mjs';

export const PIN_MAX = 6;
export const MEDIA_MAX = 2 * 1024 * 1024;
export const ASCII_COLS = 80;
export const ASCII_ROWS = 40;
export const TEXT_MAX = 1000;
export const CAPTION_MAX = 120;
const MEDIA_ID = /^pmd_[A-Za-z0-9_-]{22}$/;
const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';

/** The local address of a pinboard picture, or null for anything that isn't a picture id of the service. */
export const mediaSrc = (id) => (typeof id === 'string' && MEDIA_ID.test(id) ? `/api/account/hub/media/${id}` : null);

/** What the page checks before an upload (the server checks the file itself): null = fine, else a reason key. */
export function fileProblem(file, kind) {
  if (!file) return 'none';
  if (file.size > MEDIA_MAX) return 'size';
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type || '')) return 'type';
  if (kind === 'gif' && file.type !== 'image/gif') return 'gif';
  return null;
}

/** Width and height of ASCII art (columns ignore combining marks). */
export function asciiSize(text) {
  const rows = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  return { rows: rows.length, cols: Math.max(0, ...rows.map((r) => [...r].filter((ch) => !/\p{M}/u.test(ch)).length)) };
}

const kindLabel = (k) => ({ text: t('pin.kText', 'Text'), ascii: t('pin.kAscii', 'ASCII art'), image: t('pin.kImage', 'Picture'), gif: t('pin.kGif', 'GIF') }[k] || k);

const mediaErrorText = (e) => {
  const c = hubCode(e);
  const reason = e?.vars?.reason;
  if (c === 'media_rejected') {
    return ({
      unknown_type: t('pin.errType', 'Only PNG, JPEG, WebP and GIF pictures work.'),
      markup: t('pin.errMarkup', 'This file contains more than a picture (SVG or web code). Save it again as a plain PNG or JPEG.'),
      too_big: t('pin.errSide', 'At most 1024 × 1024 pixels.'),
      too_many_frames: t('pin.errFrames', 'A GIF can have at most 150 frames.'),
      gif_too_heavy: t('pin.errHeavy', 'This GIF is too long for its size – make it smaller or shorter.'),
      animated_webp: t('pin.errWebp', 'Animated WebP doesn’t work – use a GIF.'),
      removed_before: t('pin.errRemoved', 'A moderator removed this picture before.'),
    })[reason] || t('pin.errCorrupt', 'This file is damaged or not a plain picture.');
  }
  if (c === 'payload_too_large') return t('pin.errSize', 'At most 2 MB.');
  if (c === 'media_age') return t('pin.errAge', 'Pictures on the pinboard are from 16 – under 16 it’s text and ASCII art.');
  if (c === 'media_new_account') return t('pin.errNew', 'Pictures unlock 7 days after you joined souldew.');
  if (c === 'media_limit') return t('pin.errLoose', 'Put your last uploads on the pinboard first.');
  if (c === 'pin_limit') return t('pin.errLimit', 'A pinboard holds 6 blocks – delete one first.');
  if (c === 'pin_locked') return t('pin.errLocked', 'A moderator is looking at this block – you can only delete it.');
  if (c === 'text_rejected') return t('pin.errText', 'That text isn’t allowed – some words, links and mentions are filtered.');
  return hubErrorText(e);
};

async function uploadFile(file) {
  const res = await fetch('/api/account/hub/pinboard/media', { method: 'POST', headers: { 'x-soullink': '1', 'content-type': 'application/octet-stream' }, body: file });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data?.error || 'upload failed'), { status: res.status, code: data?.code, vars: data?.vars });
  return data.media;
}

/** One block as everyone sees it. */
function PinBlock({ pin, own, onReport }) {
  const gone = pin.state !== 'visible';
  if (gone) {
    return html`<div class="panel pin-block pin-gone"><span class="pin-kind">${kindLabel(pin.kind)}</span>
      <p class="small muted">${pin.state === 'hidden' ? t('pin.hidden', 'Hidden after reports – a moderator will look at it. Only you see this note.')
        : t('pin.removed', 'Removed by a moderator. Only you see this note – the reason is in the Community under “Notices from the mod team”.')}</p></div>`;
  }
  const src = pin.media ? mediaSrc(pin.media.id) : null;
  // small pictures (pixel art, GIFs) at up to twice their size with crisp pixels – never blown up to the whole block
  const small = pin.media && pin.media.width < 240;
  const shown = pin.media ? Math.round(small ? pin.media.width * 2 : pin.media.width) : 0;
  const body = pin.kind === 'ascii' ? html`<pre class="pin-ascii" aria-label=${t('pin.kAscii', 'ASCII art')}>${pin.text}</pre>`
    : pin.kind === 'text' ? html`<p class="pin-text">${pin.text}</p>`
      : html`<figure class="pin-figure">${src && html`<img class=${`pin-img ${small ? 'pixel' : ''}`} style=${{ width: `${shown}px` }} src=${src} width=${pin.media.width} height=${pin.media.height} loading="lazy" decoding="async" alt=${pin.text || kindLabel(pin.kind)} />`}
        ${pin.text && html`<figcaption class="small muted">${pin.text}</figcaption>`}</figure>`;
  return html`<div class=${`panel pin-block pin-${pin.kind}`}>
    ${body}
    ${!own && html`<div class="pin-foot"><button class="btn icon ghost small" title=${t('hub.report', 'Report')} aria-label=${t('pin.report', 'Report this block')} onClick=${() => onReport(pin)}><${HubIcon} name="flag" size=${13} /></button></div>`}
  </div>`;
}

/** The form for a new or changed block: text / ASCII art in a text box, a picture or GIF from a file plus a caption. */
function PinForm({ kind, pin = null, onSave, onCancel, mediaAllowed }) {
  const [text, setText] = useState(pin?.text || '');
  const [media, setMedia] = useState(pin?.media || null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const file = useRef(null);
  const pic = kind === 'image' || kind === 'gif';
  const size = kind === 'ascii' ? asciiSize(text) : null;
  const tooLong = kind === 'ascii' ? size.cols > ASCII_COLS || size.rows > ASCII_ROWS : [...text].length > (pic ? CAPTION_MAX : TEXT_MAX);
  const pick = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    const p = fileProblem(f, kind);
    if (p === 'none') return;
    if (p) {
      setErr(p === 'size' ? t('pin.errSize', 'At most 2 MB.') : p === 'gif' ? t('pin.errGif', 'Pick a GIF file for a GIF block.') : t('pin.errType', 'Only PNG, JPEG, WebP and GIF pictures work.'));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      setMedia(await uploadFile(f));
    } catch (x) {
      setErr(mediaErrorText(x));
    }
    setBusy(false);
  };
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      await onSave(pic ? { media_id: media?.id, caption: text } : { text });
    } catch (x) {
      setErr(mediaErrorText(x));
      setBusy(false);
    }
  };
  const ready = pic ? !!media && !tooLong : !!text.trim() && !tooLong;
  return html`<div class="panel pin-form stack">
    <div class="row"><b>${pin ? t('pin.editKind', 'Edit {kind}', { kind: kindLabel(kind) }) : t('pin.newKind', 'New block: {kind}', { kind: kindLabel(kind) })}</b></div>
    ${pic ? html`
      <div class="pin-upload row">
        ${media && mediaSrc(media.id) ? html`<img class="pin-preview" src=${mediaSrc(media.id)} alt="" />` : html`<span class="pin-preview pin-preview-empty"><${Icon} name="camera" size=${20} /></span>`}
        <div class="stack-s grow">
          <input ref=${file} type="file" accept=${kind === 'gif' ? 'image/gif' : ACCEPT} hidden onChange=${pick} />
          <div><button class="btn small" disabled=${busy || !mediaAllowed} onClick=${() => file.current?.click()}>${media ? t('pin.otherFile', 'Choose another file') : t('pin.chooseFile', 'Choose a file')}</button></div>
          <span class="tiny faint">${kind === 'gif' ? t('pin.gifHint', 'GIF · up to 2 MB, 1024 × 1024 px and 150 frames') : t('pin.imageHint', 'PNG, JPEG, WebP or GIF · up to 2 MB and 1024 × 1024 px. Location and camera data are removed.')}</span>
        </div>
      </div>
      <label class="field"><span>${t('pin.caption', 'Caption (optional)')}</span>
        <input type="text" maxlength=${CAPTION_MAX * 2} value=${text} placeholder=${t('pin.captionPh', 'Say what’s in the picture')} onInput=${(e) => setText(e.target.value)} /></label>`
    : html`<label class="field"><span>${kind === 'ascii' ? t('pin.asciiLabel', 'Your ASCII art') : t('pin.textLabel', 'Your text')}</span>
        <textarea class=${kind === 'ascii' ? 'pin-ascii-input' : ''} rows=${kind === 'ascii' ? 10 : 5} spellcheck=${kind !== 'ascii'} value=${text}
          placeholder=${kind === 'ascii' ? '  /\\_/\\\n ( o.o )\n  > ^ <' : t('pin.textPh', 'Anything you want friends to see – a goal, a rule, a joke.')}
          onInput=${(e) => setText(e.target.value)}></textarea></label>`}
    <div class="row pin-form-foot">
      <span class=${`tiny ${tooLong ? 'warning' : 'faint'}`}>${kind === 'ascii' ? t('pin.asciiCount', '{cols}/{maxc} columns · {rows}/{maxr} lines', { cols: size.cols, maxc: ASCII_COLS, rows: size.rows, maxr: ASCII_ROWS })
        : `${[...text].length}/${pic ? CAPTION_MAX : TEXT_MAX}`}</span>
      <span class="spacer"></span>
      <button class="btn ghost small" disabled=${busy} onClick=${onCancel}>${t('common.cancel', 'Cancel')}</button>
      <button class="btn primary small" disabled=${busy || !ready} onClick=${save}>${busy ? t('pin.saving', 'Saving …') : t('common.save', 'Save')}</button>
    </div>
    ${err && html`<p class="warning small" role="alert">${err}</p>`}
  </div>`;
}

/** The pinboard section of a profile. own: your own (with the editor); name: whose. */
export function Pinboard({ userId, own, name }) {
  const { navigate, toast } = useApp();
  const board = useHub(`/users/${encodeURIComponent(userId)}/pinboard`, { enabled: !!userId });
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null); // { kind, pin? }
  const [reporting, setReporting] = useState(null);
  const code = hubCode(board.error);
  if (!own && (code === 'pinboard_hidden' || code === 'not_found' || code === 'hub_setup_required' || board.error)) return null;
  if (own && code === 'hub_setup_required') return null; // (the chronicle already says "Set up the Community")
  const d = board.data;
  const pins = d?.pins || [];
  if (!own && d && !pins.length) return null;
  const title = own ? t('pin.title', 'Pinboard') : t('pin.theirTitle', '{name}’s pinboard', { name });
  const vis = d?.visibility;
  const visLabel = vis === 'public' ? t('hub.set.everyone', 'Everyone') : vis === 'off' ? t('hub.set.onlyMe', 'Only me') : t('hub.set.friends', 'My friends');
  const replace = (next) => board.setData((x) => ({ ...x, pins: next }));
  const fail = (e) => toast({ kind: 'warn', title: t('hub.quietFailed', 'That didn’t work'), text: mediaErrorText(e) });
  const create = async (kind, body) => {
    const r = await hub('POST', '/pinboard', { kind, ...body });
    replace([...pins, r.pin]);
    setForm(null);
  };
  const update = async (pin, body) => {
    const r = await hub('PATCH', `/pinboard/${encodeURIComponent(pin.id)}`, pin.kind === 'ascii' ? { ...body, ascii: true } : body);
    replace(pins.map((p) => (p.id === pin.id ? r.pin : p)));
    setForm(null);
  };
  const remove = async (pin) => {
    try {
      await hub('DELETE', `/pinboard/${encodeURIComponent(pin.id)}`);
      replace(pins.filter((p) => p.id !== pin.id));
    } catch (e) { fail(e); }
  };
  const move = async (i, by) => {
    const next = [...pins];
    const [p] = next.splice(i, 1);
    next.splice(i + by, 0, p);
    replace(next);
    try {
      const r = await hub('PUT', '/pinboard/order', { ids: next.map((x) => x.id) });
      replace(r.pins);
    } catch (e) {
      board.reload();
      fail(e);
    }
  };
  const tools = html`${d && html`<span class="pf-tag">${visLabel}</span>`}
    ${own && d && html`<button class=${`btn small ${editing ? 'primary' : 'ghost'}`} onClick=${() => { setEditing(!editing); setForm(null); }}>
      <${HubIcon} name=${editing ? 'check' : 'edit'} size=${13} />${editing ? t('pin.done', 'Done') : t('pin.edit', 'Edit pinboard')}</button>`}`;
  const mediaAllowed = !!d?.media_allowed;
  const addRow = own && editing && !form && pins.length < (d?.max || PIN_MAX) && html`<div class="pin-add">
    <span class="small muted">${t('pin.add', 'Add a block')}</span>
    ${['text', 'ascii', 'image', 'gif'].map((k) => html`<button class="btn small" key=${k} disabled=${(k === 'image' || k === 'gif') && !mediaAllowed}
      title=${(k === 'image' || k === 'gif') && !mediaAllowed ? (d?.media_block === 'media_age' ? t('pin.errAge', 'Pictures on the pinboard are from 16 – under 16 it’s text and ASCII art.') : t('pin.errNew', 'Pictures unlock 7 days after you joined souldew.')) : ''}
      onClick=${() => setForm({ kind: k })}>+ ${kindLabel(k)}</button>`)}
  </div>`;
  return html`<section class="pf-section pinboard" aria-label=${title}>
    <div class="pf-head"><h2>${title}</h2><span class="pf-rule"></span>${tools}</div>
    ${!d ? (board.error ? html`<p class="small muted" role="status">${hubErrorText(board.error)}</p>` : html`<p class="small muted">${t('common.loading', 'Loading …')}</p>`) : html`<div class="stack">
      ${!pins.length && !form && html`<div class="pin-empty small muted"><span>${t('pin.emptyOwn', 'Pin text, ASCII art, a picture or a GIF to your profile – up to 6 blocks.')}</span>
        ${!editing && html`<button class="btn small" onClick=${() => setEditing(true)}><${HubIcon} name="edit" size=${13} />${t('pin.start', 'Start your pinboard')}</button>`}</div>`}
      ${pins.length > 0 && html`<div class="pin-grid">${pins.map((p, i) => (form?.pin?.id === p.id
        ? html`<${PinForm} key=${p.id} kind=${p.kind} pin=${p} mediaAllowed=${mediaAllowed} onCancel=${() => setForm(null)} onSave=${(b) => update(p, b)} />`
        : html`<div class=${`pin-cell ${p.kind === 'ascii' && asciiSize(p.text).cols > 36 ? 'pin-wide' : ''}`} key=${p.id}>
          <${PinBlock} pin=${p} own=${own} onReport=${(x) => setReporting(x)} />
          ${own && editing && html`<div class="pin-tools row">
            <span class="tiny faint grow">${kindLabel(p.kind)}</span>
            <button class="btn icon ghost small" disabled=${i === 0} aria-label=${t('pin.up', 'Move up')} title=${t('pin.up', 'Move up')} onClick=${() => move(i, -1)}>↑</button>
            <button class="btn icon ghost small" disabled=${i === pins.length - 1} aria-label=${t('pin.down', 'Move down')} title=${t('pin.down', 'Move down')} onClick=${() => move(i, 1)}>↓</button>
            ${p.state === 'visible' && html`<button class="btn ghost small" onClick=${() => setForm({ kind: p.kind, pin: p })}><${HubIcon} name="edit" size=${12} />${t('pin.change', 'Edit')}</button>`}
            <button class="btn ghost small danger" onClick=${() => remove(p)}><${HubIcon} name="trash" size=${12} />${t('pin.delete', 'Delete')}</button>
          </div>`}
        </div>`))}</div>`}
      ${form && !form.pin && html`<${PinForm} kind=${form.kind} mediaAllowed=${mediaAllowed} onCancel=${() => setForm(null)} onSave=${(b) => create(form.kind, b)} />`}
      ${addRow}
      ${own && html`<p class="tiny faint">${vis === 'off' ? t('pin.ownOff', 'Only you see your pinboard.') : vis === 'public' ? t('pin.ownPublic', 'Everyone signed in can see your pinboard.') : t('pin.ownFriends', 'Your friends can see your pinboard.')}
        ${' '}<a href="#" onClick=${(e) => { e.preventDefault(); navigate('settings', settingsLink('account-hub')); }}>${t('pin.who', 'Who sees it')}</a></p>`}
    </div>`}
    ${reporting && html`<${ReportDialog} target="pin" refId=${reporting.id} userId=${userId}
      preview=${{ author: name, where: t('pin.title', 'Pinboard'), text: reporting.text || kindLabel(reporting.kind) }} onClose=${() => setReporting(null)} />`}
  </section>`;
}
