
const { app, BrowserWindow, Menu, ipcMain, dialog, safeStorage, session } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');
const { promisify } = require('util');
const execFileAsync = promisify(execFile);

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


// Windows Hello : vérification et liaison locale du compte GESTION PRO.
ipcMain.handle('windows-hello:verify', async (event) => {
  try {
    if (process.platform !== 'win32') return { success: false, message: 'Windows Hello est disponible uniquement sous Windows.' };
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return { success: false, message: 'Fenêtre GESTION PRO introuvable.' };
    const handle = win.getNativeWindowHandle();
    const hwnd = handle.length >= 8
      ? handle.readBigUInt64LE(0).toString(10)
      : String(handle.readUInt32LE(0));
    const helperPath = app.isPackaged
      ? path.join(process.resourcesPath, 'windows-hello.exe')
      : path.join(__dirname, 'native', 'windows-hello', 'publish', 'windows-hello.exe');
    const { stdout } = await execFileAsync(helperPath, [hwnd], {
      windowsHide: true,
      timeout: 60000,
      maxBuffer: 1024 * 1024
    });
    const result = String(stdout || '').trim();
    return { success: true, verified: result === 'Verified', result };
  } catch (error) {
    return { success: false, message: error.message || 'La vérification Windows Hello a échoué.' };
  }
});

ipcMain.handle('windows-hello:get-binding', async () => {
  try {
    if (!safeStorage.isEncryptionAvailable()) return { success: false, login: null };
    const file = path.join(app.getPath('userData'), 'windows-hello.dat');
    const encrypted = await fs.readFile(file);
    const login = safeStorage.decryptString(encrypted).trim();
    return { success: true, login: login || null };
  } catch (error) {
    if (error.code === 'ENOENT') return { success: true, login: null };
    return { success: false, login: null };
  }
});

ipcMain.handle('windows-hello:save-binding', async (_event, loginValue) => {
  try {
    if (process.platform !== 'win32') throw new Error('Windows Hello est disponible uniquement sous Windows.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Le stockage sécurisé Windows est indisponible.');
    const login = String(loginValue || '').trim();
    if (!login || login.length > 100) throw new Error('Nom d’utilisateur invalide.');
    const file = path.join(app.getPath('userData'), 'windows-hello.dat');
    await fs.writeFile(file, safeStorage.encryptString(login));
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message || 'Impossible d’enregistrer cette liaison.' };
  }
});

// Stockage local chiffre des gabarits biométriques par utilisateur GESTION PRO.
// Les données biométriques ne sont jamais écrites en clair sur le disque.
const FACE_STORE_FILE = 'face-templates.dat';
async function readFaceTemplates() {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Le stockage sécurisé Windows est indisponible.');
  const file = path.join(app.getPath('userData'), FACE_STORE_FILE);
  try {
    const encrypted = await fs.readFile(file);
    const parsed = JSON.parse(safeStorage.decryptString(encrypted));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new Error('Impossible de lire le coffre biométrique local.');
  }
}
async function writeFaceTemplates(templates) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('Le stockage sécurisé Windows est indisponible.');
  const file = path.join(app.getPath('userData'), FACE_STORE_FILE);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, safeStorage.encryptString(JSON.stringify(templates)));
}
ipcMain.handle('face-id:extract-embedding', async (event, imageBase64) => {
  let child;
  try {
    const senderUrl = String(event.senderFrame?.url || '');
    if (!senderUrl.startsWith('file://')) throw new Error('Source de demande non autorisée.');
    if (typeof imageBase64 !== 'string' || imageBase64.length > 11 * 1024 * 1024) throw new Error('Image invalide ou trop volumineuse.');
    const helperPath = app.isPackaged
      ? path.join(process.resourcesPath, 'face-engine.exe')
      : path.join(__dirname, 'native', 'face-id', 'dist', 'face-engine.exe');
    const result = await new Promise((resolve, reject) => {
      child = spawn(helperPath, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      const timer = setTimeout(() => { child.kill(); reject(new Error('Le traitement Face ID a dépassé le délai autorisé.')); }, 30000);
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', chunk => { stdout += chunk; if (stdout.length > 200000) { child.kill(); reject(new Error('Réponse Face ID trop volumineuse.')); } });
      child.stderr.on('data', chunk => { stderr += chunk; if (stderr.length > 12000) stderr = stderr.slice(-12000); });
      child.on('error', error => { clearTimeout(timer); reject(new Error('Moteur Face ID indisponible : ' + error.message)); });
      child.on('close', code => {
        clearTimeout(timer);
        if (code !== 0) return reject(new Error(stderr.trim() || 'Le moteur Face ID a échoué.'));
        try { resolve(JSON.parse(stdout.trim())); } catch { reject(new Error('Réponse invalide du moteur Face ID.')); }
      });
      child.stdin.end(JSON.stringify({ action: 'extract', image: imageBase64 }));
    });
    if (!result?.success || !Array.isArray(result.embedding) || result.embedding.length !== 128) {
      throw new Error(result?.message || 'Aucun gabarit facial valide n’a été produit.');
    }
    return { success: true, version: result.version, algorithm: result.algorithm, embedding: result.embedding };
  } catch (error) {
    return { success: false, message: error.message || 'Extraction faciale impossible.' };
  }
});

ipcMain.handle('face-id:get-template', async (_event, loginValue) => {
  try {
    const login = String(loginValue || '').trim().toLowerCase();
    if (!login || login.length > 100) throw new Error('Utilisateur invalide.');
    const templates = await readFaceTemplates();
    return { success: true, template: templates[login] || null };
  } catch (error) {
    return { success: false, message: error.message || 'Lecture biométrique impossible.' };
  }
});
ipcMain.handle('face-id:save-template', async (_event, payload) => {
  try {
    const login = String(payload?.login || '').trim().toLowerCase();
    const template = payload?.template;
    if (!login || login.length > 100) throw new Error('Utilisateur invalide.');
    if (!template || typeof template !== 'object' || Array.isArray(template) || template.algorithm !== 'opencv-sface-128' || !Array.isArray(template.embedding) || template.embedding.length !== 128 || template.embedding.some(v => !Number.isFinite(v))) throw new Error('Gabarit facial invalide.');
    const serialized = JSON.stringify(template);
    if (serialized.length > 200000) throw new Error('Gabarit facial trop volumineux.');
    const templates = await readFaceTemplates();
    templates[login] = { version: 1, enrolledAt: new Date().toISOString(), data: template };
    await writeFaceTemplates(templates);
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message || 'Enregistrement biométrique impossible.' };
  }
});
ipcMain.handle('face-id:delete-template', async (_event, loginValue) => {
  try {
    const login = String(loginValue || '').trim().toLowerCase();
    if (!login || login.length > 100) throw new Error('Utilisateur invalide.');
    const templates = await readFaceTemplates();
    delete templates[login];
    await writeFaceTemplates(templates);
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message || 'Suppression biométrique impossible.' };
  }
});

// Autoriser uniquement l’accès caméra demandé par la fenêtre locale de GESTION PRO.
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const isLocalApp = String(webContents.getURL() || '').startsWith('file://');
    callback(isLocalApp && permission === 'media');
  });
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
