// Shared UI pieces.
import { html, useState, useEffect, useRef, useMemo, createContext, useContext, useErrorBoundary } from '/vendor/htm-preact.mjs';
import { spriteUrl, typeLabel, pokeapi, speciesName, FAKEMON as FAKEMON_ID } from './data.mjs';
import { t } from './i18n.mjs';
import { diagDump, diagEntries, fastPlayerNotes } from './diag.mjs';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
export { html };

/** `form`: a DS Pokémon's alternate form (shared/forms.mjs) – its own sprite, else the species'. */
export function Sprite({ id, shiny, size = 48, gen = 4, alt = '', form = 0 }) {
  const [src, setSrc] = useState(null);
  useEffect(() => setSrc(spriteUrl(id, { gen, shiny, form })), [id, gen, shiny, form]);
  if (!id || !spriteUrl(id, { gen, shiny })) return html`<span class="sprite"><span style=${`display:inline-block;width:${size}px;height:${size}px`}></span></span>`;
  // (one missing: the artwork-style one, then the species' – the form's first)
  const chain = [...new Set([spriteUrl(id, { gen, shiny, form }), spriteUrl(id, { gen: 9, shiny, form }), spriteUrl(id, { gen, shiny }), spriteUrl(id, { gen: 9, shiny })])];
  return html`<span class="sprite"><img class="pixel" src=${src} width=${size} height=${size} alt=${alt} loading="lazy"
    onError=${() => { const i = chain.indexOf(src); if (i >= 0 && i + 1 < chain.length) setSrc(chain[i + 1]); }} /></span>`;
}

export function Types({ types }) {
  return html`<span class="types">${(types || []).map((ty) => html`<span class=${`type t-${String(ty).toLowerCase()}`}>${typeLabel(ty)}</span>`)}</span>`;
}

/** Status light. Lit means live / online / connected and is green unless a color says otherwise. */
export function Led({ on, color = 'green', blink }) {
  return html`<span class=${`led ${color} ${on ? 'on' : ''} ${blink ? 'blink' : ''}`} aria-hidden="true"></span>`;
}

export function HpBar({ hp, max }) {
  if (!max) return null;
  const pct = Math.max(0, Math.min(100, Math.round((hp / max) * 100)));
  return html`<div class="hp" role="meter" aria-valuemin="0" aria-valuemax=${max} aria-valuenow=${hp} aria-label=${t('hp.label', 'HP')}>
    <i class=${pct <= 20 ? 'low' : pct <= 50 ? 'mid' : ''} style=${`width:${pct}%`}></i></div>`;
}

const FOCUSABLE = 'button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';

/**
 * For drawers and panels that aren't a <dialog>: move focus inside when `active` turns on, keep Tab / Shift+Tab
 * inside (trap) and give focus back to the opener when it closes (restore) – if focus is still inside by then.
 */
export function useFocusTrap(ref, active, { trap = true, restore = true } = {}) {
  useEffect(() => {
    const box = ref.current;
    if (!active || !box) return undefined;
    const opener = document.activeElement;
    const list = () => [...box.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length);
    if (!box.contains(document.activeElement)) (list()[0] || box).focus?.({ preventScroll: true });
    const onKey = (e) => {
      if (!trap || e.key !== 'Tab') return;
      const els = list();
      if (!els.length) return;
      const first = els[0];
      const last = els[els.length - 1];
      const inside = box.contains(document.activeElement);
      if (!inside || (e.shiftKey && document.activeElement === first)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (restore && opener?.isConnected && (box.contains(document.activeElement) || document.activeElement === document.body)) opener.focus?.({ preventScroll: true });
    };
  }, [active]);
}

/**
 * Around the app-wide dialogs (the run is over, a partner's new attempt, a pair died …): an error in one closes that
 * dialog and says so in a toast – it never leaves an open modal dialog behind that blocks the whole window (#69).
 * `id`: what the dialog shows (a new one starts clean), `onError`: drops the dialog's state.
 */
export function DialogBoundary({ children, id, onError, toast }) {
  const [error, reset] = useErrorBoundary((e) => {
    console.error('dialog', e);
    onError?.();
    toast?.({ kind: 'warn', title: t('err.dialogTitle', 'That didn’t work'), text: t('err.dialogText', 'A window ran into a problem and was closed. Your runs and games are fine.') });
  });
  useEffect(() => { if (error) reset(); }, [id]);
  return error ? null : children;
}

let modalSeq = 0;
export function Modal({ open, onClose, title, children, footer, wide, className = '' }) {
  const ref = useRef(null);
  const opener = useRef(null);
  const isOpen = useRef(open);
  isOpen.current = open;
  const [titleId] = useState(() => `modal-title-${++modalSeq}`);
  const restore = () => {
    const el = opener.current;
    opener.current = null;
    if (el?.isConnected) el.focus?.();
  };
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement;
      d.showModal();
    }
    if (!open && d.open) {
      d.close();
      restore();
    }
  }, [open]);
  useEffect(() => () => {
    // unmounted while open (most callers render the modal conditionally)
    isOpen.current = false;
    if (ref.current?.open) ref.current.close();
    restore();
  }, []);
  // Escape is handled on keydown (Chrome's close watcher may skip `cancel`); onClose syncs any other native close.
  return html`<dialog class=${`modal ${wide ? 'wide' : ''} ${className}`} ref=${ref} aria-modal="true" aria-labelledby=${titleId}
    onClick=${(e) => e.target === e.currentTarget && onClose?.()}
    onClose=${() => isOpen.current && onClose?.()}
    onCancel=${(e) => { e.preventDefault(); onClose?.(); }}
    onKeyDown=${(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose?.(); } }}>
    ${open && html`<div class="modal-body"><div class="modal-head"><h2 id=${titleId}>${title}</h2>
      <button type="button" class="modal-x" onClick=${() => onClose?.()} aria-label=${t('common.close', 'Close')} title=${t('common.close', 'Close')}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg></button></div>
      ${children}</div>${footer && html`<div class="modal-foot">${footer}</div>`}`}
  </dialog>`;
}

