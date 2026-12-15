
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
    ipcRenderer.invoke('license:activate', details),

  verifyWindowsHello: () =>
    ipcRenderer.invoke('windows-hello:verify'),

  getWindowsHelloBinding: () =>
    ipcRenderer.invoke('windows-hello:get-binding'),

  saveWindowsHelloBinding: (login) =>
    ipcRenderer.invoke('windows-hello:save-binding', login),

  extractFaceEmbedding: (imageBase64) =>\n    ipcRenderer.invoke('face-id:extract-embedding', imageBase64),\n\n  getFaceTemplate: (login) =>
    ipcRenderer.invoke('face-id:get-template', login),

  saveFaceTemplate: (payload) =>
    ipcRenderer.invoke('face-id:save-template', payload),

  deleteFaceTemplate: (login) =>
    ipcRenderer.invoke('face-id:delete-template', login)
});
