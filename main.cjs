const {app,BrowserWindow,ipcMain,dialog,clipboard,shell}=require('electron');
const {autoUpdater}=require('electron-updater');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {execFile,spawn}=require('node:child_process');
const {promisify}=require('node:util');
const pack=require('./pack.cjs');
const practice=require('./practice.cjs');
const mapCatalog=require('./map-catalog.cjs');
const aiProfile=require('./ai-profile.cjs');
const telemetry=require('./telemetry.cjs');
const sessions=require('./private-session.cjs');
const training=require('./training-presets.cjs');
const siegeLaunch=require('./siege-launch.cjs');
const wheelLaunch=require('./wheel-launch.cjs');
let practiceWatch=null,lanSession=null;
const LAN_PORT=27015;
function lanAddresses(){return [...new Set(Object.values(os.networkInterfaces()).flat().filter(x=>x&&!x.internal&&x.family==='IPv4').map(x=>x.address).filter(x=>/^10\.|^192\.168\.|^172\.(1[6-9]|2[0-9]|3[01])\./.test(x)))].sort();}
async function copyLanInvite(address){
 if(!lanSession||!lanSession.confirmed||lanSession.game!==game||Date.now()>=lanSession.expires)throw Error('Нет подтверждённой приватной сессии.');
 if(lanSession.mode==='lan'&&!lanAddresses().includes(address))throw Error('Выбранный локальный адрес недоступен.');
 if(lanSession.mode==='internet'&&!address)throw Error('Укажи внешний IPv4-адрес хоста.');
 const r=await exec('tasklist.exe',['/FI','IMAGENAME eq cs2.exe','/FO','CSV','/NH'],{windowsHide:true});
 if(!/"cs2\.exe"/i.test(r.stdout)){lanSession=null;throw Error('CS2 не запущена.');}
 clipboard.writeText(sessions.invite(address,lanSession.password,LAN_PORT));
 return {message:'Команда подключения скопирована. Отправь её только приглашённым друзьям.'};
}
async function setSessionMarker(game,mode,password){
 const parts=['addons','counterstrikesharp','plugins','KokkBridge'];let dir=game;
 for(const name of parts){dir=path.join(dir,name);const st=await fs.lstat(dir);if(st.isSymbolicLink()||!st.isDirectory())throw Error('Некорректная папка KokkBridge');}
 const lan=path.join(dir,'kokk_private_lan.txt'),online=path.join(dir,'kokk_private_internet.txt');
 for(const file of [lan,online]){try{const st=await fs.lstat(file);if(st.isSymbolicLink()||!st.isFile())throw Error('Некорректный файл сессии');await fs.unlink(file);}catch(e){if(e.code!=='ENOENT')throw e;}}
 if(mode==='lan')await fs.writeFile(lan,'private-lan-v1',{flag:'wx'});
 if(mode==='internet')await fs.writeFile(online,sessions.internetMarker(password),{flag:'wx'});
}

