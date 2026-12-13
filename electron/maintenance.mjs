// The start that moves the data folder (Settings › Games › Data folder – server/lib/datamove.mjs has the how): no
// server, no game, no data opened – one small window that shows the copy and the check, and switches over at the end.
// Also the start that finds the chosen data folder missing (an external drive not plugged in): it asks what to do
// instead of starting empty somewhere else.
//
// The app runs with a separate, empty browser profile here (electron/main.mjs sets userData to it before this), so
// the data folder's own browser storage is closed while it is copied.
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { performMove, cancelMove, writePointer, readPointer, isDataFolder, movedAway, forgetMovedAway, POINTER_FILE } from '../server/lib/datamove.mjs';
import { appLang, textsFor } from './texts.mjs';
import { sizeText } from '../shared/sizes.mjs';

const here = dirname(fileURLToPath(import.meta.url));

/** The language of the data folder being moved (its config), else the system's. */
function langOf(dir) {
  let cfg = {};
  try {
    cfg = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8')) || {};
  } catch {
    cfg = {};
  }
  return appLang(cfg.lang, app.getLocale());
}

/** The window's words (electron/texts.mjs – the page's dictionaries). */
function windowTexts(t) {
  return {
    title: t('move.title', 'Moving your souldew data'),
    fromTo: t('move.fromTo', 'From {from} to {to}'),
    plan: t('move.plan', 'Counting your files …'),
    copy: t('move.copy', 'Copying – {done} of {total}'),
    verify: t('move.verify', 'Checking every copy against its original – {done} of {total}'),
    finish: t('move.finish', 'Switching over …'),
    keepOpen: t('move.keepOpen', 'Keep souldew open until this is done. Your data stays in the old folder until every copy has been checked.'),
    cancel: t('common.cancel', 'Cancel'),
    retry: t('move.retry', 'Try again'),
    keepOld: t('move.keepOld', 'Keep the old folder'),
    failed: t('move.failed', 'The move didn’t finish'),
    failedNote: t('move.failedNote', 'Nothing is lost – souldew still uses the old folder until a move has finished and been checked.'),
    done: t('move.done', 'Done – souldew now starts from the new folder.'),
  };
}

function errorText(t, e, lang) {
  switch (e?.code) {
    case 'space': return t('move.errSpace', 'There isn’t enough free space on that drive: {need} needed, {free} free.')
      .replace('{need}', sizeText(e.need, lang)).replace('{free}', sizeText(e.free, lang));
    case 'access': return t('move.errAccess', 'souldew isn’t allowed to write to that folder. Pick another one in Settings › Games › Storage.');
    case 'tooBig': return t('move.errTooBig', 'That drive can’t hold files over 4 GB (it is formatted as FAT32) – and a 3DS game is that big. Pick another drive, or format it as exFAT or NTFS.');
    case 'link': return t('move.errLink', 'A link inside the data folder ({file}) couldn’t be made again in the new place, so nothing was switched. Pick a folder on a drive that allows links (NTFS, APFS), or remove the link first.').replace('{file}', String(e.file || ''));
    case 'gone': return t('move.errGone', 'The drive or folder went away while copying – is the drive still plugged in?');
    case 'verify': return t('move.errVerify', 'Some copies weren’t the same as their originals. The drive may be failing – try another one.');
    case 'fromGone': return t('move.errFromGone', 'souldew can’t find its current data folder.');
    default: return t('move.errOther', 'Something went wrong while copying ({code}).').replace('{code}', String(e?.sys || e?.code || e?.message || 'error').slice(0, 60));
  }
}

/**
 * The move start: the progress window, the copy, and at the end a fresh start from the new folder (`relaunch`). Called off
 * or failed and kept old: the pointer forgets the move and the app starts from the old folder.
 */
