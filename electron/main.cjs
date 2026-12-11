const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');

let db;
let mainWindow;
let authenticatedAdminId = null;
const isDev = !app.isPackaged;

function dataPaths() {
  const root = path.join(app.getPath('userData'), 'TomaStudio');
  const recordings = path.join(root, 'recordings');
  fs.mkdirSync(recordings, { recursive: true });
  return { root, recordings, database: path.join(root, 'tomastudio.sqlite3') };
}

function initializeDatabase() {
  const paths = dataPaths();
  db = new Database(paths.database);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(\`
    CREATE TABLE IF NOT EXISTS administrators (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS recordings (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      file_name TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      extension TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      size_bytes INTEGER NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      has_audio INTEGER NOT NULL,
      source_label TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      administrator_id TEXT,
      action TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
  \`);
  return paths;
}

function recordAudit(action, details = '') {
  db.prepare('INSERT INTO audit_log(administrator_id, action, details, created_at) VALUES(?,?,?,?)')
    .run(authenticatedAdminId, action, details, Date.now());
}

function requireAdmin() {
  if (!authenticatedAdminId) throw new Error('Debes iniciar sesión como administrador.');
  const admin = db.prepare('SELECT id, full_name, username, active FROM administrators WHERE id = ?').get(authenticatedAdminId);
  if (!admin || !admin.active) {
    authenticatedAdminId = null;
    throw new Error('La sesión expiró. Inicia sesión nuevamente.');
  }
  return admin;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function validateAdminInput(input, includePassword = true) {
  if (!input || typeof input !== 'object') throw new Error('Datos de administrador inválidos.');
  const fullName = String(input.fullName || '').trim();
  const username = String(input.username || '').trim();
  if (fullName.length < 2 || fullName.length > 100) throw new Error('El nombre debe tener entre 2 y 100 caracteres.');
  if (!/^[a-zA-Z0-9._-]{3,40}$/.test(username)) throw new Error('El usuario debe tener 3–40 caracteres: letras, números, punto, guion o guion bajo.');
  if (includePassword) {
    const password = String(input.password || '');
    if (password.length < 10 || password.length > 200) throw new Error('La contraseña debe tener al menos 10 caracteres.');
    if (password !== String(input.confirmPassword || '')) throw new Error('Las contraseñas no coinciden.');
  }
  return { fullName, username };
}

function createAdmin(input) {
  const { fullName, username } = validateAdminInput(input, true);
  const { hash, salt } = hashPassword(String(input.password));
  const id = crypto.randomUUID();
  const now = Date.now();
  db.prepare('INSERT INTO administrators(id, full_name, username, password_hash, password_salt, active, created_at, updated_at) VALUES(?,?,?,?,?,1,?,?)')
    .run(id, fullName, username, hash, salt, now, now);
  return { id, fullName, username, active: true, createdAt: now };
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 980, minHeight: 680,
    backgroundColor: '#09090B',
    title: 'TomaStudio',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });
  if (isDev) mainWindow.loadURL('http://localhost:3000');
  else mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

function registerIpc(paths) {
  ipcMain.handle('auth:bootstrap', () => ({
    needsSetup: db.prepare('SELECT COUNT(*) AS count FROM administrators').get().count === 0,
    authenticated: Boolean(authenticatedAdminId),
    admin: authenticatedAdminId ? requireAdmin() : null
  }));

  ipcMain.handle('auth:create-first', (_event, input) => {
    if (db.prepare('SELECT COUNT(*) AS count FROM administrators').get().count !== 0)
      throw new Error('La configuración inicial ya fue completada.');
    const admin = createAdmin(input);
    authenticatedAdminId = admin.id;
    recordAudit('first_administrator_created', admin.username);
    return admin;
  });

  ipcMain.handle('auth:login', (_event, input) => {
    const username = String(input?.username || '').trim();
    const password = String(input?.password || '');
    const row = db.prepare('SELECT * FROM administrators WHERE username = ? COLLATE NOCASE AND active = 1').get(username);
    if (!row) throw new Error('Usuario o contraseña incorrectos.');
    const candidate = crypto.scryptSync(password, row.password_salt, 64);
    const stored = Buffer.from(row.password_hash, 'hex');
    if (candidate.length !== stored.length || !crypto.timingSafeEqual(candidate, stored))
      throw new Error('Usuario o contraseña incorrectos.');
    authenticatedAdminId = row.id;
    recordAudit('login', row.username);
    return { id: row.id, fullName: row.full_name, username: row.username, active: true };
  });

  ipcMain.handle('auth:logout', () => {
    if (authenticatedAdminId) recordAudit('logout');
    authenticatedAdminId = null;
    return true;
  });

  ipcMain.handle('admins:list', () => {
    requireAdmin();
    return db.prepare('SELECT id, full_name AS fullName, username, active, created_at AS createdAt FROM administrators ORDER BY created_at ASC').all()
      .map(row => ({ ...row, active: Boolean(row.active) }));
  });

  ipcMain.handle('admins:create', (_event, input) => {
    requireAdmin();
    const admin = createAdmin(input);
    recordAudit('administrator_created', admin.username);
    return admin;
  });

  ipcMain.handle('admins:update', (_event, input) => {
    requireAdmin();
    const { fullName, username } = validateAdminInput(input, false);
    db.prepare('UPDATE administrators SET full_name = ?, username = ?, updated_at = ? WHERE id = ?')
      .run(fullName, username, Date.now(), String(input.id));
    recordAudit('administrator_updated', username);
    return true;
  });

  ipcMain.handle('admins:reset-password', (_event, input) => {
    requireAdmin();
    const password = String(input?.password || '');
    if (password.length < 10 || password.length > 200 || password !== String(input?.confirmPassword || ''))
      throw new Error('La contraseña debe tener al menos 10 caracteres y coincidir con su confirmación.');
    const { hash, salt } = hashPassword(password);
    const result = db.prepare('UPDATE administrators SET password_hash=?, password_salt=?, updated_at=? WHERE id=?')
      .run(hash, salt, Date.now(), String(input.id));
    if (!result.changes) throw new Error('Administrador no encontrado.');
    recordAudit('administrator_password_reset', String(input.id));
    return true;
  });

  ipcMain.handle('admins:set-active', (_event, input) => {
    requireAdmin();
    const id = String(input?.id || '');
    const active = Boolean(input?.active);
    if (!active && id === authenticatedAdminId) throw new Error('No puedes desactivar tu propia cuenta.');
    if (!active) {
      const count = db.prepare('SELECT COUNT(*) AS count FROM administrators WHERE active=1').get().count;
      if (count <= 1) throw new Error('Debe permanecer al menos un administrador activo.');
    }
    db.prepare('UPDATE administrators SET active=?, updated_at=? WHERE id=?').run(active ? 1 : 0, Date.now(), id);
    recordAudit(active ? 'administrator_activated' : 'administrator_deactivated', id);
    return true;
  });

  ipcMain.handle('recordings:list', () => {
    requireAdmin();
    return db.prepare('SELECT id,title,mime_type AS mimeType,extension,duration_ms AS durationMs,size_bytes AS sizeBytes,width,height,has_audio AS hasAudio,source_label AS sourceLabel,created_at AS createdAt,file_name AS fileName FROM recordings ORDER BY created_at DESC').all()
      .map(row => ({ ...row, hasAudio: Boolean(row.hasAudio) }));
  });

  ipcMain.handle('recordings:save', (_event, clip) => {
    requireAdmin();
    if (!clip || typeof clip.id !== 'string' || !clip.data) throw new Error('Grabación inválida.');
    const fileName = crypto.randomUUID() + '.' + (clip.extension === 'mp4' ? 'mp4' : 'webm');
    const finalPath = path.join(paths.recordings, fileName);
    const tempPath = finalPath + '.tmp';
    const bytes = Buffer.from(clip.data);
    if (!bytes.length) throw new Error('La grabación está vacía.');
    fs.writeFileSync(tempPath, bytes, { flag: 'wx' });
    fs.renameSync(tempPath, finalPath);
    try {
      db.prepare(\`INSERT INTO recordings(id,title,file_name,mime_type,extension,duration_ms,size_bytes,width,height,has_audio,source_label,created_at)
        VALUES(@id,@title,@fileName,@mimeType,@extension,@durationMs,@sizeBytes,@width,@height,@hasAudio,@sourceLabel,@createdAt)\`)
        .run({
          id: clip.id, title: String(clip.title).slice(0,200), fileName,
          mimeType: String(clip.mimeType || 'video/webm'), extension: clip.extension === 'mp4' ? 'mp4' : 'webm',
          durationMs: Math.max(0, Number(clip.durationMs) || 0), sizeBytes: bytes.length,
          width: Math.max(0, Number(clip.width) || 0), height: Math.max(0, Number(clip.height) || 0),
          hasAudio: clip.hasAudio ? 1 : 0, sourceLabel: String(clip.sourceLabel || '').slice(0,200),
          createdAt: Number(clip.createdAt) || Date.now()
        });
    } catch (error) { fs.rmSync(finalPath, { force: true }); throw error; }
    recordAudit('recording_saved', clip.id);
    return true;
  });

  ipcMain.handle('recordings:read', (_event, id) => {
    requireAdmin();
    const row = db.prepare('SELECT file_name FROM recordings WHERE id=?').get(String(id));
    if (!row) throw new Error('Grabación no encontrada.');
    const filePath = path.join(paths.recordings, row.file_name);
    return new Uint8Array(fs.readFileSync(filePath));
  });

  ipcMain.handle('recordings:rename', (_event, input) => {
    requireAdmin();
    db.prepare('UPDATE recordings SET title=? WHERE id=?').run(String(input.title || '').trim().slice(0,200), String(input.id));
    return true;
  });

  ipcMain.handle('recordings:delete', (_event, id) => {
    requireAdmin();
    const row = db.prepare('SELECT file_name FROM recordings WHERE id=?').get(String(id));
    if (!row) return false;
    db.prepare('DELETE FROM recordings WHERE id=?').run(String(id));
    fs.rmSync(path.join(paths.recordings, row.file_name), { force: true });
    recordAudit('recording_deleted', String(id));
    return true;
  });

  ipcMain.handle('app:paths', () => { requireAdmin(); return { recordings: paths.recordings }; });
}

app.whenReady().then(() => {
  const paths = initializeDatabase();
  registerIpc(paths);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (db) db.close(); });
