const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tomastudio', Object.freeze({
  getBootstrapState: () => ipcRenderer.invoke('auth:bootstrap'),
  createFirstAdmin: (input) => ipcRenderer.invoke('auth:create-first', input),
  login: (input) => ipcRenderer.invoke('auth:login', input),
  logout: () => ipcRenderer.invoke('auth:logout'),
  listAdmins: () => ipcRenderer.invoke('admins:list'),
  createAdmin: (input) => ipcRenderer.invoke('admins:create', input),
  updateAdmin: (input) => ipcRenderer.invoke('admins:update', input),
  resetAdminPassword: (input) => ipcRenderer.invoke('admins:reset-password', input),
  setAdminActive: (input) => ipcRenderer.invoke('admins:set-active', input),
  listRecordings: () => ipcRenderer.invoke('recordings:list'),
  saveRecording: (clip) => ipcRenderer.invoke('recordings:save', clip),
  readRecording: (id) => ipcRenderer.invoke('recordings:read', id),
  renameRecording: (input) => ipcRenderer.invoke('recordings:rename', input),
  deleteRecording: (id) => ipcRenderer.invoke('recordings:delete', id),
  getPaths: () => ipcRenderer.invoke('app:paths')
}));