export async function runMove({ appData, defaultDir, move, relaunch }) {
  const lang = langOf(move.from);
  const t = textsFor(lang, join(here, '..', 'web', 'i18n'));
  const words = windowTexts(t);
  const win = new BrowserWindow({
    width: 560,
    height: 440,
    resizable: false,
    minimizable: true,
    maximizable: false,
    fullscreenable: false,
    title: words.title,
    backgroundColor: '#1b1a1f',
    show: false,
    webPreferences: { preload: join(here, 'maintenance-preload.cjs'), contextIsolation: true, sandbox: true },
  });
  win.setMenuBarVisibility?.(false);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  let state = { kind: 'work', phase: 'plan', words, from: move.from, to: move.to };
  const show = (patch) => {
    state = { ...state, ...patch };
    const view = { ...state };
    if (view.kind === 'work' && view.total) {
      view.doneText = sizeText(view.done, lang);
      view.totalText = sizeText(view.total, lang);
    }
    if (!win.isDestroyed()) win.webContents.send('move-state', view);
  };
  let controller = null;
  let running = null; // the move under way (a promise)
  let finished = false;
  const fromSender = (e) => !win.isDestroyed() && e.sender === win.webContents;
  ipcMain.handle('move-state', (e) => (fromSender(e) ? state : null));
  const run = async () => {
    controller = new AbortController();
    show({ kind: 'work', phase: 'plan', done: 0, total: 0, error: null });
    try {
      await performMove({ appData, defaultDir, from: move.from, to: move.to, anchor: move.anchor || null, dev: move.dev || '', signal: controller.signal, onProgress: (p) => show({ kind: 'work', ...p }) });
      finished = true;
      show({ kind: 'done' });
      setTimeout(relaunch, 900);
    } catch (e) {
      if (e?.code === 'cancelled') return;
      console.warn('[move] failed:', e?.code, e?.sys || '', e?.message);
      show({ kind: 'error', error: errorText(t, e, lang) });
    }
  };
  const keepOld = async () => {
    controller?.abort();
    await running?.catch(() => {}); // (the file being copied right now is finished first – then nothing is left behind)
    await cancelMove({ appData, from: move.from, to: move.to }).catch((e) => console.warn('[move] cleaning up the copy:', e?.message));
    finished = true;
    relaunch();
  };
  ipcMain.handle('move-action', async (e, action) => {
    if (!fromSender(e) || finished) return;
    if (action === 'retry' && state.kind === 'error') running = run();
    else if (action === 'keepOld' && state.kind === 'error') await keepOld();
    else if (action === 'cancel' && state.kind === 'work') {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question', buttons: [t('move.stop', 'Stop the move'), t('move.goOn', 'Keep copying')], defaultId: 1, cancelId: 1,
        message: t('move.stopTitle', 'Stop moving your data?'), detail: t('move.stopText', 'Your data stays in the old folder, and what was copied so far is removed again.'),
      });
      if (response === 0 && state.kind === 'work') await keepOld();
    }
  });
  // closing the window is "Cancel" (it asks first) – never a half-done move left without a word
  win.on('close', (e) => {
    if (finished) return;
    e.preventDefault();
    dialog.showMessageBox(win, {
      type: 'question', buttons: [t('move.stop', 'Stop the move'), t('move.goOn', 'Keep copying')], defaultId: 1, cancelId: 1,
      message: t('move.stopTitle', 'Stop moving your data?'), detail: t('move.stopText', 'Your data stays in the old folder, and what was copied so far is removed again.'),
    }).then(({ response }) => {
      if (response === 0) keepOld();
    });
  });
  await win.loadFile(join(here, 'maintenance.html'), { query: { lang } });
  win.show();
  running = run();
}

/**
 * The chosen data folder isn't there (an external drive that isn't plugged in, a folder deleted by hand): try again,
 * start from the standard folder (the data stays where it is – Settings can switch back to it), or quit. `dir` null: the
 * pointer itself can't be read (server/lib/datamove.mjs readPointer `broken`) – same choices, other words.
 */
export async function askMissing({ appData, defaultDir, dir, relaunch }) {
  const t = textsFor(appLang(null, app.getLocale()), join(here, '..', 'web', 'i18n'));
  // (the standard folder may still hold the copy from before the move – out of date: said before it's chosen)
  const stale = movedAway(defaultDir);
  for (;;) {
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      buttons: [t('move.missingRetry', 'Try again'), t('move.missingDefault', 'Use the standard folder'), t('menu.quit', 'Quit')],
      defaultId: 0, cancelId: 2,
      message: t('move.missingTitle', 'souldew can’t find its data folder'),
      detail: dir === null ? t('move.brokenText', 'souldew’s note of where its data folder is can’t be read ({file}) – it may have been cut off when the computer lost power.\n\n“Try again” reads it once more. “Use the standard folder” starts souldew from its standard folder; if your data was in another folder, pick that folder again in Settings › Games › Storage – souldew offers to use the data there.').replace('{file}', join(appData, POINTER_FILE))
        : t('move.missingText', '{dir}\n\nIf it’s on an external drive, plug the drive in and choose “Try again”.\n\n“Use the standard folder” starts souldew from its standard folder instead – your data stays in the other folder, and you can switch back to it any time in Settings › Games › Storage.').replace('{dir}', dir)
        + (stale ? `\n\n${t('move.missingStale', 'Careful: the standard folder only holds the old copy from before the move – runs and saves there are as they were then.')}` : ''),
    });
    if (response === 0) {
      if (dir === null ? !readPointer(appData).broken : isDataFolder(dir)) return relaunch();
      continue;
    }
    if (response === 1) {
      const p = readPointer(appData);
      writePointer(appData, { dir: null, previous: p.previous, move: null });
      forgetMovedAway(defaultDir); // (it's the folder in use now)
      return relaunch();
    }
    return app.exit(0);
  }
}