const exec=promisify(execFile);
let win,game='',steam='',latest=null,store={},busy=false,packPoll=null,packCheckError='';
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
async function status(){const mapInventory=await mapCatalog.installedMaps(game,steam);const mapInfo=Object.fromEntries(await Promise.all([...new Set([...mapCatalog.catalog.keys(),...mapInventory.ids])].map(async id=>[id,{...mapCatalog.mapInfo(id),capacity:await mapCatalog.mapCapacity(game,id,mapInventory.workshop[id]||null)}])));return {mapInventory,mapInfo,game,installed:current()?.tag||'',latest:latest?.tag||'',notes:latest?.notes||'',packCheckError,lanAddresses:lanAddresses(),lanReady:Boolean(lanSession?.confirmed&&lanSession.game===game&&Date.now()<lanSession.expires),sessionMode:lanSession?.game===game?lanSession.mode:'solo',aiProfile:storedProfile(),profileEnabled:store.profileEnabled===true,trainingPresets:training.presets,trainingDefaults:training.defaults,appVersion:app.getVersion()}}
async function assertClosed(){const r=await exec('tasklist.exe',['/FI','IMAGENAME eq cs2.exe','/FO','CSV','/NH'],{windowsHide:true});if(/"cs2\.exe"/i.test(r.stdout))throw Error('Закрой CS2 перед установкой или откатом.')}
async function exclusive(fn){if(busy)throw Error('Другая операция уже выполняется');busy=true;try{return await fn()}finally{busy=false}}
function bind(channel,fn){ipcMain.handle(channel,(e,...args)=>{if(!win||e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Недопустимый источник');return fn(...args)})}
async function check(){try{latest=await pack.latest();packCheckError='';return {message:latest?'Доступна версия '+latest.tag:'Нет опубликованного стабильного релиза сборки.'}}catch(e){packCheckError=String(e.message||e);throw e}}
async function pollPack(){if(busy)return;const old=latest?.tag;try{await exclusive(check);if(win&&!win.isDestroyed())win.webContents.send('pack-status');if(latest?.tag&&latest.tag!==old&&latest.tag!==current()?.tag)progress('Доступно обновление сборки: '+latest.tag);}catch{if(win&&!win.isDestroyed())win.webContents.send('pack-status');}}
async function runInstall(local=null,repair=false){
 if(!game||(!latest&&!local))throw Error('Выбери CS2 и проверь обновления.');
 await assertClosed();
 const localHash=local?await pack.fileHash(local):null;
 let release=local?{tag:'local-'+localHash.slice(0,12)}:latest;
 if(repair&&current()?.tag!==release.tag){
  if(!local||!current()?.manifest)throw Error('Для восстановления нужна точно установленная версия. Используй исходный ZIP или обновление отдельно.');
  release={tag:current().tag};
 }
 const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Установить','Отмена'],defaultId:0,cancelId:1,message:(repair?'Восстановить ':'Установить ')+release.tag+'?',detail:'Изменённые файлы, включая настройки, будут сохранены в резервную копию и заменены файлами из пакета.'});
 if(answer.response!==0)return {message:'Отменено'};
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'KokkLauncher-'));const prev=current();
 const backup=path.join(app.getPath('userData'),'backups',crypto.randomUUID());
 try{
  const archive=path.join(temp,'pack.zip'),stage=path.join(temp,'payload');await fs.mkdir(stage);
  if(local){const st=await fs.stat(local);if(!st.isFile()||st.size<1||st.size>1024*1024*1024)throw Error('Некорректный размер ZIP');await fs.copyFile(local,archive);if(await pack.fileHash(archive)!==localHash)throw Error('ZIP изменился во время копирования');}else await pack.download(release,archive,progress);progress('Проверка файлов…');
  const records=await pack.unpack(archive,stage);
  if(repair&&prev?.manifest){const canonical=xs=>JSON.stringify(xs.map(x=>[x.rel.toLowerCase(),x.sha.toLowerCase()]).sort((a,b)=>a[0].localeCompare(b[0])));if(canonical(records)!==canonical(prev.manifest))throw Error('Содержимое ZIP не совпадает с установленной версией. Используй обновление отдельно.');}
  await assertClosed();
  const result=await pack.install(game,stage,records,backup,release,progress,prev?.tag!==release.tag?(prev?.manifest||[]):[]);
  if(!result.files.length&&prev?.tag===release.tag){
   store.games[game]={...prev,manifest:records};try{await save()}catch(e){store.games[game]=prev;throw e}finally{await fs.rm(backup,{recursive:true,force:true}).catch(()=>{})}
   return {message:'Файлы уже соответствуют пакету. Манифест проверки сохранён.'};
  }
  store.games[game]={tag:release.tag,backup,previous:prev,manifest:records};
  try{await save()}catch(e){await pack.restore(game,backup,result);if(prev)store.games[game]=prev;else delete store.games[game];throw e}
  const removed=result.files.filter(x=>x.removed).length;const kept=result.preserved||[];
  return {message:'Установлено: '+release.tag+'\nУстаревших файлов удалено: '+removed+(kept.length?'\nСохранены изменённые старые файлы: '+kept.length+'\n'+kept.slice(0,15).join('\n'):'')+(!prev?.manifest&&prev?'\nСтарый манифест отсутствует: неизвестные файлы не удалялись.':'')};
 }finally{await fs.rm(temp,{recursive:true,force:true}).catch(()=>{})}
}
async function auditInstall(){
 const old=current();if(!game||!old)throw Error('Нет установки через лаунчер.');
 await assertClosed();
 if(!old.manifest)return {message:'Для этой старой установки нет полного манифеста. Установи исходный ZIP той же версии или обнови сборку, чтобы включить полную проверку.'};
 const r=await pack.audit(game,old.manifest,progress);
 const labels={missing:'нет файла',changed:'изменён',unreadable:'недоступен',inactive:'MetaMod не подключён (возможен сброс Steam)'};
 const detail=r.issues.slice(0,30).map(x=>labels[x.kind]+': '+x.rel).join('\n');
 return {message:'Целостность: '+r.ok+' из '+r.total+' файлов совпадают. '+r.issues.length+' отклонений.'+(detail?'\n'+detail:'')+(r.issues.length>30?'\nЕщё '+(r.issues.length-30)+' отклонений.':'')+(r.issues.length?'\nИзменения конфигов могут быть намеренными. Восстановление выполняется отдельно.':'')};
}
async function repairInstall(){
 if(!current())throw Error('Нет установленной сборки.');
 await assertClosed();
 if(latest&&latest.tag===current().tag)return runInstall(null,true);
 const a=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Исходный ZIP установленной версии',extensions:['zip']}]});
 if(a.canceled)return {message:'Отменено'};
 // Local installations are identified by archive hash, not by user-supplied version strings.
 return runInstall(a.filePaths[0],true);
}
async function diagnose(){
 if(!game)throw Error('CS2 не найдена.');
 const required=['gameinfo.gi','cfg/fenix_kokk.cfg','addons/counterstrikesharp/plugins/KokkBridge/KokkBridge.dll','addons/BotController/bin/win64/botcontroller.dll'];
 const lines=['CS2: найдена','Steam: '+(steam?'найден':'не найден'),'Установка: '+(current()?.tag||'не зарегистрирована')];
 for(const rel of required){try{const st=await fs.lstat(path.join(game,rel));lines.push((st.isFile()&&!st.isSymbolicLink()?'Есть: ':'Некорректный файл: ')+rel)}catch(e){lines.push((e.code==='ENOENT'?'Нет: ':'Недоступен: ')+rel)}}
 try{const r=await exec('tasklist.exe',['/FI','IMAGENAME eq cs2.exe','/FO','CSV','/NH'],{windowsHide:true});lines.push('CS2 запущена: '+(/"cs2\\.exe"/i.test(r.stdout)?'да':'нет'))}catch{lines.push('Процесс CS2: не удалось проверить')}
 try{const st=await fs.lstat(path.join(game,'addons','counterstrikesharp','plugins','KokkBridge','kokk_runtime.log'));lines.push(st.isFile()&&!st.isSymbolicLink()?'Журнал KokkBridge обновлён: '+st.mtime.toISOString():'Журнал KokkBridge: некорректный файл')}catch{lines.push('Журнал KokkBridge: недоступен')}
 const activation=await pack.metamodStatus(game);lines.push('MetaMod в gameinfo.gi: '+(activation==='ok'?'подключён':activation==='inactive'?'не подключён; восстанови сборку':'файл отсутствует или недоступен'));
 lines.push('Наличие файлов не подтверждает работу ИИ. Подтверждение появляется после запуска карты.');
 return {message:lines.join('\n')};
}
async function rollback(){
 const old=current();if(!old)throw Error('Нет установки для отката.');
 await assertClosed();
 const a=await dialog.showMessageBox(win,{type:'question',buttons:['Откатить','Отмена'],cancelId:1,message:'Восстановить предыдущие файлы?'});
 if(a.response!==0)return {message:'Отменено'};
 await assertClosed();
 const state=JSON.parse(await fs.readFile(path.join(old.backup,'state.json'),'utf8'));
 await pack.restore(game,old.backup,state);if(old.previous)store.games[game]=old.previous;else delete store.games[game];await save();
 return {message:'Предыдущие файлы восстановлены.'};
}
function storedProfile(){try{return aiProfile.validate(store.aiProfile)}catch{return {...aiProfile.presets.active}}}
async function saveProfile(profile,use){if(typeof use!=='boolean')throw Error('Некорректный режим профиля');const p=aiProfile.validate(profile);const old=store.aiProfile,oldUse=store.profileEnabled;store.aiProfile=p;store.profileEnabled=use;try{await save()}catch(e){store.aiProfile=old;store.profileEnabled=oldUse;throw e}return {message:'Профиль сохранён. Применяется при следующем запуске тренировки.'};}
async function play(map='de_dust2',requested='solo',settings=null,wheels='kokk',siege=false){
 if(siege){map=siegeLaunch.MAP;settings=siegeLaunch.settings;}
 const sessionMode=sessions.mode(requested),shared=sessionMode!=='solo';
 if(!game||!current())throw Error('Сначала установи сборку через лаунчер.');
 if(await pack.metamodStatus(game)!=='ok')throw Error('MetaMod не подключён в gameinfo.gi. Steam мог сбросить файл. Восстанови сборку в лаунчере перед тренировкой.');
 const {mode,workshopId}=await mapCatalog.validateMap(game,map,steam);
 if(siege&&workshopId!==siegeLaunch.WORKSHOP_ID)throw Error('Для Zombie Siege нужна DUST II NIGHT из Workshop (3447707473).');
 if(!steam)throw Error('Steam не найден.');
 await assertClosed();
 if(practiceWatch)practiceWatch.abort();
 lanSession=null;
 if(sessionMode==='lan'&&!lanAddresses().length)throw Error('Не найден локальный IPv4-адрес.');
 const password=shared?sessions.password():null;
 if(shared){const online=sessionMode==='internet';
  const a=await dialog.showMessageBox(win,{type:'warning',buttons:['Создать приватную сессию','Отмена'],defaultId:1,cancelId:1,message:online?'Экспериментальный интернет-режим':'Приватная LAN-тренировка',detail:online?'Только доверенные друзья. Сервер без VAC, с паролем, sv_cheats 1. Нужен KokkBridge 2.0.0-rc1. Внешний IPv4 и доступный UDP-порт 27015 необходимы; при CGNAT прямое подключение может не работать. Публичное размещение и автоматическое открытие портов не выполняются.':'Только доверенная локальная сеть. Сервер без VAC, с паролем. Доступность проверяется с другом.'});
  if(a.response!==0)return {message:'Отменено'};
 }
 await assertClosed();
 const cfg=settings?await training.prepare(game,settings):'fenix_kokk';
 const wheel=await wheelLaunch.args(game,wheels);
 await setSessionMarker(game,sessionMode,password);
 if(shared)lanSession={game,password,mode:sessionMode,confirmed:false,expires:Date.now()+12*60*60*1000};
 const watch=new AbortController();practiceWatch=watch;const since=Date.now();
 const child=spawn(path.join(steam,'steam.exe'),['-applaunch','730','-insecure','-maxplayers_override','32','+sv_lan',sessionMode==='internet'?'0':'1',...(shared?['-port',String(LAN_PORT),'+sv_password',password]:[]),'+game_type',mode[0],'+game_mode',mode[1],...(workshopId?[sessionMode==='solo'&&workshopId===siegeLaunch.WORKSHOP_ID?'+map_workshop':'+host_workshop_map',workshopId]:['+map',map]),'+sv_cheats','1','+exec_async',cfg,...wheel.args],{detached:true,stdio:'ignore'});
 try{await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject)});}catch(e){lanSession=null;await setSessionMarker(game,'solo',null).catch(()=>{});throw e;}child.unref();
 const isRunning=async()=>{const r=await exec('tasklist.exe',['/FI','IMAGENAME eq cs2.exe','/FO','CSV','/NH'],{windowsHide:true});return /"cs2\.exe"/i.test(r.stdout);};
 practice.activate({game,map,workshopId,since,progress,signal:watch.signal,isRunning,sessionMode,settings,siege,profile:!siege&&store.profileEnabled===true?storedProfile():null,onConfirmed:()=>{if(shared&&lanSession?.game===game&&!watch.signal.aborted){lanSession.confirmed=true;if(win&&!win.isDestroyed())win.webContents.send('pack-status');}}}).catch(e=>progress('ИИ: не подтверждён. '+e.message));
 return {message:(siege?'Zombie Siege · ожидаем назначения CT и запуска осады. ':'')+(shared?'Приватная '+(sessionMode==='internet'?'интернет':'LAN')+'-сессия ':'Локальная карта ')+map+' — ожидаем подтверждения FENIX и Kokk.'+wheel.note};
}

