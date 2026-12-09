
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gestionPro', {
  getMachineCode: () => ipcRenderer.invoke('license:get-machine-code'),
  getLicenseStatus: () => ipcRenderer.invoke('license:get-status'),
  importLicense: () => ipcRenderer.invoke('license:import')
});
