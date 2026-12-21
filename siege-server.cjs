'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const keys=require('./siege-keys.cjs');
const pack=require('./pack.cjs'),sessions=require('./private-session.cjs');
const {toggleMetaMod}=require('./game-mode.cjs');
const packHash='e1a8f1ce24e670031637e6fe5ac794e6d80806a05f9939c5eecbbcd1744dad13';
const pluginHashes={
 'KokkBridge.dll':'092f43bdd189ce73ab36cbb4c670f4653cc49891ffd7045f0f42e8b40e4a9fa1',
 'KokkBridge.deps.json':'9055ab3ad220ae2bed6187dec01abdd481302f059e38a92a5636ed190132d0ad'
};
const plugin='addons/counterstrikesharp/plugins/KokkBridge';
const port=27016;
const roles=new Set(['build','defense','zombie']);
function validate(role,network,bind){
 if(!roles.has(role)||!['solo','lan','internet'].includes(network))throw Error('Неизвестный режим Осады');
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
function skip(rel){
 const s=rel.replaceAll('\\','/').toLowerCase();
 if(s.startsWith('csgo/cfg/'))return !/^csgo\/cfg\/(?:gamemode_[a-z0-9_]+|config_default|game|settings|default|valve|server_default|gamemode|gamemodes|network|skill|listenserver_default)\.(?:cfg|txt|vdf)$/.test(s);
 return /^(csgo\/(addons[^/]*|logs|download|kokk_tools|cfg_backup|replays|maps\/workshop|gameinfo\.gi)|csgo_(community_)?addons)(\/|$)/.test(s)||/\.(log|dem|dmp)$/.test(s);
}
async function clone(root,target,progress,options={}){
 const io=options.io||(process.versions.electron?require('original-fs').promises:fs)||fs;
 let count=0;
 const queue=[];
 const gib=n=>(n/1073741824).toFixed(2)+' ГБ';
 const temp=dest=>path.join(path.dirname(dest),'.k-'+crypto.randomBytes(8).toString('hex'));
 function describe(error){return error.code||error.message||'ошибка'}
 async function stage(dir){
  await plain(path.join(target,dir));
  for(const entry of await fs.readdir(path.join(root,dir),{withFileTypes:true})){
   const rel=path.join(dir,entry.name);
   if(entry.isSymbolicLink()||skip(rel))continue;
   if(entry.isDirectory()){await stage(rel);continue}
   if(!entry.isFile())continue;
   const source=path.join(root,rel),dest=path.join(target,rel);
   const from=await fs.lstat(source),to=await stat(dest),vpk=/\.vpk$/i.test(rel);
   if(!from.isFile())continue;
   if(to?.isSymbolicLink()){
    if(vpk&&path.resolve(await fs.readlink(dest))===source)continue;
    throw Error('Посторонняя ссылка в серверной копии · '+rel);
   }
   if(to&&!to.isFile())throw Error('Путь сервера занят · '+rel);
   if(++count%500===0)progress('Проверено файлов · '+count);
   if(to&&to.size===from.size&&Math.abs(to.mtimeMs-from.mtimeMs)<1&&
      (!vpk||from.dev===to.dev&&from.ino===to.ino||to.nlink===1))continue;
   if(!vpk){queue.push({source,dest,rel,from});continue}
   const tmp=temp(dest);
   try{
    try{await io.link(source,tmp)}
    catch(hard){
     if(hard.code==='EEXIST')throw hard;
     try{await io.symlink(source,tmp,'file')}
     catch(soft){
      if(soft.code==='EEXIST')throw soft;
      queue.push({source,dest,rel,from,reason:describe(hard)+' / '+describe(soft)});continue;
     }
    }
    await fs.rename(tmp,dest);
   }catch(e){throw Error('Установка '+rel+' · '+describe(e))}
   finally{await fs.rm(tmp,{force:true}).catch(()=>{})}
  }
 }
 await stage('');
 const total=queue.reduce((n,f)=>n+f.from.size,0);
 const fallback=queue.filter(f=>f.reason);
 const extra=fallback.reduce((n,f)=>n+f.from.size,0);
 const disk=await io.statfs(target);
 const free=disk.bavail*disk.bsize;
 const first=fallback[0];
 const detail=first?' · '+first.rel+' ('+first.reason+')':'';
 if(total+512*1024*1024>free)throw Error('Для сервера требуется '+gib(total+512*1024*1024)+', свободно '+gib(free)+detail);
 if(extra>=1024**3&&(!options.approveCopy||!await options.approveCopy({size:gib(extra),free:gib(free),count:fallback.length,detail})))
  throw Error('Копирование отменено. Установленные файлы сохранятся для следующего запуска.');
 let copied=0,last=-1;
 for(const {source,dest,rel,from,reason} of queue){
  const tmp=temp(dest);
  try{
   const pct=Math.floor(copied*100/Math.max(1,total));
   if(pct!==last){last=pct;progress((extra?'Копирование файлов сервера':'Подготовка сервера')+' · '+pct+'% · '+gib(total))}
   await io.copyFile(source,tmp,fs.constants.COPYFILE_EXCL|fs.constants.COPYFILE_FICLONE);
   const after=await fs.lstat(source);
   if(after.size!==from.size||after.mtimeMs!==from.mtimeMs||(await fs.stat(tmp)).size!==from.size)throw Error('CS2 обновляется. Повтори после завершения загрузки в Steam.');
   await fs.utimes(tmp,from.atime,from.mtime);
   await fs.rename(tmp,dest);
   copied+=from.size;
  }catch(e){throw Error('Не удалось скопировать '+rel+' · '+describe(e)+(reason?' · ссылки '+reason:''))}
  finally{await fs.rm(tmp,{force:true}).catch(()=>{})}
 }
 return {copied,fallback:fallback.length};
}
async function deploy(csgo,resources,progress){
 await verify(resources);
 const temp=await fs.mkdtemp(path.join(csgo,'.stage-'));
 try{
  progress('Проверка и установка «Осады» 3.1…');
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
  for(const [name,sha] of Object.entries(pluginHashes))
   if(await pack.fileHash(path.join(csgo,plugin,name))!==sha)throw Error('Ошибка установки '+name);
 }finally{await fs.rm(temp,{recursive:true,force:true})}
}
function parameters(network,pass,bind){
 validate('build',network,bind);
 const connect=sessions.invite('127.0.0.1',pass,port);
 const config=['sv_password '+pass,'sv_lan '+(network==='internet'?0:1),'hostname "Kokk Siege | Private"','sv_hibernate_when_empty 0','sv_cheats 1','mp_bot_ai_bt ""','mp_autoteambalance 0','mp_limitteams 0','bot_quota 0','mp_warmuptime 3600'].join('\r\n')+'\r\n';
 const args=['-dedicated','-console','-insecure','-port',String(port),...(network==='solo'?['-ip','127.0.0.1']:[]),'-maxplayers_override','32','+game_type','0','+game_mode','1','+exec','server.cfg','+map','de_dust2'];
 const join=keys.cfg(bind)+connect.replace('; ','\r\n')+'\r\n';
 return {config,args,join,connect};
}
async function prepare(game,resources,network,pass,bind,progress,approveCopy){
 const root=path.dirname(game),base=path.join(path.dirname(root),'KokkSiegeHost');
 if(path.basename(game).toLowerCase()!=='csgo'||path.basename(root).toLowerCase()!=='game'||/kokk(siegehost|privateserver_310)/i.test(root))throw Error('Выбери папку обычной CS2');
 const stamp=path.join(base,'.launcher-owner');
 if(await stat(base)){
  await plain(base,false);
  if((await stat(stamp))?.isSymbolicLink()||await fs.readFile(stamp,'utf8').catch(()=>'')!==root)throw Error('Папка KokkSiegeHost занята. Чужие файлы не изменены.');
 }else{await fs.mkdir(base);await fs.writeFile(stamp,root,{flag:'wx'})}
 const target=path.join(base,'game'),csgo=path.join(target,'csgo');
 const info=toggleMetaMod(await fs.readFile(path.join(game,'gameinfo.gi'),'utf8'),true);
 await plain(path.join(game,'cfg'),false);
 progress('Подготавливаю отдельный сервер Dust II…');
 await clone(root,target,progress,{approveCopy});
 await plain(path.join(csgo,'cfg'));
 await pack.atomicWrite(path.join(csgo,'gameinfo.gi'),info);
 await pack.atomicWrite(path.join(base,'steam_appid.txt'),'730');
 await deploy(csgo,resources,progress);
 const dir=path.join(csgo,plugin),log=path.join(dir,'kokk_runtime.log');
 const request=path.join(dir,'kokk_request.txt');
 const cfg=path.join(csgo,'cfg/server.cfg'),marker=path.join(dir,'kokk_launcher_session.txt');
 const lan=path.join(dir,'kokk_private_lan.txt'),net=path.join(dir,'kokk_private_internet.txt');
 const name='kokk_join_'+crypto.randomBytes(12).toString('hex')+'.cfg';
 const joinFile=path.join(game,'cfg',name);
 const params=parameters(network,pass,bind);
 const keyFile=path.join(dir,'kokk_build_key.txt');
 const clean=()=>Promise.all([request,cfg,marker,lan,net,joinFile,keyFile].map(f=>fs.rm(f,{force:true})));
 await clean();
 try{
  if(await stat(log))await fs.rename(log,log+'.previous');
  await pack.atomicWrite(cfg,params.config);
  await pack.atomicWrite(marker,'launcher-042');
  await pack.atomicWrite(keyFile,bind.build);
  if(network==='internet')await pack.atomicWrite(net,sessions.internetMarker(pass));
  else await pack.atomicWrite(lan,'private-lan-v1');
  return {...params,dir,log,base,exe:path.join(target,'bin/win64/cs2.exe'),joinFile,clean,
   clientArgs:['-applaunch','730','-insecure','+exec',name],
   command:async role=>{
    if(!roles.has(role)&&role!=='exit')throw Error('Недопустимая команда');
    if(role!=='exit'&&await stat(request))throw Error('Подожди ответа сервера');
    await pack.atomicWrite(request,'host-'+role);
   }};
 }catch(e){await clean();throw e}
}
function heartbeat(line){
 const m=line.match(/^\S+ HOST40 phase=(\w+) map=de_dust2 private=1 players=(\d+) local=([01]) nav=([01]) gate=1 director=([01])\s*$/);
 if(!m)return null;
 return {phase:m[1],players:Number(m[2]),local:m[3]==='1',nav:m[4]==='1',director:m[5]==='1'};
}
module.exports={packHash,port,parameters,validate,verify,clone,skip,prepare,heartbeat};
