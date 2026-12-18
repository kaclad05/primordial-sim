const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('primordialDesktop', {
  isDesktop: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke('desktop:toggleFullscreen'),
});
