// Settings › Games › Storage: where souldew keeps its data (moving it to another folder or drive – the desktop app does
// the move on its next start, electron/maintenance.mjs), how much each part takes, and cleaning up what can go.
import { html, useState, useEffect } from '/vendor/htm-preact.mjs';
import { Icon } from '../../lib/icons.mjs';
import { t, currentLang } from '../../lib/i18n.mjs';
import { api } from '../../lib/api.mjs';
import { Modal } from '../../lib/ui.mjs';
import { sizeText } from '/shared/sizes.mjs';

const size = (n) => sizeText(n, currentLang());
/** Shown even when empty (the others only when they take something). */
const ALWAYS = new Set(['library', 'runs', 'saves']);

const PART_LABELS = () => ({
  library: t('set.storeLibrary', 'Library (your games)'),
  runs: t('set.storeRuns', 'Runs'),
  builds3ds: t('set.storeBuilds', '3DS games built for runs'),
  saves: t('set.storeSaves', 'Saves and save states'),
  cache: t('set.storeCache', 'Cache'),
  trash: t('set.storeTrash', 'Deleted runs'),
  backups: t('set.storeBackups', 'Backups'),
  tools: t('set.storeTools', 'Downloaded emulators and tools'),
  other: t('set.storeOther', 'Settings, browser storage and the rest'),
});

/** Why a place can't take the data, in words. */
function reasonText(r) {
  const vars = { to: r.to || '', need: size(r.need), free: size(r.free) };
  switch (r.reason) {
    case 'space': return t('set.dataNoSpace', 'There isn’t enough free space there: {need} needed, {free} free.', vars);
    case 'same': return t('set.dataSame', 'That’s the folder souldew already uses.');
    case 'inside': return t('set.dataInside', 'That folder is inside souldew’s data folder – pick one somewhere else.');
    case 'contains': return t('set.dataContains', 'souldew’s data folder is inside that folder – pick another one.');
    case 'notEmpty': return t('set.dataNotEmpty', 'There are already other files in {to} – pick an empty folder.', vars);
    case 'notWritable': return t('set.dataNotWritable', 'souldew isn’t allowed to write there – pick another folder.');
    case 'tooBig': return t('set.dataTooBig', 'That drive can’t hold files over 4 GB (it is formatted as FAT32) – and one of your games is that big. Pick another drive, or format it as exFAT or NTFS.');
    case 'network': return t('set.dataNetwork', 'A network folder is too slow and unreliable for saves – pick a folder on a drive of this computer.');
    case 'oldCopy': return t('set.dataIsOldCopy', '{to} still holds the old copy from before the move. Remove the old copy first (below), then move back.', vars);
    case 'game': return t('set.dataBusyGame', 'Close the game first – souldew doesn’t move its data while a game or a build is running.');
    case 'emulator': return t('set.dataBusyEmu', 'Close the outside emulator first (mGBA, melonDS or Azahar) – it may have files of souldew open.');
    case 'ownDir': return t('set.dataOwnDir', 'souldew was started with its own data folder (--user-data-dir) – that one can’t be moved from here.');
    default: return t('set.dataFailed', 'That didn’t work ({code}).', { code: r.reason || '?' });
  }
}

/** Tell the storage table to count again (the old copy was removed …). */
const changed = () => dispatchEvent(new Event('sls-storage-changed'));

