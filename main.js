
const { app, BrowserWindow, Menu, ipcMain, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');

const LICENSE_API_URL = 'https://ihyvzuakoeouieilxwxc.supabase.co/functions/v1/rapid-action';
const LICENSE_API_KEY = 'sb_publishable_aPp-4aJIhsqRapjCrQWIvg_YMLejQiF';
const LICENSE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEATeTwoawweuzLzM3ymfz2A0J6y6H/PZuSUxxR7e//5IE=\n-----END PUBLIC KEY-----`;

async function getLicenseDeviceId() {
  const dir = app.getPath('userData');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, 'device-id.txt');
  try {
    const existing = (await fs.readFile(file, 'utf8')).trim();
    if (existing) return existing;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const id = crypto.randomUUID();
  await fs.writeFile(file, id, { encoding: 'utf8', flag: 'wx' }).catch(async error => {
    if (error.code !== 'EEXIST') throw error;
  });
  try { return (await fs.readFile(file, 'utf8')).trim(); } catch { return id; }
}

async function verifyLicenseToken(token, deviceId) {
  if (typeof token !== 'string') throw new Error('Jeton de licence absent.');
  const parts = token.split('.');
  if (parts.length !== 2) throw new Error('Format du jeton de licence invalide.');
  const [body, signature] = parts;
  const validSignature = crypto.verify(null, Buffer.from(body, 'utf8'), LICENSE_PUBLIC_KEY, Buffer.from(signature, 'base64url'));
  if (!validSignature) throw new Error('Signature de licence invalide.');
  let payload;
  try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); }
  catch { throw new Error('Contenu du jeton de licence invalide.'); }
  const deviceHash = crypto.createHash('sha256').update(deviceId).digest('base64url');
  if (payload.product !== 'GESTION_PRO' || payload.device_id_hash !== deviceHash) throw new Error('Cette licence ne correspond pas à cet appareil.');
  if (payload.expires_at && Date.now() >= Date.parse(payload.expires_at)) throw new Error('Cette licence a expiré.');
  return payload;
}

async function readLocalLicense() {
  if (!safeStorage.isEncryptionAvailable()) return null;
  const file = path.join(app.getPath('userData'), 'license.dat');
  try {
    const encrypted = await fs.readFile(file);
    const token = safeStorage.decryptString(encrypted);
    const deviceId = await getLicenseDeviceId();
    return await verifyLicenseToken(token, deviceId);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    return null;
  }
}

ipcMain.handle('license:get-status', async () => {
  const license = await readLocalLicense();
  return { activated: !!license, license: license ? { company_name: license.company_name, license_number: license.license_number, expires_at: license.expires_at } : null };
});

ipcMain.handle('license:activate', async (event, details) => {
  try {
    const companyName = String(details?.companyName || '').trim();
    const licenseNumber = String(details?.licenseNumber || '').trim().toUpperCase();
    const code = String(details?.code || '').trim().toUpperCase();
    if (!companyName || !licenseNumber || !code) throw new Error('Veuillez saisir les trois informations de licence.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Le stockage sécurisé Windows est indisponible.');
    const deviceId = await getLicenseDeviceId();
    const response = await fetch(LICENSE_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': LICENSE_API_KEY },
      body: JSON.stringify({ action: 'activate', activation_code: code, device_id: deviceId })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success || !result.license_token) throw new Error(result.error || result.message || 'Activation impossible. Vérifiez le code et votre connexion Internet.');
    const license = await verifyLicenseToken(result.license_token, deviceId);
    if (String(license.company_name || '').trim().toLocaleLowerCase() !== companyName.toLocaleLowerCase()) {
      throw new Error('Le nom de la société ne correspond pas à cette licence.');
    }
    if (String(license.license_number || '').trim().toUpperCase() !== licenseNumber) {
      throw new Error('Le numéro de licence ne correspond pas au code d’activation.');
    }
    const file = path.join(app.getPath('userData'), 'license.dat');
    await fs.writeFile(file, safeStorage.encryptString(result.license_token));
    return { success: true, license: { company_name: license.company_name, license_number: license.license_number, expires_at: license.expires_at } };
  } catch (error) {
    return { success: false, message: error.message || 'Erreur pendant l’activation.' };
  }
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