/**
 * The species a picker search finds: of `ids`, the number typed or names starting with it, then names containing it –
 * at most `n`.
 */
export function speciesMatches(ids, q, n = 12) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return [];
  const num = Number(s);
  const out = [];
  for (const i of ids) if (out.length < n && ((num && i === num) || speciesName(i).toLowerCase().startsWith(s))) out.push(i);
  for (const i of ids) if (out.length < n && !out.includes(i) && speciesName(i).toLowerCase().includes(s)) out.push(i);
  return out;
}

/**
 * What the species picker lists for search `q`: the game's Pokémon (National Dex 1…maxId and `extra`) first, then –
 * with `all` – later ones up to the last Pokémon the app knows (`top`: 1025), 12 at most. → { results, more } – more:
 * later Pokémon match too ("Show all Pokémon" then).
 */
export function pickerResults(q, { maxId = 649, extra = [], all = false, top = (pokeapi()?.names?.en?.length || 650) - 1 } = {}) {
  const max = Math.min(maxId, top);
  const ids = [];
  for (let i = 1; i <= max; i++) ids.push(i);
  ids.push(...extra);
  const own = speciesMatches(ids, q);
  const later = [];
  for (let i = max + 1; i <= top; i++) later.push(i);
  const found = later.length ? speciesMatches(later, q, all ? Math.max(0, 12 - own.length) : 1) : [];
  return all ? { results: [...own, ...found], more: false } : { results: own, more: found.length > 0 };
}

/**
 * Species autocomplete over all species the run's game holds (names in the UI language): National Dex 1…maxId plus
 * `extra` – a ROM hack's own Pokémon (FAKEMON ids, named as the game names them). Pokémon of later generations come
 * after them, behind "Show all Pokémon" (a ROM hack with later Pokémon than its base game – Discord 28.11: a Gen 5 hack
 * with a Gen 6+ starter couldn't be entered). `clearable`: emptying the box clears the choice (onChange(null)) – for a
 * species that is optional.
 */
