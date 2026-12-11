const { app, BrowserWindow, ipcMain, dialog, desktopCapturer, session } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const Database = require('better-sqlite3');
let db;
const sessions = new Map();
const loginFailures = new Map();
const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCK_MS = 30 * 1000;
const LOGIN_FAILURE_TTL_MS = 30 * 60 * 1000;
const MAX_LOGIN_FAILURE_ENTRIES = 10000;
let captureSurfacePreference = 'monitor';
const macKernelVersion = os.release().split('.').map(Number);
const supportsMacSystemLoopback = process.platform === 'darwin' && (macKernelVersion[0] > 23 || (macKernelVersion[0] === 23 && macKernelVersion[1] >= 2));
const recordingsDir = () => path.join(app.getPath('videos'), 'TomaStudio');

function initializeDatabase() {
  db = new Database(path.join(app.getPath('userData'), 'tomastudio.sqlite'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS administrators (
      id INTEGER PRIMARY KEY AUTOINCREMENT, full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS recordings (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, file_path TEXT NOT NULL, mime_type TEXT NOT NULL,
      extension TEXT NOT NULL, duration_ms INTEGER NOT NULL DEFAULT 0, size_bytes INTEGER NOT NULL DEFAULT 0,
      width INTEGER NOT NULL DEFAULT 0, height INTEGER NOT NULL DEFAULT 0, has_audio INTEGER NOT NULL DEFAULT 0,
      source_label TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, administrator_id INTEGER, action TEXT NOT NULL,
      details TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(administrator_id) REFERENCES administrators(id)
    );
  `);
}
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString('hex') };
}
function verifyPassword(password, salt, expected) {
  const actual = crypto.scryptSync(password, salt, 64), stored = Buffer.from(expected, 'hex');
  return stored.length === actual.length && crypto.timingSafeEqual(stored, actual);
}
function requireSession(token) {
  const session = sessions.get(token);
  if (!session) throw new Error('Sesión no autorizada.');
  if (session.expiresAt <= Date.now()) { sessions.delete(token); throw new Error('La sesión expiró. Inicia sesión nuevamente.'); }
  const admin = db.prepare('SELECT active FROM administrators WHERE id=?').get(session.id);
  if (!admin || !admin.active) { sessions.delete(token); throw new Error('La cuenta de administrador está desactivada.'); }
  session.expiresAt = Date.now() + SESSION_IDLE_MS;
  return session.id;
}
function pruneLoginFailures(now) {
  for (const [key, value] of loginFailures) {
    if (now - (value.lastAttempt || 0) > LOGIN_FAILURE_TTL_MS) loginFailures.delete(key);
  }
  while (loginFailures.size > MAX_LOGIN_FAILURE_ENTRIES) {
    const oldestKey = loginFailures.keys().next().value;
    if (oldestKey === undefined) break;
    loginFailures.delete(oldestKey);
  }
}
function audit(adminId, action, details = '') {
  db.prepare('INSERT INTO audit_log (administrator_id, action, details) VALUES (?, ?, ?)').run(adminId, action, details);
}
function validateAdmin(data) {
  if (!data || typeof data.fullName !== 'string' || data.fullName.trim().length < 2) throw new Error('Indica el nombre completo.');
  if (typeof data.username !== 'string' || !/^[a-zA-Z0-9._-]{3,40}$/.test(data.username.trim())) throw new Error('El usuario debe tener entre 3 y 40 caracteres (letras, números, punto, guion o guion bajo).');
  if (typeof data.password !== 'string' || data.password.length < 10 || data.password.length > 256) throw new Error('La contraseña debe tener entre 10 y 256 caracteres.');
}
ipcMain.handle('capture:set-surface', (_e, surface) => { if (!['monitor','window'].includes(surface)) throw new Error('Fuente de captura inválida.'); captureSurfacePreference = surface; return {success:true}; });
ipcMain.handle('auth:state', () => ({ needsFirstAdmin: db.prepare('SELECT COUNT(*) AS count FROM administrators').get().count === 0 }));
ipcMain.handle('auth:create-first-admin', (_e, data) => {
  return db.transaction(() => {
    if (db.prepare('SELECT COUNT(*) AS count FROM administrators').get().count !== 0) throw new Error('La configuración inicial ya fue completada.');
    validateAdmin(data);
    const c = hashPassword(data.password);
    const result = db.prepare('INSERT INTO administrators (full_name,username,password_hash,password_salt) VALUES (?,?,?,?)').run(data.fullName.trim(),data.username.trim(),c.hash,c.salt);
    audit(result.lastInsertRowid,'FIRST_ADMIN_CREATED');
    return {success:true};
  })();
});
ipcMain.handle('auth:login', (_e,data) => {
  const username = String(data?.username || '').trim();
  const key = username.toLocaleLowerCase();
  const now = Date.now();
  pruneLoginFailures(now);
  const attempt = loginFailures.get(key);
  if (attempt?.lockedUntil > now) throw new Error('Demasiados intentos. Espera 30 segundos antes de volver a intentar.');
  const a = db.prepare('SELECT * FROM administrators WHERE username=? COLLATE NOCASE AND active=1').get(username);
  const password = String(data?.password || '');
  const valid = a && password.length <= 256 ? verifyPassword(password,a.password_salt,a.password_hash) : false;
  if (!valid) {
    const previousFailures = !attempt || now - (attempt.lastAttempt || 0) > LOGIN_FAILURE_TTL_MS || (attempt.lockedUntil && attempt.lockedUntil <= now) ? 0 : attempt.count;
    const failures = previousFailures + 1;
    loginFailures.delete(key);
    loginFailures.set(key, {count: failures, lockedUntil: failures >= MAX_LOGIN_FAILURES ? now + LOGIN_LOCK_MS : 0, lastAttempt: now});
    throw new Error('Usuario o contraseña incorrectos.');
  }
  loginFailures.delete(key);
  const token=crypto.randomBytes(32).toString('hex');
  sessions.set(token,{id:a.id,expiresAt:now + SESSION_IDLE_MS});
  audit(a.id,'LOGIN');
  return {token,administrator:{id:a.id,fullName:a.full_name,username:a.username}};
});
ipcMain.handle('auth:logout',(_e,token)=>{sessions.delete(token);return {success:true};});
ipcMain.handle('admins:list',(_e,token)=>{requireSession(token);return db.prepare('SELECT id,full_name AS fullName,username,active,created_at AS createdAt FROM administrators ORDER BY id').all();});
ipcMain.handle('admins:create',(_e,token,data)=>{
  const actorId=requireSession(token);validateAdmin(data);const c=hashPassword(data.password);
  const r=db.prepare('INSERT INTO administrators (full_name,username,password_hash,password_salt) VALUES (?,?,?,?)').run(data.fullName.trim(),data.username.trim(),c.hash,c.salt);
  audit(actorId,'ADMIN_CREATED',String(r.lastInsertRowid));return {success:true};
});
ipcMain.handle('admins:set-active',(_e,token,id,active)=>{
  const actorId=requireSession(token);if(!Number.isInteger(id)||typeof active!=='boolean')throw new Error('Solicitud inválida.');
  const target=db.prepare('SELECT active FROM administrators WHERE id=?').get(id);if(!target)throw new Error('Administrador no encontrado.');
  const activeCount=db.prepare('SELECT COUNT(*) AS count FROM administrators WHERE active=1').get().count;
  if(target.active&&!active&&activeCount<=1)throw new Error('Debe existir al menos un administrador activo.');
  db.prepare('UPDATE administrators SET active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(active?1:0,id);
  audit(actorId,active?'ADMIN_ACTIVATED':'ADMIN_DEACTIVATED',String(id));return {success:true};
});
ipcMain.handle('admins:update',(_e,token,id,data)=>{
  const actorId=requireSession(token);
  if(!Number.isInteger(id)||!data||typeof data.fullName!=='string'||data.fullName.trim().length<2||typeof data.username!=='string'||!/^[a-zA-Z0-9._-]{3,40}$/.test(data.username.trim()))throw new Error('Datos del administrador inválidos.');
  db.prepare('UPDATE administrators SET full_name=?,username=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(data.fullName.trim(),data.username.trim(),id);
  audit(actorId,'ADMIN_UPDATED',String(id));return {success:true};
});
ipcMain.handle('admins:reset-password',(_e,token,id,password)=>{
  const actorId=requireSession(token);
  if(!Number.isInteger(id)||typeof password!=='string'||password.length<10||password.length>256)throw new Error('La nueva contraseña debe tener entre 10 y 256 caracteres.');
  const c=hashPassword(password);const result=db.prepare('UPDATE administrators SET password_hash=?,password_salt=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(c.hash,c.salt,id);
  if(!result.changes)throw new Error('Administrador no encontrado.');
  audit(actorId,'ADMIN_PASSWORD_RESET',String(id));return {success:true};
});
ipcMain.handle('recordings:list',(_e,token)=>{
  requireSession(token);
  return db.prepare('SELECT id,title,mime_type AS mimeType,extension,duration_ms AS durationMs,size_bytes AS sizeBytes,width,height,has_audio AS hasAudio,source_label AS sourceLabel,created_at AS createdAt FROM recordings ORDER BY created_at DESC').all();
});
ipcMain.handle('recordings:save',(_e,token,metadata,bytes)=>{
  const actorId=requireSession(token);
  if(!metadata||typeof metadata.id!=='string'||metadata.id.length>100||!/^[a-zA-Z0-9_-]+$/.test(metadata.id)||!(bytes instanceof Uint8Array)||bytes.byteLength===0)throw new Error('Datos de grabación inválidos.');
  const extension=metadata.extension;
  const mimeType=metadata.mimeType;
  if(!['webm','mp4'].includes(extension)||typeof mimeType!=='string'||!/^video\/(webm|mp4)(;.*)?$/i.test(mimeType)||!mimeType.toLowerCase().startsWith('video/'+extension))throw new Error('Formato de grabación no admitido.');
  const title=typeof metadata.title==='string'?metadata.title.trim().slice(0,160):'Grabación';
  const durationMs=Number.isFinite(metadata.durationMs)?Math.max(0,Math.min(86400000,Math.floor(metadata.durationMs))):0;
  const width=Number.isFinite(metadata.width)?Math.max(0,Math.min(16384,Math.floor(metadata.width))):0;
  const height=Number.isFinite(metadata.height)?Math.max(0,Math.min(16384,Math.floor(metadata.height))):0;
  const createdAt=Number.isFinite(metadata.createdAt)?Math.max(0,Math.min(Date.now(),Math.floor(metadata.createdAt))):Date.now();
  const dir=recordingsDir();fs.mkdirSync(dir,{recursive:true});
  const filePath=path.join(dir,metadata.id+'.'+extension);
  const temporaryPath=filePath+'.tmp-'+crypto.randomUUID();
  if(fs.existsSync(filePath)||db.prepare('SELECT 1 FROM recordings WHERE id=?').get(metadata.id))throw new Error('Ya existe una grabación con ese identificador.');
  try {
    fs.writeFileSync(temporaryPath,Buffer.from(bytes),{flag:'wx'});
    fs.renameSync(temporaryPath,filePath);
    db.transaction(()=>{
      db.prepare('INSERT INTO recordings (id,title,file_path,mime_type,extension,duration_ms,size_bytes,width,height,has_audio,source_label,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(metadata.id,title||'Grabación',filePath,mimeType,extension,durationMs,bytes.byteLength,width,height,metadata.hasAudio?1:0,typeof metadata.sourceLabel==='string'?metadata.sourceLabel.slice(0,160):'',createdAt);
      audit(actorId,'RECORDING_SAVED',metadata.id);
    })();
  } catch(error) {
    fs.rmSync(temporaryPath,{force:true});
    fs.rmSync(filePath,{force:true});
    throw error;
  }
  return {success:true};
});
ipcMain.handle('recordings:import',(_e,token,metadata,bytes)=>{
  const actorId=requireSession(token);
  const maxBytes=512*1024*1024;
  if(!metadata||typeof metadata!=='object'||!(bytes instanceof Uint8Array)||bytes.byteLength===0||bytes.byteLength>maxBytes) throw new Error('El archivo de importación está vacío o supera el límite de 512 MB.');
  const extension=metadata.extension;
  const mimeType=metadata.mimeType;
  if(!['webm','mp4'].includes(extension)||typeof mimeType!=='string'||!/^video\/(webm|mp4)(;.*)?$/i.test(mimeType)||!mimeType.toLowerCase().startsWith('video/'+extension)) throw new Error('Formato de video no admitido.');
  const id='import-'+crypto.randomUUID();
  const title=typeof metadata.title==='string'?metadata.title.trim().slice(0,160):'Grabación importada';
  const durationMs=Number.isFinite(metadata.durationMs)?Math.max(0,Math.min(86400000,Math.floor(metadata.durationMs))):0;
  const width=Number.isFinite(metadata.width)?Math.max(0,Math.min(16384,Math.floor(metadata.width))):0;
  const height=Number.isFinite(metadata.height)?Math.max(0,Math.min(16384,Math.floor(metadata.height))):0;
  const createdAt=Number.isFinite(metadata.createdAt)?Math.max(0,Math.min(Date.now(),Math.floor(metadata.createdAt))):Date.now();
  const dir=recordingsDir();fs.mkdirSync(dir,{recursive:true});
  const filePath=path.join(dir,id+'.'+extension);
  const temporaryPath=filePath+'.tmp-'+crypto.randomUUID();
  try {
    fs.writeFileSync(temporaryPath,Buffer.from(bytes),{flag:'wx'});
    fs.renameSync(temporaryPath,filePath);
    db.transaction(()=>{
      db.prepare('INSERT INTO recordings (id,title,file_path,mime_type,extension,duration_ms,size_bytes,width,height,has_audio,source_label,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(id,title||'Grabación importada',filePath,mimeType,extension,durationMs,bytes.byteLength,width,height,metadata.hasAudio?1:0,typeof metadata.sourceLabel==='string'?metadata.sourceLabel.slice(0,160):'Importada',createdAt);
      audit(actorId,'RECORDING_IMPORTED',id);
    })();
  } catch(error) {
    fs.rmSync(temporaryPath,{force:true});
    fs.rmSync(filePath,{force:true});
    throw error;
  }
  return {success:true,id};
});
ipcMain.handle('recordings:read',(_e,token,id)=>{
  requireSession(token);const row=db.prepare('SELECT file_path AS filePath FROM recordings WHERE id=?').get(id);
  if(!row||!fs.existsSync(row.filePath))throw new Error('No se encontró el archivo de grabación.');
  return new Uint8Array(fs.readFileSync(row.filePath));
});
ipcMain.handle('recordings:rename',(_e,token,id,title)=>{
  const actorId=requireSession(token);if(typeof title!=='string'||!title.trim())throw new Error('El título no puede estar vacío.');
  db.prepare('UPDATE recordings SET title=? WHERE id=?').run(title.trim(),id);audit(actorId,'RECORDING_RENAMED',id);return {success:true};
});
ipcMain.handle('recordings:delete',(_e,token,id)=>{
  const actorId=requireSession(token);
  if(typeof id!=='string'||id.length>100||!/^[a-zA-Z0-9_-]+$/.test(id))throw new Error('Identificador de grabación inválido.');
  const row=db.prepare('SELECT file_path AS filePath FROM recordings WHERE id=?').get(id);
  if(!row)return {success:true};
  const quarantinePath=row.filePath+'.delete-'+crypto.randomUUID();
  let moved=false;
  try {
    if(fs.existsSync(row.filePath)){fs.renameSync(row.filePath,quarantinePath);moved=true;}
    db.transaction(()=>{
      db.prepare('DELETE FROM recordings WHERE id=?').run(id);
      audit(actorId,'RECORDING_DELETED',id);
    })();
  } catch(error) {
    if(moved&&fs.existsSync(quarantinePath))fs.renameSync(quarantinePath,row.filePath);
    throw error;
  }
  if(moved)fs.rmSync(quarantinePath,{force:true});
  return {success:true};
});
ipcMain.handle('app:create-backup',async(_e,token)=>{
  const actorId=requireSession(token);
  const picked=await dialog.showOpenDialog({title:'Seleccionar carpeta para el respaldo',properties:['openDirectory','createDirectory']});
  if(picked.canceled||!picked.filePaths[0])return {cancelled:true};
  const target=path.join(picked.filePaths[0],'TomaStudio_Backup_'+new Date().toISOString().replace(/[:.]/g,'-'));
  fs.mkdirSync(target,{recursive:true});
  await db.backup(path.join(target,'tomastudio.sqlite'));
  const media=recordingsDir();
  if(fs.existsSync(media))fs.cpSync(media,path.join(target,'recordings'),{recursive:true});
  audit(actorId,'BACKUP_CREATED',target);
  return {cancelled:false,path:target};
});
ipcMain.handle('app:restore-backup',async(_e,token)=>{
  const actorId=requireSession(token);
  const picked=await dialog.showOpenDialog({title:'Seleccionar carpeta del respaldo',properties:['openDirectory']});
  if(picked.canceled||!picked.filePaths[0])return {cancelled:true};
  const source=path.join(picked.filePaths[0],'tomastudio.sqlite');
  if(!fs.existsSync(source))throw new Error('La carpeta seleccionada no contiene tomastudio.sqlite.');
  const check=new Database(source,{readonly:true,fileMustExist:true});
  let rows;
  try {
    const result=check.pragma('quick_check');
    if(!result.length||result[0].quick_check!=='ok')throw new Error('La base de datos del respaldo no superó la verificación.');
    rows=check.prepare('SELECT id,extension FROM recordings').all();
    const backupMedia=path.join(picked.filePaths[0],'recordings');
    for(const row of rows) {
      if(typeof row.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(row.id)||!['webm','mp4'].includes(row.extension)) throw new Error('El respaldo contiene una grabación con datos de ruta inválidos.');
      const mediaFile=path.join(backupMedia,row.id+'.'+row.extension);
      if(!fs.existsSync(mediaFile)||!fs.lstatSync(mediaFile).isFile()||fs.lstatSync(mediaFile).isSymbolicLink()) throw new Error('Falta un archivo de video válido del respaldo: '+row.id+'.'+row.extension);
    }
  } finally { check.close(); }
  const dbPath=path.join(app.getPath('userData'),'tomastudio.sqlite');
  const stagedDb=dbPath+'.restore-'+process.pid;
  const previousDb=dbPath+'.previous-'+process.pid;
  fs.copyFileSync(source,stagedDb);
  const backupMedia=path.join(picked.filePaths[0],'recordings');
  const localMedia=recordingsDir();
  const stagedMedia=localMedia+'.restore-'+process.pid;
  const previousMedia=localMedia+'.previous-'+process.pid;
  fs.rmSync(stagedMedia,{recursive:true,force:true});
  fs.rmSync(previousMedia,{recursive:true,force:true});
  fs.mkdirSync(stagedMedia,{recursive:true});
  for(const row of rows) {
    const sourceFile=path.join(backupMedia,row.id+'.'+row.extension);
    const fileInfo=fs.lstatSync(sourceFile);
    if(!fileInfo.isFile()||fileInfo.isSymbolicLink()) {
      fs.rmSync(stagedMedia,{recursive:true,force:true});
      fs.rmSync(stagedDb,{force:true});
      throw new Error('El respaldo contiene un archivo de video no válido: '+row.id+'.'+row.extension);
    }
    fs.copyFileSync(sourceFile,path.join(stagedMedia,row.id+'.'+row.extension),fs.constants.COPYFILE_EXCL);
  }
  db.close();
  let previousDbMoved=false, previousMediaMoved=false, newDbMoved=false, newMediaMoved=false;
  try {
    for(const suffix of ['-wal','-shm']){const sidecar=dbPath+suffix;if(fs.existsSync(sidecar))fs.unlinkSync(sidecar);}
    if(fs.existsSync(dbPath)){fs.renameSync(dbPath,previousDb);previousDbMoved=true;}
    fs.renameSync(stagedDb,dbPath);newDbMoved=true;
    if(fs.existsSync(localMedia)){fs.renameSync(localMedia,previousMedia);previousMediaMoved=true;}
    fs.renameSync(stagedMedia,localMedia);newMediaMoved=true;
    initializeDatabase();
    const updatePath=db.prepare('UPDATE recordings SET file_path=? WHERE id=?');
    for(const row of rows) updatePath.run(path.join(localMedia,row.id+'.'+row.extension),row.id);
    const restoredActor=db.prepare('SELECT id FROM administrators WHERE id=? AND active=1').get(actorId);
    audit(restoredActor?actorId:null,'BACKUP_RESTORED',path.basename(picked.filePaths[0]));
    try { fs.rmSync(previousDb,{force:true}); } catch {}
    try { fs.rmSync(previousMedia,{recursive:true,force:true}); } catch {}
    sessions.clear();
  } catch(error) {
    if(db){try{db.close();}catch{} db=undefined;}
    if(newMediaMoved)fs.rmSync(localMedia,{recursive:true,force:true});
    if(previousMediaMoved&&fs.existsSync(previousMedia))fs.renameSync(previousMedia,localMedia);
    if(newDbMoved)fs.rmSync(dbPath,{force:true});
    if(previousDbMoved&&fs.existsSync(previousDb))fs.renameSync(previousDb,dbPath);
    fs.rmSync(stagedDb,{force:true});
    fs.rmSync(stagedMedia,{recursive:true,force:true});
    initializeDatabase();
    throw error;
  }
  return {cancelled:false};
});
function isTrustedAppUrl(value) {
  if (typeof value !== 'string') return false;
  const packagedUrl = pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html')).href;
  if (value.split(/[?#]/, 1)[0] === packagedUrl) return true;

  // Only trust the Vite origin when explicitly running the desktop dev script.
  // Packaged builds must never grant the preload bridge to arbitrary localhost pages.
  if (process.env.ELECTRON_RENDERER_URL) {
    try {
      return new URL(value).origin === new URL(process.env.ELECTRON_RENDERER_URL).origin;
    } catch {
      return false;
    }
  }
  return false;
}
function configureDesktopCapture() {
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const trusted = isTrustedAppUrl(webContents.getURL());
    const microphoneOnly = permission === 'media' && Array.isArray(details.mediaTypes) && details.mediaTypes.includes('audio') && !details.mediaTypes.includes('video');
    callback(trusted && (microphoneOnly || permission === 'display-capture'));
  });
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    if (!request.frame || request.frame !== request.frame.top || !isTrustedAppUrl(request.frame.url)) {
      callback(null);
      return;
    }
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 0, height: 0 },
      });
      const preferredPrefix = captureSurfacePreference === 'window' ? 'window:' : 'screen:';
      const preferredSources = sources.filter((source) => source.id.startsWith(preferredPrefix));
      const choices = preferredSources.length ? preferredSources : sources;
      if (!choices.length) { callback(null); return; }
      const owner = BrowserWindow.getFocusedWindow();
      const options = {
        type: 'question',
        title: 'Seleccionar fuente de grabación',
        message: 'Elige la pantalla o ventana que deseas grabar.',
        buttons: [...choices.map((source) => source.name), 'Cancelar'],
        cancelId: choices.length,
        defaultId: 0,
        noLink: true,
      };
      const choice = owner ? await dialog.showMessageBox(owner, options) : await dialog.showMessageBox(options);
      const selected = choices[choice.response];
      if (!selected) { callback(null); return; }
      const streams = { video: selected };
      if (request.audioRequested && (process.platform === 'win32' || supportsMacSystemLoopback)) {
        streams.audio = 'loopback';
      }
      callback(streams);
    } catch {
      callback(null);
    }
  }, { useSystemPicker: process.platform === 'darwin' });
}
function createWindow(){
 const win=new BrowserWindow({width:1440,height:920,minWidth:960,minHeight:640,backgroundColor:'#09090B',
  webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
 win.webContents.on('will-navigate', (event, targetUrl) => {
   if (!isTrustedAppUrl(targetUrl)) event.preventDefault();
 });
 if(process.env.ELECTRON_RENDERER_URL)win.loadURL(process.env.ELECTRON_RENDERER_URL);
 else win.loadFile(path.join(__dirname,'..','dist','index.html'));
}
app.whenReady().then(()=>{configureDesktopCapture();initializeDatabase();createWindow();});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
app.on('activate',()=>{if(BrowserWindow.getAllWindows().length===0)createWindow();});
app.on('before-quit',()=>{if(db)db.close();});
