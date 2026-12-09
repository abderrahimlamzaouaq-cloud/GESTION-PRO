
const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const { execFileSync } = require('child_process');

function getMachineCode() {
  let machineId = '';

  try {
    const result = execFileSync('reg', [
      'query',
      'HKLM\\SOFTWARE\\Microsoft\\Cryptography',
      '/v',
      'MachineGuid'
    ], { encoding: 'utf8' });

    const match = result.match(/MachineGuid\s+REG_SZ\s+(.+)/i);
    if (match) machineId = match[1].trim();
  } catch (error) {
    machineId = os.hostname() + os.platform() + os.arch();
  }

  return crypto
    .createHash('sha256')
    .update(machineId)
    .digest('hex')
    .substring(0, 20)
    .toUpperCase();
}

ipcMain.handle('license:get-machine-code', () => {
  return getMachineCode();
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

  win.loadFile(path.join(__dirname, 'index.html'));
}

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
