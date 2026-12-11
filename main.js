
const { app, BrowserWindow, Menu, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs/promises');

// Redonner le focus à la fenêtre Electron après une validation ou une boîte de dialogue.
ipcMain.handle('app:focus-window', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  return true;
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 600,
    title: 'GESTION PRO',
    autoHideMenuBar: true,
    backgroundColor: '#c6d0da',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });

  // Assurer que le contenu Electron reçoit le focus clavier lorsque la fenêtre revient au premier plan.
  win.on('focus', () => {
    if (!win.webContents.isDestroyed()) win.webContents.focus();
  });

  win.loadFile(path.join(__dirname, 'index.html'));
}

// Choisir le chemin du dossier
ipcMain.handle('dossier:choose-path', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Choisir l’emplacement du dossier',
    properties: ['openDirectory', 'createDirectory']
  });

  if (result.canceled || !result.filePaths.length) return null;
  return result.filePaths[0];
});

// Créer le dossier réellement dans Windows
ipcMain.handle('dossier:create-folder', async (event, data) => {
  try {
    const parentPath = data.parentPath;
    const folderName = String(data.folderName || '').trim();
    const year = String(data.year || '').trim();

    if (!parentPath || !folderName || !/^\d{4}$/.test(year)) {
      throw new Error('Informations du dossier invalides.');
    }

    const safeName = folderName.replace(/[<>:"/\\|?*]/g, '_');
    const folderPath = path.join(parentPath, `${safeName} ${year}`);

    await fs.mkdir(folderPath, { recursive: false });

    return { success: true, folderPath };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

// Lire les données du dossier
ipcMain.handle('dossier:read-data', async (event, folderPath) => {
  try {
    const filePath = path.join(folderPath, 'gestion-pro-data.json');
    const content = await fs.readFile(filePath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
});

// Enregistrer les données du dossier
ipcMain.handle('dossier:save-data', async (event, data) => {
  const filePath = path.join(data.folderPath, 'gestion-pro-data.json');
  await fs.writeFile(filePath, JSON.stringify(data.database, null, 2), 'utf8');
  return { success: true };
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
