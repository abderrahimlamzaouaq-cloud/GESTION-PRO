
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gestionPro', {
  chooseDossierPath: () =>
    ipcRenderer.invoke('dossier:choose-path'),

  createDossierFolder: (data) =>
    ipcRenderer.invoke('dossier:create-folder', data),

  readDossierData: (folderPath) =>
    ipcRenderer.invoke('dossier:read-data', folderPath),

  saveDossierData: (data) =>
    ipcRenderer.invoke('dossier:save-data', data),

  getLicenseStatus: () =>
    ipcRenderer.invoke('license:get-status'),

  activateLicense: (details) =>
    ipcRenderer.invoke('license:activate', details)
});
