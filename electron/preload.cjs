// Minimal, explicit bridge between the UI and the native app (no Node access in the page).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('sls', {
  native: true,
  // 'darwin' | 'win32' | 'linux' – the page shows ⌘ or Ctrl, Finder or Explorer …
  platform: process.platform,
  pickFiles: (opts) => ipcRenderer.invoke('pick-files', opts),
  reveal: (path) => ipcRenderer.invoke('reveal', path),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  appInfo: () => ipcRenderer.invoke('app-info'),
  // Graphics backend of this session, Chromium switches, GPU feature status and graphics cards (Settings, diagnostics).
  gpuInfo: () => ipcRenderer.invoke('gpu-info'),
  // Quit and start again (asks first when the game has unsaved progress).
  relaunch: () => ipcRenderer.invoke('relaunch'),
  // Progress since the last in-game save: { title, text, keep, quit } (UI language) or null – closing asks first.
  setUnsaved: (info) => ipcRenderer.send('unsaved', info || null),
  // A game is running: the display stays awake (a controller is no input the OS notices).
  setPlaying: (on) => ipcRenderer.send('playing', !!on),
  // The app is quitting ('quitting'): the running game's last moment is uploaded – then this says so.
  quitReady: () => ipcRenderer.send('quit-ready'),
  // Labels of the menu bar in the UI language: { settings, file, addGames, … }.
  setMenuLabels: (labels) => ipcRenderer.send('menu-labels', labels || null),
  // Windows: colours of the title bar buttons ({ color, symbolColor } as #rrggbb), matching the colour scheme.
  setTitleBarColors: (colors) => ipcRenderer.send('titlebar-colors', colors || null),
  // Interface size (Settings › General): show `v` (one of shared/uiscale.mjs UI_SCALES) – or, without it, just ask.
  // Answers { chosen, applied, fit, display, win }; the window says the same on 'ui-scale' when it changes.
  uiScale: (v) => (v === undefined ? ipcRenderer.invoke('ui-scale') : ipcRenderer.invoke('ui-scale', v)),
  // Settings › Games › Data folder: what and where it is ({ available, dir, defaultDir, isDefault, oldCopy }), pick a new
  // place ('default' = the standard folder; the native dialog otherwise – answers what a move would take), apply the
  // checked one ('move' | 'adopt': restarts), and remove the copy an earlier move left behind.
  dataFolder: {
    info: () => ipcRenderer.invoke('data-folder'),
    pick: (which) => ipcRenderer.invoke('data-folder-pick', which === 'default' ? 'default' : 'pick'),
    apply: (kind) => ipcRenderer.invoke('data-folder-apply', kind === 'adopt' ? 'adopt' : 'move'),
    removeOld: () => ipcRenderer.invoke('data-folder-remove-old'),
  },
  // The play view's areas in windows of their own – "all" (everything but the game: the companion window) or one of
  // 'place' | 'battle' | 'team' | 'partners': open one (or bring it forward), close one (no group: all of them), which
  // are open ([{ group, display, displays }]). The windows say 'undock' (that list) when they open, move and close.
  undock: {
    open: (group) => ipcRenderer.invoke('undock-open', String(group)),
    close: (group) => ipcRenderer.invoke('undock-close', group == null ? null : String(group)),
    state: () => ipcRenderer.invoke('undock-state'),
  },
  update: {
    state: () => ipcRenderer.invoke('update-state'),
    check: () => ipcRenderer.invoke('update-check'),
    install: () => ipcRenderer.invoke('update-install'),
    cancel: () => ipcRenderer.invoke('update-cancel'),
    restart: () => ipcRenderer.invoke('update-restart'),
    showDownload: () => ipcRenderer.invoke('update-show'),
  },
  on: (channel, fn) => {
    if (!['navigate', 'emu', 'menu', 'update', 'undock', 'fullscreen', 'ui-scale', 'quitting'].includes(channel)) return () => {};
    const listener = (e, ...args) => fn(...args);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
