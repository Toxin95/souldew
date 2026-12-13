// The run overview window's bridge (electron/main.mjs openOverview, web/overview.html): only what the page needs to
// look like the app on this computer – no IPC at all. Its live data comes from the app window over a BroadcastChannel
// (web/lib/overview.mjs), never through the main process.
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('sls', {
  native: true,
  // 'darwin' | 'win32' | 'linux' – the same platform classes as the app window (lib/platform.mjs)
  platform: process.platform,
  overviewWindow: true,
});