/** Settings › Games › Data folder: where it is, moving it, using data already in another folder, the old copy. */
export function DataFolderSetting({ toast }) {
  const native = !!window.sls?.dataFolder;
  const [info, setInfo] = useState(null);
  const [check, setCheck] = useState(null); // what picking a place answered (a confirmation or why not)
  const [busy, setBusy] = useState(null);
  const [ask, setAsk] = useState(false); // "Remove the old copy?"
  const [dataDir, setDataDir] = useState('');
  const loadInfo = () => (native ? window.sls.dataFolder.info().then(setInfo).catch(() => setInfo(null)) : Promise.resolve());
  useEffect(() => {
    loadInfo();
    if (!native) api.get('/api/storage').then((r) => setDataDir(r?.dataDir || '')).catch(() => {});
  }, []);

  const pick = async (which) => {
    setBusy('pick');
    try {
      const r = await window.sls.dataFolder.pick(which);
      if (r.reason !== 'cancelled') setCheck(r);
    } catch (e) {
      toast({ kind: 'death', title: t('set.dataTitle', 'Data folder'), text: e.message });
    }
    setBusy(null);
  };
  const apply = async (kind) => {
    setBusy('apply');
    try {
      const r = await window.sls.dataFolder.apply(kind);
      if (!r.ok) {
        setCheck({ ...check, ok: false, reason: r.reason });
        setBusy(null);
      }
      // ok: the app restarts
    } catch (e) {
      toast({ kind: 'death', title: t('set.dataTitle', 'Data folder'), text: e.message });
      setBusy(null);
    }
  };
  const removeOld = async () => {
    setAsk(false);
    setBusy('removeOld');
    try {
      const r = await window.sls.dataFolder.removeOld();
      toast(r.ok && !r.kept
        ? { kind: 'ok', title: t('set.dataOldRemoved', 'Old copy removed'), text: info.oldCopy.from }
        : { kind: 'death', title: t('set.dataOldPartly', 'Old copy partly removed'), text: t('set.dataOldKept', '{n} files had changed since the move and were kept.', { n: r.kept || 0 }) });
    } catch (e) {
      toast({ kind: 'death', title: t('set.dataOldCopyTitle', 'Old copy'), text: e.message });
    }
    setBusy(null);
    await loadInfo();
    changed();
  };

  const dir = info?.dir || dataDir;
  if (!native && !dir) return null;
  return html`<div class="stack">
    <span class="small muted">${t('set.dataTitle', 'Data folder')}</span>
    <div class="row"><span class="code grow ellipsis" title=${dir}>${dir}</span>
      ${native && dir && html`<button class="btn small ghost" onClick=${() => window.sls.reveal(dir)}><${Icon} name="folder" size=${14} />${t('lib.reveal', 'Show folder')}</button>`}</div>
    ${info && !info.isDefault && html`<span class="tiny faint">${t('set.dataNotDefault', 'Not the standard folder ({dir})', { dir: info.defaultDir })}</span>`}
    ${native && info?.available && html`<div class="row">
      <button class="btn small" disabled=${!!busy} onClick=${() => pick('pick')}><${Icon} name="folder" size=${14} />${t('set.dataMove', 'Move to another folder or drive …')}</button>
      ${!info.isDefault && html`<button class="btn small ghost" disabled=${!!busy} onClick=${() => pick('default')}>${t('set.dataBack', 'Move back to the standard folder')}</button>`}
    </div>`}
    ${native && info && !info.available && html`<p class="small muted">${reasonText({ reason: 'ownDir' })}</p>`}
    ${info?.oldCopy && html`<div class="note stack-s">
      <span>${(info.oldCopy.froms?.length || 1) > 1
        ? t('set.dataOldCopies', 'The old copies from before the moves are still in {from} ({size}). souldew doesn’t use them any more.', { from: info.oldCopy.froms.join(' · '), size: size(info.oldCopy.bytes) })
        : t('set.dataOldCopy', 'The old copy from before the move is still in {from} ({size}). souldew doesn’t use it any more.', { from: info.oldCopy.from, size: size(info.oldCopy.bytes) })}</span>
      <div><button class="btn small" disabled=${!!busy} onClick=${() => setAsk(true)}>${busy === 'removeOld' ? t('set.dataRemoving', 'Removing …') : t('set.dataRemoveOld', 'Remove old copy')}</button></div>
    </div>`}

    ${check && html`<${Modal} open=${true} onClose=${() => busy !== 'apply' && setCheck(null)}
      title=${check.ok ? t('set.dataMoveTitle', 'Move souldew’s data?') : check.reason === 'hasData' ? t('set.dataAdoptTitle', 'Use the data in that folder?') : t('set.dataTitle', 'Data folder')}
      footer=${check.ok ? html`<button class="btn ghost" disabled=${busy === 'apply'} onClick=${() => setCheck(null)}>${t('common.cancel', 'Cancel')}</button>
          <button class="btn primary" disabled=${busy === 'apply'} onClick=${() => apply('move')}>${t('set.dataMoveGo', 'Move and restart')}</button>`
        : check.reason === 'hasData' ? html`<button class="btn ghost" disabled=${busy === 'apply'} onClick=${() => setCheck(null)}>${t('common.cancel', 'Cancel')}</button>
          <button class="btn primary" disabled=${busy === 'apply'} onClick=${() => apply('adopt')}>${t('set.dataAdoptGo', 'Use that folder and restart')}</button>`
        : html`<button class="btn" onClick=${() => setCheck(null)}>${t('common.ok', 'OK')}</button>`}>
      ${check.ok ? html`<div class="stack">
          <p>${t('set.dataMoveText', 'souldew moves {size} to:', { size: size(check.need) })}</p>
          <p class="code">${check.to}</p>
          <p class="small muted">${t('set.dataMoveHow', 'souldew restarts, copies everything and checks every copy against its original before it switches over – with a big library that takes a while. Until then everything stays in the current folder. The old copy is removed only when you say so.')}</p>
        </div>`
        : check.reason === 'hasData' ? html`<div class="stack">
          <p>${t('set.dataAdoptText', 'There is already souldew data in this folder:')}</p>
          <p class="code">${check.to}</p>
          <p class="small muted">${t('set.dataAdoptHow', 'souldew restarts and uses the runs, saves and settings there. The data in the current folder stays where it is – you can switch back to it the same way.')}</p>
        </div>`
        : html`<p>${reasonText(check)}</p>`}
    <//>`}

    ${ask && html`<${Modal} open=${true} onClose=${() => setAsk(false)} title=${t('set.dataRemoveTitle', 'Remove the old copy?')}
      footer=${html`<button class="btn ghost" onClick=${() => setAsk(false)}>${t('common.cancel', 'Cancel')}</button>
        <button class="btn danger" onClick=${removeOld}>${t('set.dataRemoveOld', 'Remove old copy')}</button>`}>
      <p class="muted">${t('set.dataRemoveText', 'This deletes the files souldew copied from {from} ({size}) – your data in the new folder isn’t touched. Anything else in that folder stays.', { from: (info?.oldCopy?.froms || [info?.oldCopy?.from || '']).join(' · '), size: size(info?.oldCopy?.bytes) })}</p>
    <//>`}
  </div>`;
}

/** Settings › Games › Storage: what each part of the data folder takes; emptying the cache and the deleted runs. */
export function StorageSetting({ toast }) {
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(null);
  const [ask, setAsk] = useState(null); // 'trash' | 'cache'
  const load = (fresh) => api.get(`/api/storage${fresh ? '?fresh=1' : ''}`).then(setReport).catch(() => setReport(null));
  useEffect(() => {
    load(false);
    const again = () => load(true);
    addEventListener('sls-storage-changed', again);
    return () => removeEventListener('sls-storage-changed', again);
  }, []);
  if (report?.dev) return null;
  const clean = async (what) => {
    setAsk(null);
    setBusy(what);
    try {
      const r = await api.post('/api/storage/clean', { what: [what] });
      setReport(r);
      toast({ kind: 'ok', title: t('set.storeCleaned', 'Cleaned up'), text: t('set.storeFreed', '{size} freed', { size: size(r.freed) }) });
    } catch (e) {
      toast({ kind: 'death', title: t('set.storeTitle', 'Storage'), text: e.code === 'storageBusy' ? reasonText({ reason: 'game' }) : e.message });
    }
    setBusy(null);
  };
  const labels = PART_LABELS();
  const max = report ? Math.max(1, ...Object.values(report.parts)) : 1;
  return html`<div class="stack">
    <div class="row"><span class="small muted grow">${t('set.storeUse', 'What takes how much')}</span>
      ${report && html`<span class="tiny faint">${t('set.storeTotal', '{total} in all · {free} free on this drive', { total: size(report.total), free: report.free == null ? '?' : size(report.free) })}</span>`}</div>
    ${!report ? html`<span class="small faint">${t('set.storeCounting', 'Counting …')}</span>` : html`<table class="data store-table"><tbody>
      ${Object.keys(labels).filter((k) => ALWAYS.has(k) || report.parts[k] > 0).map((k) => {
        const v = report.parts[k] || 0;
        const cleanable = report.cleanable?.includes(k) && v > 0;
        return html`<tr>
          <td>${labels[k]}${k === 'builds3ds' && report.endedBuilds3ds > 0 ? html`<div class="tiny faint">${t('set.storeEnded', '{size} of them in runs that are over – deleting such a run (and then emptying “Deleted runs”) frees it.', { size: size(report.endedBuilds3ds) })}</div>` : ''}
            ${k === 'cache' && html`<div class="tiny faint">${t('set.storeCacheHint', 'souldew makes it again when needed.')}</div>`}
            ${k === 'trash' && html`<div class="tiny faint">${t('set.storeTrashHint', 'Runs you deleted – kept in case you want one back.')}</div>`}</td>
          <td class="store-bar" aria-hidden="true"><i style=${`width:${Math.max(v ? 2 : 0, Math.round((v / max) * 100))}%`}></i></td>
          <td class="num">${size(v)}</td>
          <td class="store-act">${cleanable ? html`<button class="btn small ghost" disabled=${!!busy} onClick=${() => setAsk(k)}>${busy === k ? t('set.storeCleaning', 'Cleaning up …') : k === 'trash' ? t('set.storeEmpty', 'Empty') : t('set.storeClean', 'Clean up')}</button>` : ''}</td>
        </tr>`;
      })}
    </tbody></table>`}
    ${ask && html`<${Modal} open=${true} onClose=${() => setAsk(null)}
      title=${ask === 'trash' ? t('set.storeTrashTitle', 'Empty deleted runs?') : t('set.storeCacheTitle', 'Clean up the cache?')}
      footer=${html`<button class="btn ghost" onClick=${() => setAsk(null)}>${t('common.cancel', 'Cancel')}</button>
        <button class=${`btn ${ask === 'cache' ? 'primary' : 'danger'}`} onClick=${() => clean(ask)}>${ask === 'trash' ? t('set.storeEmpty', 'Empty') : t('set.storeClean', 'Clean up')}</button>`}>
      <p class="muted">${ask === 'trash' ? t('set.storeTrashText', 'The runs you deleted ({size}) are removed for good – they can’t be restored afterwards.', { size: size(report?.parts?.trash) })
        : t('set.storeCacheText', 'This frees {size}. souldew makes what it needs again – the next start of a game may take a little longer.', { size: size(report?.parts?.cache) })}</p>
    <//>`}
  </div>`;
}
