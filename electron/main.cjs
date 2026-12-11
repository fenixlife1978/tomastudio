const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');

let db;
const sessions = new Set();

function initializeDatabase() {
  const dbPath = path.join(app.getPath('userData'), 'tomastudio.sqlite');
  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS administrators (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS recordings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      size_bytes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      administrator_id INTEGER,
      action TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(administrator_id) REFERENCES administrators(id)
    );
  `);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}
function verifyPassword(password, salt, expected) {
  const actual = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(expected, 'hex');
  return stored.length === actual.length && crypto.timingSafeEqual(stored, actual);
}
function adminCount() {
  return db.prepare('SELECT COUNT(*) AS count FROM administrators').get().count;
}
function requireSession(token) {
  if (!token || !sessions.has(token)) throw new Error('Sesión no autorizada.');
}
function audit(adminId, action, details = '') {
  db.prepare('INSERT INTO audit_log (administrator_id, action, details) VALUES (?, ?, ?)')
    .run(adminId, action, details);
}

ipcMain.handle('auth:state', () => ({ needsFirstAdmin: adminCount() === 0 }));
ipcMain.handle('auth:create-first-admin', (_event, data) => {
  if (adminCount() !== 0) throw new Error('La configuración inicial ya fue completada.');
  validateAdmin(data);
  const credentials = hashPassword(data.password);
  const result = db.prepare('INSERT INTO administrators (full_name, username, password_hash, password_salt) VALUES (?, ?, ?, ?)')
    .run(data.fullName.trim(), data.username.trim(), credentials.hash, credentials.salt);
  audit(result.lastInsertRowid, 'FIRST_ADMIN_CREATED');
  return { success: true };
});
ipcMain.handle('auth:login', (_event, data) => {
  const admin = db.prepare('SELECT * FROM administrators WHERE username = ? COLLATE NOCASE AND active = 1')
    .get(String(data.username || '').trim());
  if (!admin || !verifyPassword(String(data.password || ''), admin.password_salt, admin.password_hash)) {
    throw new Error('Usuario o contraseña incorrectos.');
  }
  const token = crypto.randomBytes(32).toString('hex');
  sessions.add(token);
  audit(admin.id, 'LOGIN');
  return { token, administrator: { id: admin.id, fullName: admin.full_name, username: admin.username } };
});
ipcMain.handle('auth:logout', (_event, token) => { sessions.delete(token); return { success: true }; });
ipcMain.handle('admins:list', (_event, token) => {
  requireSession(token);
  return db.prepare('SELECT id, full_name AS fullName, username, active, created_at AS createdAt FROM administrators ORDER BY id').all();
});
ipcMain.handle('admins:create', (_event, token, data) => {
  requireSession(token); validateAdmin(data);
  const credentials = hashPassword(data.password);
  const result = db.prepare('INSERT INTO administrators (full_name, username, password_hash, password_salt) VALUES (?, ?, ?, ?)')
    .run(data.fullName.trim(), data.username.trim(), credentials.hash, credentials.salt);
  audit(null, 'ADMIN_CREATED', String(result.lastInsertRowid));
  return { success: true };
});
ipcMain.handle('admins:set-active', (_event, token, id, active) => {
  requireSession(token);
  if (!Number.isInteger(id) || typeof active !== 'boolean') throw new Error('Solicitud inválida.');
  const count = adminCount();
  const target = db.prepare('SELECT active FROM administrators WHERE id = ?').get(id);
  if (!target) throw new Error('Administrador no encontrado.');
  if (target.active && !active && count <= 1) throw new Error('Debe existir al menos un administrador activo.');
  db.prepare('UPDATE administrators SET active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(active ? 1 : 0, id);
  audit(null, active ? 'ADMIN_ACTIVATED' : 'ADMIN_DEACTIVATED', String(id));
  return { success: true };
});
function validateAdmin(data) {
  if (!data || typeof data.fullName !== 'string' || data.fullName.trim().length < 2) throw new Error('Indica el nombre completo.');
  if (typeof data.username !== 'string' || !/^[a-zA-Z0-9._-]{3,40}$/.test(data.username.trim())) throw new Error('El usuario debe tener entre 3 y 40 caracteres (letras, números, punto, guion o guion bajo).');
  if (typeof data.password !== 'string' || data.password.length < 10) throw new Error('La contraseña debe tener al menos 10 caracteres.');
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 960, minHeight: 640,
    backgroundColor: '#09090B',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
app.whenReady().then(() => { initializeDatabase(); createWindow(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
app.on('before-quit', () => { if (db) db.close(); });
