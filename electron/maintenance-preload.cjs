// The data-move window's bridge (electron/maintenance.mjs): its state in, the player's choice out – nothing else.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('souldewMove', {
  state: () => ipcRenderer.invoke('move-state'),
  onState: (fn) => ipcRenderer.on('move-state', (e, s) => fn(s)),
  action: (name) => ipcRenderer.invoke('move-action', String(name)),
});