const PACK_REPO='kokkas56/KokkFenix-pack';
function tagFor(version){if(typeof version!=='string'||version.length>40||!/^\d+\.\d+\.\d+$/.test(version))throw Error('Укажи версию в формате 1.9.2');return 'pack-'+version;}
async function ghOwner(){
 for(const candidate of ['gh.exe',path.join(process.env.ProgramFiles||'C:\\Program Files','GitHub CLI','gh.exe')]){
  try{const r=await exec(candidate,['api','user','--hostname','github.com','--jq','.login'],{windowsHide:true,timeout:20000});
   if(r.stdout.trim().toLowerCase()!=='kokkas56')throw Error('В GitHub CLI нужен аккаунт kokkas56');
   return candidate;
  }catch(e){if(e.message==='В GitHub CLI нужен аккаунт kokkas56')throw e;}
 }
 throw Error('GitHub CLI недоступен или не авторизован. Выполни gh auth login в PowerShell.');
}
async function ghRun(gh,args,timeout=60000){try{return await exec(gh,args,{windowsHide:true,timeout,maxBuffer:2*1024*1024})}catch(e){throw Error((e.stderr||e.message||'Ошибка GitHub').toString().slice(0,1200));}}
async function developerDraft(version,notes){
 const tag=tagFor(version);
 if(typeof notes!=='string'||notes.length>3000||notes.includes('\0'))throw Error('Некорректный список изменений');
 const gh=await ghOwner();
 const a=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Kokk Fenix ZIP',extensions:['zip']}]});if(a.canceled)return {message:'Отменено'};
 const file=a.filePaths[0];const st=await fs.stat(file);if(!st.isFile()||st.size<1||st.size>1024*1024*1024)throw Error('Некорректный размер ZIP');
 const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-release-'));
 try{
  const asset=path.join(tmp,'Kokk_Fenix_Windows.zip');await fs.copyFile(file,asset);const stage=path.join(tmp,'stage');await fs.mkdir(stage);
  progress('Проверка архива…');const files=await pack.unpack(asset,stage);
  const answer=await dialog.showMessageBox(win,{type:'question',buttons:['Создать черновик','Отмена'],cancelId:1,defaultId:1,message:'Загрузить '+tag+'?',detail:files.length+' проверенных файлов. Архив останется в черновике до отдельного подтверждения.'});
  if(answer.response!==0)return {message:'Отменено'};
  const noteFile=path.join(tmp,'notes.txt');await fs.writeFile(noteFile,notes||'Training pack update','utf8');
  progress('Загрузка черновика на GitHub…');
  await ghRun(gh,['release','create',tag,asset,'--repo',PACK_REPO,'--target','main','--title','Kokk Fenix '+version,'--notes-file',noteFile,'--draft'],900000);
  return {message:'Черновик '+tag+' создан. Протестируй его перед публикацией.'};
 }finally{await fs.rm(tmp,{recursive:true,force:true}).catch(()=>{})}
}
async function developerInspect(version){
 const tag=tagFor(version),gh=await ghOwner();
 const r=await ghRun(gh,['release','view',tag,'--repo',PACK_REPO,'--json','tagName,isDraft,isPrerelease,assets']);
 const info=JSON.parse(r.stdout);
 if(info.tagName!==tag)throw Error('Неожиданный тег релиза');
 const assets=info.assets.filter(a=>a.name==='Kokk_Fenix_Windows.zip');
 const valid=assets.length===1&&assets[0].size>0&&assets[0].state==='uploaded';
 return {message:tag+' — '+(info.isDraft?'черновик':info.isPrerelease?'предрелиз':'опубликован')+'\nZIP: '+(valid?'загружен ('+Math.round(assets[0].size/1024/1024)+' МБ)':'нет готового файла')+'\n'+(info.isDraft&&valid?'После тестов и проверки лицензий подтверди публикацию.':'Лаунчеры получают только стабильные опубликованные релизы.')};
}
async function developerPublish(version,reviewed){
 const tag=tagFor(version);if(reviewed!==true)throw Error('Подтверди проверку сборки и лицензий');
 const gh=await ghOwner();
 const r=await ghRun(gh,['release','view',tag,'--repo',PACK_REPO,'--json','tagName,isDraft,isPrerelease,assets']);
 const info=JSON.parse(r.stdout);if(info.tagName!==tag||!info.isDraft||info.isPrerelease)throw Error('Не найден черновик '+tag);
 const assets=info.assets.filter(a=>a.name==='Kokk_Fenix_Windows.zip');if(assets.length!==1||assets[0].size<=0||assets[0].state!=='uploaded')throw Error('В черновике нет готового ZIP');
 const answer=await dialog.showMessageBox(win,{type:'warning',buttons:['Опубликовать','Отмена'],cancelId:1,defaultId:1,message:'Опубликовать '+tag+' для всех игроков?',detail:'Проверь, что архив протестирован, не содержит секретов и все компоненты разрешены к распространению.'});
 if(answer.response!==0)return {message:'Отменено'};
 await ghRun(gh,['release','edit',tag,'--repo',PACK_REPO,'--draft=false','--latest']);
 await check().catch(()=>{});
 return {message:'Релиз '+tag+' опубликован. Игроки получат его через проверку обновлений.'};
}