export function SpeciesPicker({ value, onChange, autoFocus, maxId = 649, extra = [], typesOf, clearable = false }) {
  const [q, setQ] = useState(value ? speciesName(value) : '');
  const [open, setOpen] = useState(false);
  const [hl, setHl] = useState(0);
  const [all, setAll] = useState(() => !!value && value > maxId && value < FAKEMON_ID); // (a later Pokémon chosen before)
  useEffect(() => setQ(value ? speciesName(value) : ''), [value]);
  const { results, more } = useMemo(() => pickerResults(q, { maxId, extra, all }), [q, maxId, extra, all]);
  const choose = (id) => {
    onChange(id);
    setQ(speciesName(id));
    setOpen(false);
  };
  // "Show all Pokémon" is the list's last row (also by keyboard)
  const rows = results.length + (more ? 1 : 0);
  const pick = (i) => (i < results.length ? choose(results[i]) : (setAll(true), setHl(results.length)));
  return html`<div class="suggest">
    <input type="search" placeholder=${t('picker.placeholder', 'Search Pokémon (name or number)')} value=${q} autoFocus=${autoFocus} style="width:100%"
      onInput=${(e) => {
        setQ(e.target.value); setOpen(true); setHl(0);
        if (clearable && !e.target.value.trim() && value) onChange(null);
      }}
      onFocus=${() => setOpen(true)} onBlur=${() => setTimeout(() => setOpen(false), 150)}
      onKeyDown=${(e) => {
        if (e.key === 'ArrowDown') { setHl((h) => Math.min(h + 1, rows - 1)); e.preventDefault(); }
        if (e.key === 'ArrowUp') { setHl((h) => Math.max(h - 1, 0)); e.preventDefault(); }
        if (e.key === 'Enter' && hl < rows) { pick(hl); e.preventDefault(); }
      }} />
    ${open && rows > 0 && html`<div class="suggest-list" role="listbox">
      ${results.map((id, i) => html`<button type="button" class=${`${i === hl ? 'hl' : ''} ${id > maxId && id < FAKEMON_ID ? 'later' : ''}`} onMouseDown=${(e) => { e.preventDefault(); choose(id); }}>
        <${Sprite} id=${id} size=${32} /> <span class="grow">${speciesName(id)}</span>${typesOf && html`<${Types} types=${typesOf(id)} />`}<span class="faint tiny">${id < FAKEMON_ID ? `#${id}` : ''}</span>
      </button>`)}
      ${more && html`<button type="button" class=${`suggest-more ${hl === results.length ? 'hl' : ''}`} onMouseDown=${(e) => { e.preventDefault(); pick(results.length); }}>
        <span class="grow">${t('picker.showAll', 'Show all Pokémon')}</span><span class="faint tiny">${t('picker.showAllHint', 'also ones this game doesn’t have')}</span>
      </button>`}
    </div>`}
  </div>`;
}

export function Toasts({ toasts, dismiss }) {
  return html`<div class="toasts" role="status" aria-live="polite">
    ${toasts.map((x) => html`<div class="toast" key=${x.id} onClick=${() => dismiss(x.id)}>
      <${Led} on color=${x.kind === 'death' ? 'red' : x.kind === 'ok' ? 'green' : 'amber'} />
      <div>${x.title && html`<strong>${x.title}</strong>`}<div class="small muted">${x.text}</div>
        ${x.action && html`<button class="btn small toast-action" onClick=${(e) => { e.stopPropagation(); dismiss(x.id); x.action.run(); }}>${x.action.label}</button>`}</div>
    </div>`)}
  </div>`;
}

export function copy(text) {
  return navigator.clipboard?.writeText(text);
}

export function download(name, text, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/**
 * "Save diagnostics": what the live tracker and the turbo mixer recorded this session, plus the graphics setup, as a
 * JSON file to attach to a bug report.
 */
export async function saveDiagnostics(extra = {}) {
  const info = await window.sls?.appInfo?.().catch(() => null);
  // graphics backend, Chromium switches, GPU feature status and graphics cards (desktop app only)
  const gpu = await window.sls?.gpuInfo?.().catch(() => null) ?? null;
  // the native players (3DS, fast player): the Vulkan card and driver, how the last game that failed ended, the host's
  // last words – a crash on someone else's PC is otherwise invisible
  const players = await fetch('/api/diagnostics/players').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // the souldew account: signed in or not and the membership tier – no name, handle, id or anything else
  // the Java check: every candidate, how it ended and its first lines (#40 – a Java that crashes on start)
  const java = await fetch('/api/diagnostics/java').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const account = await fetch('/api/account/diagnostics', { headers: { 'x-soullink': '1' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // controllers: the saved settings and every device the browser lists (a USB headset can be one – lib/controls.mjs pickPad)
  const pads = await fetch('/api/status').then((r) => (r.ok ? r.json() : null)).then((s) => s?.config?.pads ?? null).catch(() => null);
  const gamepads = [...(navigator.getGamepads?.() || [])].filter(Boolean)
    .map((g) => ({ index: g.index, id: String(g.id).slice(0, 120), mapping: g.mapping || '', connected: g.connected, buttons: g.buttons.length, axes: g.axes.length }));
  // what a reader of the file should see first (ticket #72: no Vulkan → every 3DS game went to Azahar without a word)
  const notes = [];
  if (players?.ctr?.tools?.missing === 'vulkan') notes.push('3ds: no Vulkan – the graphics driver has no Vulkan loader (Windows: System32\\vulkan-1.dll), the built-in 3DS player can’t start; 3DS games go to Azahar. Fix: the latest driver from NVIDIA / AMD / Intel.');
  else if (players?.ctr?.tools && players.ctr.tools.ok === false) notes.push(`3ds: the built-in 3DS player is missing (${players.ctr.tools.missing || '?'})`);
  // (#84: the fast player switched off or parts of it missing – it isn't even tried, nothing else would say so)
  notes.push(...fastPlayerNotes(players?.native?.tools));
  // (#84: a game that went to the browser player because the fast player didn't start – fast-forward was slower then)
  for (const f of diagEntries('perf').filter((x) => x.type === 'nativeFallback').slice(-3)) {
    notes.push(`fast player: didn't start ${f.game || f.system || 'a game'} (${f.message || 'no reason given'}) – it ran in the browser player instead`);
  }
  const dump = diagDump({ app: info ? { version: info.version, packaged: info.packaged, platform: info.platform } : null, ...(notes.length ? { notes } : {}), gpu, players, java, account: account ? { signedIn: account.signedIn === true, tier: account.tier || null } : null,
    userAgent: navigator.userAgent, lang: document.documentElement.lang, controllers: { pads, gamepads }, ...extra });
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  download(`souldew-diagnostics-${stamp}.json`, JSON.stringify(dump));
}

export function openExternal(url) {
  if (window.sls?.openExternal) window.sls.openExternal(url);
  else window.open(url, '_blank', 'noopener');
}
