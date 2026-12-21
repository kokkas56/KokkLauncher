'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const kit=require("./fort-models.cjs");
const keys=require('./siege-keys.cjs');
const pack=require('./pack.cjs'),sessions=require('./private-session.cjs');
const {toggleMetaMod}=require('./game-mode.cjs');
const packHash='e1a8f1ce24e670031637e6fe5ac794e6d80806a05f9939c5eecbbcd1744dad13';
const pluginHashes={
 'KokkBridge.dll':'42807271040493d35d956e203621bebcc3eadcd2e0b85dd749628dc8e319c2f6',
 'KokkBridge.deps.json':'b27310649c8b0ff564c98635372c7235521627e2d2598204ffa3016e0816397d'
};
const plugin='addons/counterstrikesharp/plugins/KokkBridge';
const port=27016;
const roles=new Set(['fenix','build','defense','zombie']);
function validate(role,network,bind){
 if(!roles.has(role)||!['solo','local','lan','internet'].includes(network))throw Error('Неизвестный режим Осады');
 keys.validate(bind);
}
async function verify(resources){
 if(await pack.fileHash(path.join(resources,'siege.zip'))!==packHash)throw Error('Повреждён пакет сервера');
 for(const [name,sha] of Object.entries(pluginHashes))
  if(await pack.fileHash(path.join(__dirname,'server',name))!==sha)throw Error('Повреждён плагин Осады');
}
async function plain(dir,create=true){
 if(create)try{await fs.mkdir(dir)}catch(e){if(e.code!=='EEXIST')throw e}
 const st=await fs.lstat(dir);
 if(st.isSymbolicLink()||!st.isDirectory())throw Error('Небезопасный путь сервера: '+dir);
}
async function stat(name){
 try{return await fs.lstat(name)}catch(e){if(e.code!=='ENOENT')throw e;return null}
}
// The 0.4.0 bootstrap contains the native CSS 1.0.381 runtime but no configs.
// CSS stops before starting .NET if both core files are absent. Install these
// only into the isolated Siege cache, before swapping the player's addons.
// Keep the packaged gamedata from the same verified release during launch.
const coreDefaults={
 PublicChatTrigger:['!'],SilentChatTrigger:['/'],FollowCS2ServerGuidelines:true,
 PluginAutoLoadEnabled:true,PluginHotReloadEnabled:false,PluginResolveNugetPackages:false,
 ServerLanguage:'en',AutoUpdateEnabled:false,MaximumFrameTasksExecutedPerTick:1024
};
async function ensureCore(base){
 let dir=base;
 for(const part of ['addons','counterstrikesharp','configs']){
  dir=path.join(dir,part);await plain(dir);
 }
 await plain(path.join(dir,'plugins'));
 const bytes=JSON.stringify(coreDefaults,null,2)+'\n';
 for(const name of ['core.example.json','core.json']){
  const file=path.join(dir,name),existing=await stat(file);
  if(!existing)await pack.atomicWrite(file,bytes);
  else if(!existing.isFile()||existing.size>256*1024)throw Error('Проверь файл '+name+' в KokkSiegeRuntime.');
 }
 const file=path.join(dir,'core.json');
 let cfg;
 try{cfg=JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''))}catch{throw Error('Ошибка чтения core.json в KokkSiegeRuntime. Файл сохранён без изменений.')}
 if(!cfg||typeof cfg!=='object'||Array.isArray(cfg))throw Error('Проверь формат core.json в KokkSiegeRuntime.');
 for(const [key,value] of Object.entries(coreDefaults)){
  if(!Object.hasOwn(cfg,key))continue;
  const valid=Array.isArray(value)?Array.isArray(cfg[key])&&cfg[key].every(x=>typeof x==='string'):typeof cfg[key]===typeof value;
  if(!valid)throw Error('Проверь параметр '+key+' в KokkSiegeRuntime, core.json.');
 }
 if(cfg.PluginAutoLoadEnabled===false)throw Error('В KokkSiegeRuntime, core.json отключена автоматическая загрузка плагинов.');
}
async function deploy(csgo,resources,progress){
 await verify(resources);
 const temp=await fs.mkdtemp(path.join(csgo,'.stage-'));
 try{
  progress('Проверка модулей KokkBridge…');
  const records=await pack.unpack(path.join(resources,'siege.zip'),temp);
  const config='addons/BotController/config.json';
  const options=JSON.parse(await fs.readFile(path.join(temp,config),'utf8'));
  options.commands.require_permissions=true;
  const dirs=new Set();
  for(const {rel} of records){
   if(!rel.startsWith('addons/')||rel===plugin+'/KokkBridge.pdb')continue;
   let dir=csgo;
   for(const name of rel.split('/').slice(0,-1)){
    dir=path.join(dir,name);
    if(!dirs.has(dir)){await plain(dir);dirs.add(dir)}
   }
   const name=path.basename(rel);
   const content=rel===config?Buffer.from(JSON.stringify(options,null,2)):
    rel===plugin+'/'+name&&Object.hasOwn(pluginHashes,name)?await fs.readFile(path.join(__dirname,'server',name)):await fs.readFile(path.join(temp,rel));
   await pack.atomicWrite(path.join(csgo,rel),content);
  }
  await ensureCore(csgo);
  for(const [name,sha] of Object.entries(pluginHashes))
   if(await pack.fileHash(path.join(csgo,plugin,name))!==sha)throw Error('Ошибка установки '+name);
 }finally{await fs.rm(temp,{recursive:true,force:true})}
}
function paths(game){
 const root=path.dirname(game);
 if(path.basename(game).toLowerCase()!=='csgo'||path.basename(root).toLowerCase()!=='game'||/kokk(siegehost|privateserver_310)/i.test(root))throw Error('Выбери папку обычной CS2');
 const base=path.join(path.dirname(root),'KokkSiegeRuntime');
 return {base,exe:path.join(root,'bin','win64','cs2.exe'),work:path.dirname(root),game,
  live:path.join(game,'addons'),cache:path.join(base,'addons'),held:path.join(base,'saved-addons'),
  info:path.join(game,'gameinfo.gi'),journal:path.join(base,'restore.json'),stamp:path.join(base,'.owner'),
  logs:path.join(base,'addons/counterstrikesharp/plugins/KokkBridge')};
}
async function owner(p,create){
 if(!await stat(p.base)){
  if(!create)return false;
  await fs.mkdir(p.base);
  await fs.writeFile(p.stamp,p.game,{flag:'wx'});
 }
 await plain(p.base,false);
 if(!(await stat(p.stamp))?.isFile()||await fs.readFile(p.stamp,'utf8')!==p.game)throw Error('Занята папка KokkSiegeRuntime. Файлы не изменены.');
 return true;
}
async function restoreInfo(p,original){
 const before=Buffer.from(original,'base64');
 if(!(await stat(p.info))?.isFile())throw Error('Проверь gameinfo.gi. Резервная копия сохранена.');
 const now=await fs.readFile(p.info);
 if(now.equals(before))return;
 const patched=Buffer.from(toggleMetaMod(before.toString('utf8'),true));
 if(now.equals(patched))await pack.atomicWrite(p.info,before);
 else if(await pack.metamodStatus(p.game)!=='inactive')throw Error('gameinfo.gi изменён извне. Исходная копия сохранена в KokkSiegeRuntime.');
 // Steam may have updated the unmodified game. Never overwrite its new version.
}
function transient(p,id){
 return ['host','join'].map(kind=>path.join(p.game,'cfg','kokk_'+kind+'_'+id+'.cfg'));
}
async function recover(game){
 if(!game)return;
 const p=paths(game);
 if(!await owner(p,false))return;
 if(!await stat(p.journal)){await kit.park(p);return}
 const file=await fs.lstat(p.journal);
 if(!file.isFile()||file.size>4000000)throw Error('Проверь файл восстановления Осады.');
 const j=JSON.parse(await fs.readFile(p.journal,'utf8'));
 if(!/^[a-f0-9]{32}$/.test(j.id)||typeof j.original!=='string'||typeof j.hadAddons!=='boolean')throw Error('Проверь файл восстановления Осады.');
 await restoreInfo(p,j.original);
 await kit.park(p).catch(()=>{});
 await plain(path.join(game,'cfg'),false);
 for(const f of transient(p,j.id))await fs.rm(f,{force:true});
 if(await stat(p.live)){
  await plain(p.live,false);
  const marker=path.join(p.live,'.kokk-instance');
  if((await stat(marker))?.isFile()&&await fs.readFile(marker,'utf8')===j.id){
   if(await stat(p.cache))throw Error('Папка модулей занята. Резервная копия сохранена.');
   await fs.rename(p.live,p.cache);
  }
 }
 if(await stat(p.held)){
  await plain(p.held,false);
  if(await stat(p.live))throw Error('Появилась другая папка addons. Старая сохранена в KokkSiegeRuntime/saved-addons.');
  await fs.rename(p.held,p.live);
 }
 if(j.hadAddons&&!await stat(p.live))throw Error('Не найдена исходная папка addons. Проверь KokkSiegeRuntime.');
 if(!j.hadAddons&&await stat(p.live))throw Error('Не удалось определить владельца addons. Чужие файлы не изменены.');
 await fs.rm(p.journal);
}
async function mount(game,resources,progress,install=deploy,assertIdle=async()=>{}){
 const p=paths(game);
 await owner(p,true);await recover(game);
 if(await stat(p.held))throw Error('Сначала проверь KokkSiegeRuntime/saved-addons.');
 await plain(path.join(game,'cfg'),false);
 if(!(await stat(p.exe))?.isFile()||!(await stat(p.info))?.isFile())throw Error('Выбери установленную CS2.');
 if(await stat(p.live))await plain(p.live,false);
 const original=await fs.readFile(p.info);
 if(original.length>2000000||!Buffer.from(original.toString()).equals(original)||await pack.metamodStatus(game)!=='inactive')throw Error('Для запуска нужна обычная CS2 с отключённым MetaMod.');
 const modified=toggleMetaMod(original.toString(),true);
 const id=crypto.randomBytes(16).toString('hex');
 if(await stat(p.cache))await plain(p.cache,false);
 await install(p.base,resources,progress);
 await plain(p.cache,false);
 await pack.atomicWrite(path.join(p.cache,'.kokk-instance'),id);
 await assertIdle();
 const j={id,hadAddons:!!await stat(p.live),original:original.toString('base64')};
 if(!(await fs.readFile(p.info)).equals(original))throw Error('CS2 обновляется. Повтори запуск после обновления.');
 await pack.atomicWrite(p.journal,JSON.stringify(j));
 try{
  if(j.hadAddons)await fs.rename(p.live,p.held);
  await fs.rename(p.cache,p.live);
  await pack.atomicWrite(p.info,modified);
  return {...p,id,restore:()=>restoreInfo(p,j.original),unmount:()=>recover(game)};
 }catch(e){await recover(game);throw e}
}
function visit(address,password,layout){
 const parts=typeof address==='string'&&address.trim().match(/^([\d.]+)(?::(\d{1,5}))?$/);
 if(!parts)throw Error('Укажи IPv4 и порт сервера.');
 const target=sessions.endpoint(parts[1],parts[2]?Number(parts[2]):27015);
 if(typeof password!=='string'||password.length>64||/[^a-zA-Z0-9._!@#%+=-]/.test(password))throw Error('Допустимы латинские буквы, цифры и . _ ! @ # % + = - (до 64 знаков).');
 return keys.cfg(keys.validate(layout))+'password "'+password+'"\r\nconnect '+target+'\r\n';
}
function parameters(network,pass,bind,host='kokk_host.cfg',join='kokk_join.cfg'){
 validate('build',network,bind);
 const solo=network==='solo',local=network==='local';
 const connect=sessions.invite('127.0.0.1',pass,port);
 const config=solo?'echo KOKK_SOLO_CFG_044\r\nsv_lan 1\r\nsv_cheats 1\r\nmp_bot_ai_bt ""\r\n':['echo KOKK_HOST_CFG_045','sv_password '+pass,'sv_lan '+(network==='internet'?0:1),'hostname "Kokk Siege | Private"','sv_hibernate_when_empty 0','sv_cheats 1','mp_bot_ai_bt ""','mp_autoteambalance 0','mp_limitteams 0','bot_quota 0','mp_warmuptime 3600'].join('\r\n')+'\r\n';
 const mode=['-insecure','-maxplayers_override','32','+game_type','0','+game_mode','1'];
 const args=solo?[]:['-dedicated','-port',String(port),...(local?['-condebug','-ip','127.0.0.1']:[]),...mode,
  ...(local?['+ip','127.0.0.1','+sv_lan','1']:[]),'+sv_hibernate_when_empty','0','+servercfgfile',host,'+exec',host,'+map','de_dust2'];
 const clientArgs=solo?['-applaunch','730','-condebug','-ip','127.0.0.1',...mode,'+sv_lan','1','+sv_cheats','1','+map','de_dust2','+exec_async',host]:
  ['-applaunch','730','-insecure','+exec',join];
 return {solo,args,clientArgs,retry:solo?'map de_dust2; exec_async '+host:'',connect:solo?'':connect,config:config+(solo?keys.cfg(bind):''),join:solo?'':keys.cfg(bind)+connect.replace('; ','\r\n')+'\r\n'};
}
async function readFenix(game,resources,settings){
 const training=require('./training-presets.cjs');
 const source=path.join(game,'cfg','fenix_kokk.cfg'),info=await stat(source);
 if(info&&(!info.isFile()||info.size>2097152||!info.size))throw Error('Проверь fenix_kokk.cfg в папке cfg.');
 // One client-side async file. Nested exec_async can leave CS2 with just the
 // wrapper running and no aliases. The user's original file is never edited.
 let raw;
 if(info)raw=await fs.readFile(source,'utf8');
 else{
  const zip=path.join(resources,'siege.zip');
  if(await pack.fileHash(zip)!==packHash)throw Error('Повреждён пакет FENIX');
  const bundled=new (require('adm-zip'))(zip);
  raw=bundled.readAsText('payload/cfg/fenix_kokk.cfg');
 }
 if(!raw||raw.includes('\uFFFD')||raw.includes('\0'))throw Error('Проверь кодировку fenix_kokk.cfg');
 const commands=settings===null?raw.replace(/^\uFEFF/,''):training.render(raw,settings);
 return commands;
}
// The dedicated process receives only the private host configuration.
// FENIX is applied once, after the host joins, by the server plugin.
async function dedicatedFenix(game,resources,network,pass,bind,host,join,selection,ip=''){
 const maps=require('./map-catalog.cjs');
 const {map,workshopId=null,internalName=null,settings=null}=selection;
 const rules=await readFenix(game,resources,settings);
 const [type,mode]=maps.modeFor(map);
 const params=parameters(network,pass,bind,host,join);
 const args=params.args;
 args[args.indexOf('+game_type')+1]=type;
 args[args.indexOf('+game_mode')+1]=mode;
 args.splice(args.indexOf('+map'),2,...maps.launchArgs(map,workshopId,internalName,true));
 if(ip)args.splice(args.indexOf('-port'),0,'-ip',ip);
 const menu=['alias fenix_menu "showconsole;css_kokk_f6"','alias fenix_begin "css_kokk_f6 fenix_begin"','bind F6 fenix_menu',
  ...Array.from({length:10},(_,i)=>'alias '+i+' "css_kokk_f6 '+i+'"')].join('\r\n')+'\r\n';
 const target=network==='internet'&&ip?ip:'127.0.0.1';
 const connect=sessions.invite(target,pass,port);
 return {...params,fenix:true,selection,rules,connect,reload:'css_kokk_f6 reload',
  config:params.config.replace('mp_warmuptime 3600','mp_warmuptime 120'),
  join:keys.cfg(bind)+menu+connect.replace('; ','\r\n')+'\r\n'};
}
async function guestModels(game,progress){
 const p=paths(game);
 await owner(p,true);
 const result=await kit.prepareModels(p,'local',progress);
 if(result!=='custom'){
  await kit.park(p).catch(()=>{});
  throw Error('Модели Kokk не готовы. '+kit.status[result]+'. Попроси хоста выбрать «Стандартные модели» или проверь инструменты CS2.');
 }
 return ()=>kit.park(p);
}
// Start the training map in the player's CS2 process. No dedicated server or campaign bootstrap.
async function fenixParameters(game,resources,network,pass,bind,host,guard,selection){
 const maps=require('./map-catalog.cjs');
 sessions.mode(network);bind=keys.validate(bind);sessions.invite('127.0.0.1',pass,port);
 const shared=network!=='solo',lan=network!=='internet';
 const {map,workshopId=null,internalName=null,settings=null}=selection;
 const [type,mode]=maps.modeFor(map);
 const launch=maps.launchArgs(map,workshopId,internalName,shared);
 const retry=workshopId&&!shared?(launch[0]==='+host_workshop_map'?['+map_workshop',workshopId]:['+host_workshop_map',workshopId]):launch;
 const commands=await readFenix(game,resources,settings);
 const stem=host.replace(/\.cfg$/i,'');
 if(!/^[a-z0-9_]+$/i.test(stem))throw Error('Имя конфига FENIX');
 const menu=/^\s*alias\s+"?fenix_menu"?\s+/im.test(commands);
 const f6=menu?['bind F6 fenix_menu']:[''];
 const bindings=['buy','build','ghost'].filter(id=>bind[id]).map(id=>'bind '+bind[id].toLowerCase()+' '+(id==='buy'?'buymenu':id==='ghost'?'css_kokk_ghost':'css_kokk_construct'));
 // In a listen game both ends run in CS2. Arm the local client as well as the
 // server before +map, including when a previous server left a different password.
 const protect=(shared?'password "'+pass+'"\r\nsv_password "'+pass+'"\r\n':'')+'sv_lan '+Number(lan)+'\r\n';
 const config=protect+['echo KOKK_FENIX_412','sv_cheats 1','mp_bot_ai_bt ""',commands,...f6,...bindings,
    'echo KOKK_FENIX_END_412',...(menu?['echo KOKK_F6_BIND_412']:[]),''].join('\r\n');
 const args=['-applaunch','730','-condebug','-insecure','-maxplayers_override','32',
  ...(shared?['-port',String(port),'+exec',guard]:['-ip','127.0.0.1']),
  '+sv_lan',String(Number(lan)),'+game_type',type,'+game_mode',mode,'+sv_cheats','1',...launch,'+exec_async',stem];
 return {solo:true,fenix:true,selection,config,guard:shared?protect+'echo KOKK_GUARD_411\r\n':'',args:[],clientArgs:args,
   reload:'sv_cheats 1; exec_async '+stem,
   retry:(shared?'exec '+guard+'; ':'')+retry.join(' ').slice(1)+'; exec_async '+stem,join:'',connect:''};
}
async function prepare(game,resources,network,pass,bind,progress,assertIdle,selection=null,vpn='',localIp='',useKit=false){
 if(localIp&&(vpn||!selection||network!=='lan'||!sessions.adapters({selected:[{family:'IPv4',address:localIp}]}).local.includes(localIp)))throw Error('Проверь адрес локальной сети.');
 if(vpn&&(network!=='lan'||!sessions.isRadminIP(vpn)))throw Error('Проверь адаптер Radmin VPN.');
 validate('build',network,bind);
 sessions.invite('127.0.0.1',pass,port);
 const p=await mount(game,resources,progress,deploy,assertIdle);
 const [cfg,joinFile]=transient(p,p.id);
 let params;
 const dir=path.join(game,plugin),log=path.join(dir,'kokk_runtime.log');
 const request=path.join(dir,'kokk_request.txt'),marker=path.join(dir,'kokk_launcher_session.txt');
 const lan=path.join(dir,'kokk_private_lan.txt'),net=path.join(dir,'kokk_private_internet.txt');
 const keyFile=path.join(dir,'kokk_build_key.txt');
 const catalog=['enabled','ui','choice','tmp'].map(k=>path.join(dir,'kokk_catalog_'+k+'.txt'));
 const modelsFile=path.join(dir,'kokk_models.txt'),rulesFile=path.join(dir,'kokk_fenix_source.txt');
 const clear=()=>Promise.all([request,marker,lan,net,keyFile,modelsFile,rulesFile,...catalog].map(f=>fs.rm(f,{force:true})));
 const clean=async()=>{try{await clear()}finally{await p.unmount()}};
 try{
  // Radmin peers can live on different /24s. Use an authenticated match on the selected interface.
  const transport=vpn?'internet':network;
  const dedicatedMatch=!!selection&&network==='lan';
  params=dedicatedMatch?await dedicatedFenix(game,resources,transport,pass,bind,path.basename(cfg),path.basename(joinFile),selection,vpn||localIp):
   selection?await fenixParameters(game,resources,transport,pass,bind,path.basename(cfg),path.basename(joinFile),selection):parameters(transport,pass,bind,path.basename(cfg),path.basename(joinFile));
  if(vpn&&!selection){
   params.args.splice(params.args.indexOf('-port'),0,'-ip',vpn);
   params.connect=sessions.invite(vpn,pass,port);
   params.join=keys.cfg(bind)+params.connect.replace('; ','\r\n')+'\r\n';
  }
  await clear();
  if(dedicatedMatch){await pack.atomicWrite(rulesFile,params.rules);delete params.rules}
  if(params.guard)await fs.writeFile(joinFile,params.guard,{flag:'wx'});
  if(await stat(log))await fs.rename(log,log+'.previous');
  await fs.writeFile(cfg,params.config,{flag:'wx'});
  await pack.atomicWrite(marker,dedicatedMatch?'launcher-fenix-420':params.fenix?'launcher-fenix-410':params.solo?'launcher-solo-043':'launcher-host-043');
  await pack.atomicWrite(keyFile,bind.build);
  await pack.atomicWrite(catalog[0],'1');
  const modelMode=await kit.prepareModels(p,network==='lan'&&useKit?'local':network,progress);
  if(network==='lan'&&useKit&&modelMode!=='custom')
   throw Error(kit.status[modelMode]+'. Выбери «Стандартные модели» при повторном запуске или проверь инструменты CS2.');
  if(modelMode==='custom')await pack.atomicWrite(modelsFile,'fort0413');
  progress(kit.status[modelMode]);
  if(network==='internet')await pack.atomicWrite(net,sessions.internetMarker(pass));
  if(vpn)await pack.atomicWrite(net,sessions.radminMarker(pass,vpn));
  else if(network==='lan'||network==='local')await pack.atomicWrite(lan,'private-lan-v1');
  return {...params,modelMode,dir,log,base:p.work,exe:p.exe,joinFile,logs:p.logs,clean,
   ready:p.restore,
   command:async role=>{
    if(role!=='exit'&&((role==='fenix')!==!!params.fenix||!roles.has(role)))throw Error('Недопустимая команда');
    if(role!=='exit'&&await stat(request))throw Error('Подожди ответа сервера');
    await pack.atomicWrite(request,'host-'+role);
   }};
 }catch(e){await clean();throw e}
}
function heartbeat(line,selection=null){
 const m=line.match(/^\S+ HOST40 phase=(\w+) map=(\S+) private=1 players=(\d+) local=([01]) nav=([01]) gate=1 director=([01])\s*$/);
 if(!m)return null;
 const raw=m[2].replaceAll('\\','/').toLowerCase();
 const item=selection?.workshopId;
 const name=item?raw.replace(/^maps\//,'').replace(/\.(?:vmap_c|vmap|vpk)$/,''):raw;
 const night=selection?.map==='de_dust2_night'&&item==='3447707473';
 if(item&&name.startsWith('workshop/')){
  const path=name.match(/^workshop\/(\d{5,20})(?:\/(?:maps\/)?([a-z0-9_][a-z0-9_-]{0,127}))?$/);
  if(!path||path[1]!==item)return null;
 }else if(night&&name==='de_dust2'||name!==(selection?.map||'de_dust2')&&name!==selection?.internalName&&!(night&&name==='de_dust2_n'))return null;
 return {phase:m[1],players:Number(m[3]),local:m[4]==='1',nav:m[5]==='1',director:m[6]==='1'};
}
module.exports={dedicatedFenix,guestModels,fenixParameters,ensureCore,visit,packHash,port,parameters,validate,verify,mount,recover,prepare,heartbeat};
