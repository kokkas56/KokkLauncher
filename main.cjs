const {app,BrowserWindow,ipcMain,dialog}=require('electron');
const {autoUpdater}=require('electron-updater');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {execFile,spawn}=require('node:child_process');
const {promisify}=require('node:util');
const pack=require('./pack.cjs');
const exec=promisify(execFile);
let win,game='',steam='',latest=null,store={},busy=false;
const progress=m=>{if(win&&!win.isDestroyed())win.webContents.send('progress',m)};
const stateFile=()=>path.join(app.getPath('userData'),'state.json');
async function load(){try{store=JSON.parse(await fs.readFile(stateFile(),'utf8'))}catch{store={games:{}}}store.games||={};}
async function save(){await pack.atomicWrite(stateFile(),JSON.stringify(store,null,2))}
async function validGame(candidate){
 if(!candidate)return '';
 for(const p of [candidate,path.join(candidate,'game','csgo'),path.join(candidate,'csgo')]){
  try{await fs.access(path.join(p,'gameinfo.gi'));await fs.access(path.join(p,'..','bin','win64','cs2.exe'));return await fs.realpath(p)}catch{}
 }return '';
}
async function steamRoot(){
 const candidates=[];
 for(const k of ['HKCU\\Software\\Valve\\Steam','HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam','HKLM\\SOFTWARE\\Valve\\Steam']){
  try{const r=await exec('reg.exe',['query',k],{windowsHide:true});for(const m of r.stdout.matchAll(/^\s*(?:SteamPath|InstallPath)\s+REG_\w+\s+(.+)$/gim))candidates.push(m[1].trim())}catch{}
 }
 if(process.env['ProgramFiles(x86)'])candidates.push(path.join(process.env['ProgramFiles(x86)'],'Steam'));
 for(const c of candidates)try{await fs.access(path.join(c,'steam.exe'));return c}catch{}
 return '';
}
async function autoGame(){
 if(!steam)return '';
 const libraries=[steam];
 try{const vdf=await fs.readFile(path.join(steam,'steamapps','libraryfolders.vdf'),'utf8');for(const m of vdf.matchAll(/"path"\s*"([^"\r\n]+)"/gi))libraries.push(m[1].replace(/\\\\/g,'\\'))}catch{}
 for(const l of new Set(libraries)){const p=await validGame(path.join(l,'steamapps','common','Counter-Strike Global Offensive'));if(p)return p}
 return '';
}
function current(){return store.games[game]||null}
function status(){return {game,installed:current()?.tag||'',latest:latest?.tag||'',notes:latest?.notes||''}}
async function assertClosed(){const r=await exec('tasklist.exe',['/FI','IMAGENAME eq cs2.exe','/FO','CSV','/NH'],{windowsHide:true});if(/"cs2\.exe"/i.test(r.stdout))throw Error('Закрой CS2 перед установкой или откатом.')}
async function exclusive(fn){if(busy)throw Error('Другая операция уже выполняется');busy=true;try{return await fn()}finally{busy=false}}
function bind(channel,fn){ipcMain.handle(channel,(e)=>{if(!win||e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Недопустимый источник');return fn()})}
async function check(){latest=await pack.latest();return {message:latest?'Доступна версия '+latest.tag:'Первый релиз сборки ещё не опубликован.'}}
async function runInstall(local=null){
 if(!game||(!latest&&!local))throw Error('Выбери CS2 и проверь обновления.');
 await assertClosed();
 const release=local?{tag:'local-'+(await pack.fileHash(local)).slice(0,12)}:latest;
 const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Установить','Отмена'],defaultId:0,cancelId:1,message:'Установить '+release.tag+'?',detail:'Сборка для частной тренировки. Изменённые файлы будут сохранены в резервную копию.'});
 if(answer.response!==0)return {message:'Отменено'};
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'KokkLauncher-'));const prev=current();
 const backup=path.join(app.getPath('userData'),'backups',crypto.randomUUID());
 try{
  const archive=path.join(temp,'pack.zip'),stage=path.join(temp,'payload');await fs.mkdir(stage);
  if(local){const st=await fs.stat(local);if(!st.isFile()||st.size<1||st.size>1024*1024*1024)throw Error('Некорректный размер ZIP');await fs.copyFile(local,archive);}else await pack.download(release,archive,progress);progress('Проверка файлов…');
  const records=await pack.unpack(archive,stage);await assertClosed();
  const result=await pack.install(game,stage,records,backup,release,progress);
  if(!result.files.length&&prev?.tag===release.tag)return {message:'Уже установлена актуальная версия.'};
  store.games[game]={tag:release.tag,backup,previous:prev};
  try{await save()}catch(e){await pack.restore(game,backup,result);if(prev)store.games[game]=prev;else delete store.games[game];throw e}
  return {message:'Установлено: '+release.tag};
 }finally{await fs.rm(temp,{recursive:true,force:true}).catch(()=>{})}
}
async function rollback(){
 const old=current();if(!old)throw Error('Нет установки для отката.');
 await assertClosed();
 const a=await dialog.showMessageBox(win,{type:'question',buttons:['Откатить','Отмена'],cancelId:1,message:'Восстановить предыдущие файлы?'});
 if(a.response!==0)return {message:'Отменено'};
 const state=JSON.parse(await fs.readFile(path.join(old.backup,'state.json'),'utf8'));
 await pack.restore(game,old.backup,state);if(old.previous)store.games[game]=old.previous;else delete store.games[game];await save();
 return {message:'Предыдущие файлы восстановлены.'};
}
async function play(){
 if(!game||!current())throw Error('Сначала установи сборку через лаунчер.');
 if(!steam)throw Error('Steam не найден.');
 await assertClosed();
 const child=spawn(path.join(steam,'steam.exe'),['-applaunch','730','-insecure','-maxplayers_override','32','-console','+sv_lan','1','+game_type','0','+game_mode','1','+map','de_dust2','+sv_cheats','1','+exec_async','fenix_kokk','+css_kokk_all'],{detached:true,stdio:'ignore'});
 await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject)});child.unref();
 return {message:'Запрошен запуск локальной тренировки Dust II (-insecure). Если после загрузки F6 или Kokk не активировались, введи sv_lan 1; sv_cheats 1; exec_async fenix_kokk, затем css_kokk_all.'};
}
app.whenReady().then(async()=>{
 if(process.platform!=='win32'){dialog.showErrorBox('KokkLauncher','Требуется Windows x64.');app.quit();return}
 await load();steam=await steamRoot();game=await validGame(store.game)||await autoGame();
 win=new BrowserWindow({width:760,height:660,minWidth:640,minHeight:600,backgroundColor:'#13171c',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
 bind('status',status);
 bind('choose',()=>exclusive(async()=>{const a=await dialog.showOpenDialog(win,{properties:['openDirectory']});if(a.canceled)return {};const p=await validGame(a.filePaths[0]);if(!p)throw Error('Это не папка CS2');game=p;store.game=game;await save();return {message:'Папка выбрана'};}));
 bind('check',()=>exclusive(check));
 bind('install',()=>exclusive(()=>runInstall()));
 bind('import-pack',()=>exclusive(async()=>{const a=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Kokk Fenix ZIP',extensions:['zip']}]});if(a.canceled)return {message:'Отменено'};return runInstall(a.filePaths[0]);}));
 bind('rollback',()=>exclusive(rollback));
 bind('play',()=>exclusive(play));
 bind('app-update',()=>exclusive(async()=>{if(!app.isPackaged)return {message:'Самообновление доступно в установленном EXE'};await autoUpdater.checkForUpdates();return {message:'Проверка обновления лаунчера выполнена.'};}));
 autoUpdater.autoDownload=true;autoUpdater.autoInstallOnAppQuit=false;
 autoUpdater.on('error',e=>progress('Обновление лаунчера: '+e.message));
 autoUpdater.on('download-progress',p=>progress('Лаунчер: '+Math.floor(p.percent)+'%'));
 autoUpdater.on('update-downloaded',async()=>{const r=await dialog.showMessageBox(win,{type:'info',buttons:['Перезапустить','Позже'],cancelId:1,message:'Обновление лаунчера загружено.'});if(r.response===0&&!busy)autoUpdater.quitAndInstall();});
 await win.loadFile('index.html');
 if(app.isPackaged)autoUpdater.checkForUpdates().catch(e=>progress('Обновление лаунчера: '+e.message));
}).catch(e=>{dialog.showErrorBox('KokkLauncher',e.message);app.quit()});
app.on('window-all-closed',()=>app.quit());
