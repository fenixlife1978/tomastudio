const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tomaDesktop', {
  authState: () => ipcRenderer.invoke('auth:state'),
  createFirstAdmin: (data) => ipcRenderer.invoke('auth:create-first-admin', data),
  login: (data) => ipcRenderer.invoke('auth:login', data),
  logout: (token) => ipcRenderer.invoke('auth:logout', token),
  listAdmins: (token) => ipcRenderer.invoke('admins:list', token),
  createAdmin: (token, data) => ipcRenderer.invoke('admins:create', token, data),
  setAdminActive: (token, id, active) => ipcRenderer.invoke('admins:set-active', token, id, active)
});
