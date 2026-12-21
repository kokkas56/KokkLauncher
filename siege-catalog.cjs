'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const {atomicWrite}=require('./pack.cjs');
const actions=new Set(['wood','metal','stakes','sandbags','embrasure','ammo','light','deck','stairs','ladder','door','closed','narrow','low','mine','turret','mortar','dismantle','cancel','text']);
const channel='siege-catalog-pick';
function parseRequest(s){
 const m=/^([a-f0-9]{32}) (-1|[0-9]{1,9}) ([0-9]|[1-3][0-9]|40)$/.exec(s);
 return m?{id:m[1],cash:m[2],left:m[3]}:null;
}
function startCatalog({dir,channel:remote,selection,modelMode='missing'},{ipcMain,BrowserWindow,screen},notice){
 const file=key=>path.join(dir,'kokk_catalog_'+key+'.txt');
 let closed=false,win=null,active='',consumed='',busy=null,saving=null;
 function dismiss(){
  const old=win;win=null;active='';
  if(old&&!old.isDestroyed())old.destroy();
 }
 async function request(){
  if(remote)return remote.request();
  const st=await fs.lstat(file('ui')).catch(()=>null);
  if(!st?.isFile()||st.size>64)return null;
  return parseRequest(await fs.readFile(file('ui'),'utf8').catch(()=>''));
 }
 async function send(id,kind){
  if(closed||!id||id!==active||saving||!actions.has(kind))return false;
  saving=(async()=>{
   if((await request())?.id!==id||closed||id!==active)return false;
   if(remote){if(!await remote.send(id,kind))return false;}
   else await atomicWrite(file('choice'),id+' '+kind);
   consumed=id;dismiss();return true;
  })();
  try{return await saving}catch{notice('Не удалось передать выбор. Закрой каталог и напиши !buildtext в чате.');return false}finally{saving=null}
 }
 ipcMain.handle(channel,(e,id,kind)=>{
  if(!win||e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)return false;
  return send(id,kind);
 });
 async function refresh(){
  const data=await request();
  if(closed||saving)return;
  if(!data){if(win)dismiss();consumed='';return}
  if(data.id===active||data.id===consumed)return;
  dismiss();active=data.id;
  try{
   const a=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
   const scale=Math.min(1,a.width/1140,a.height/816),width=Math.round(1100*scale),height=Math.round(770*scale);
   const target=win=new BrowserWindow({x:Math.round(a.x+(a.width-width)/2),y:Math.round(a.y+(a.height-height)/2),
    width,height,frame:false,resizable:false,show:false,skipTaskbar:true,alwaysOnTop:true,backgroundColor:'#141b21',
    webPreferences:{preload:path.join(__dirname,'catalog-preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}});
   target.setAlwaysOnTop(true,'screen-saver');
   target.webContents.setWindowOpenHandler(()=>({action:'deny'}));
   target.webContents.on('will-navigate',e=>e.preventDefault());
   target.on('close',e=>{if(win===target){e.preventDefault();void send(data.id,'cancel')}});
   target.webContents.on('render-process-gone',()=>{if(win===target)void send(data.id,'text')});
   await target.loadFile(path.join(__dirname,'catalog.html'),{query:{...data,models:modelMode,...(selection?{fenix:selection.map}:{})}});
   if(!closed&&win===target&&!target.isDestroyed()){
    target.show();target.focus();
   }
  }catch{await send(data.id,'text');notice('Каталог не открылся. В игре доступно меню !buildtext.')}
 }
 function tick(){if(!busy&&!closed)busy=refresh().catch(()=>{}).finally(()=>{busy=null});return busy}
 const timer=setInterval(tick,100);timer.unref();
 return {tick,stop:async()=>{
  if(closed)return;
  closed=true;clearInterval(timer);ipcMain.removeHandler?.(channel);dismiss();
  await Promise.allSettled([busy,saving]);
 }};
}
module.exports={startCatalog,parseRequest};
