'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('catalog',{pick:(id,kind)=>ipcRenderer.invoke('siege-catalog-pick',id,kind)});
