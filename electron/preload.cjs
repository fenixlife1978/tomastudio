const { contextBridge, ipcRenderer } = require('electron');
let sessionToken = null;
contextBridge.exposeInMainWorld('tomaDesktop', {
 setCaptureSurface:(surface)=>ipcRenderer.invoke('capture:set-surface',surface),
 authState:()=>ipcRenderer.invoke('auth:state'),
 createBackup:()=>ipcRenderer.invoke('app:create-backup',sessionToken),
 restoreBackup:()=>ipcRenderer.invoke('app:restore-backup',sessionToken),
 createFirstAdmin:(data)=>ipcRenderer.invoke('auth:create-first-admin',data),
 login:async(data)=>{const result=await ipcRenderer.invoke('auth:login',data);sessionToken=result.token;return {administrator:result.administrator};},
 logout:async()=>{if(sessionToken)await ipcRenderer.invoke('auth:logout',sessionToken);sessionToken=null;return {success:true};},
 listAdmins:()=>ipcRenderer.invoke('admins:list',sessionToken),
 createAdmin:(data)=>ipcRenderer.invoke('admins:create',sessionToken,data),
 setAdminActive:(id,active)=>ipcRenderer.invoke('admins:set-active',sessionToken,id,active),
 updateAdmin:(id,data)=>ipcRenderer.invoke('admins:update',sessionToken,id,data),
 resetAdminPassword:(id,password)=>ipcRenderer.invoke('admins:reset-password',sessionToken,id,password),
 listRecordings:()=>ipcRenderer.invoke('recordings:list',sessionToken),
 saveRecording:(metadata,bytes)=>ipcRenderer.invoke('recordings:save',sessionToken,metadata,bytes),
 importRecording:(metadata,bytes)=>ipcRenderer.invoke('recordings:import',sessionToken,metadata,bytes),
 readRecording:(id)=>ipcRenderer.invoke('recordings:read',sessionToken,id),
 renameRecording:(id,title)=>ipcRenderer.invoke('recordings:rename',sessionToken,id,title),
 deleteRecording:(id)=>ipcRenderer.invoke('recordings:delete',sessionToken,id)
});
