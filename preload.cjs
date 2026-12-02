const {contextBridge, ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('kokk',Object.freeze({
 status:()=>ipcRenderer.invoke('status'),
 choose:()=>ipcRenderer.invoke('choose'),
 check:()=>ipcRenderer.invoke('check'),
 install:()=>ipcRenderer.invoke('install'),
 importPack:()=>ipcRenderer.invoke('import-pack'),
 rollback:()=>ipcRenderer.invoke('rollback'),
 audit:()=>ipcRenderer.invoke('audit'),
 repair:()=>ipcRenderer.invoke('repair'),
 diagnose:()=>ipcRenderer.invoke('diagnose'),
 play:map=>ipcRenderer.invoke('play',map),
 appUpdate:()=>ipcRenderer.invoke('app-update'),
 draft:(version,notes)=>ipcRenderer.invoke('developer-draft',version,notes),
 publish:(version,reviewed)=>ipcRenderer.invoke('developer-publish',version,reviewed),
 onProgress:fn=>{ipcRenderer.on('progress',(_,message)=>fn(String(message)))}
}));