app.whenReady().then(async()=>{
 if(process.platform!=='win32'){dialog.showErrorBox('KokkLauncher','Требуется Windows x64.');app.quit();return}
 await load();steam=await steamRoot();game=await validGame(store.game)||await autoGame();
 win=new BrowserWindow({width:1060,height:760,minWidth:740,minHeight:600,backgroundColor:'#13171c',autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
 bind('status',status);
 bind('telemetry',()=>telemetry.read(game));
 bind('choose',()=>exclusive(async()=>{const a=await dialog.showOpenDialog(win,{properties:['openDirectory']});if(a.canceled)return {};const p=await validGame(a.filePaths[0]);if(!p)throw Error('Это не папка CS2');game=p;store.game=game;await save();return {message:'Папка выбрана'};}));
 bind('check',()=>exclusive(check));
 bind('install',()=>exclusive(()=>runInstall()));
 bind('import-pack',()=>exclusive(async()=>{const a=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Kokk Fenix ZIP',extensions:['zip']}]});if(a.canceled)return {message:'Отменено'};return runInstall(a.filePaths[0]);}));
 bind('rollback',()=>exclusive(rollback));
 bind('audit',()=>exclusive(auditInstall));
 bind('repair',()=>exclusive(repairInstall));
 bind('diagnose',()=>exclusive(diagnose));
 bind('play',(map,privateLan,settings,wheels)=>exclusive(()=>play(map,privateLan,settings,wheels)));
 bind('play-siege',(session,wheels)=>exclusive(()=>play(siegeLaunch.MAP,session,siegeLaunch.settings,wheels,true)));
 bind('training-reverse',p=>training.reverse(p));
 bind('open-workshop',async id=>{await shell.openExternal(mapCatalog.workshopURL(id));return {message:'В Steam Workshop нажми «Подписаться». После загрузки нажми «Обновить список карт».'};});
 bind('save-profile',(profile,use)=>exclusive(()=>saveProfile(profile,use)));
 bind('copy-lan-invite',address=>exclusive(()=>copyLanInvite(address)));
 bind('developer-inspect',version=>exclusive(()=>developerInspect(version)));
 bind('developer-draft',(version,notes)=>exclusive(()=>developerDraft(version,notes)));
 bind('developer-publish',(version,reviewed)=>exclusive(()=>developerPublish(version,reviewed)));
 bind('app-update',()=>exclusive(async()=>{if(!app.isPackaged)return {message:'Самообновление доступно в установленном EXE'};await autoUpdater.checkForUpdates();return {message:'Проверка обновления лаунчера выполнена.'};}));
 autoUpdater.autoDownload=true;autoUpdater.autoInstallOnAppQuit=false;
 autoUpdater.on('error',e=>progress('Обновление лаунчера: '+e.message));
 autoUpdater.on('download-progress',p=>progress('Лаунчер: '+Math.floor(p.percent)+'%'));
 autoUpdater.on('update-downloaded',async()=>{const r=await dialog.showMessageBox(win,{type:'info',buttons:['Перезапустить','Позже'],cancelId:1,message:'Обновление лаунчера загружено.'});if(r.response===0&&!busy)autoUpdater.quitAndInstall();});
 await win.loadFile('index.html');
 packPoll=setInterval(()=>pollPack(),5*60*1000);
 if(app.isPackaged)autoUpdater.checkForUpdates().catch(e=>progress('Обновление лаунчера: '+e.message));
}).catch(e=>{dialog.showErrorBox('KokkLauncher',e.message);app.quit()});
app.on('before-quit',()=>{practiceWatch?.abort();if(packPoll)clearInterval(packPoll);});
app.on('window-all-closed',()=>app.quit());
