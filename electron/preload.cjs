// Ponte segura entre a página do MFD e o processo principal (contextIsolation ligado).
// Expõe só funções fixas; a passphrase nunca volta para a página (só `hasPassphrase`).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('mfdHost', {
  listDisplays: () => ipcRenderer.invoke('mfd:list-displays'),
  moveToDisplay: (id) => ipcRenderer.invoke('mfd:move-to-display', String(id)),
  getSettings: () => ipcRenderer.invoke('mfd:get-settings'),
  saveSettings: (s) => ipcRenderer.invoke('mfd:save-settings', {
    passphrase: s?.passphrase, gameHost: s?.gameHost, gamePort: s?.gamePort,
  }),
});
