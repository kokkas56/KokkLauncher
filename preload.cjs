const {contextBridge, ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('kokk',Object.freeze({
 status:()=>ipcRenderer.invoke('status'),
 choose:()=>ipcRenderer.invoke('choose'),
 check:()=>ipcRenderer.invoke('check'),
 install:()=>ipcRenderer.invoke('install'),
 importPack:()=>ipcRenderer.invoke('import-pack'),
 rollback:()=>ipcRenderer.invoke('rollback'),
 play:()=>ipcRenderer.invoke('play'),
 appUpdate:()=>ipcRenderer.invoke('app-update'),
 onProgress:fn=>{ipcRenderer.on('progress',(_,message)=>fn(String(message)))}
}));
