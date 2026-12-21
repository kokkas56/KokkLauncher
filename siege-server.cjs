'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const pack=require('./pack.cjs'),sessions=require('./private-session.cjs');
const {toggleMetaMod}=require('./game-mode.cjs');
const packHash='e1a8f1ce24e670031637e6fe5ac794e6d80806a05f9939c5eecbbcd1744dad13';
const pluginHashes={
 'KokkBridge.dll':'22002933dd051f76a0ed898e45241b909cd1c10302668c372c5f5392034657d6',
 'KokkBridge.deps.json':'1c8eb3cc9bf6f37a5d6b019e1effdad92560470e32ca08c7776e3e162f99f2f5'
};
const plugin='addons/counterstrikesharp/plugins/KokkBridge';
const port=27016;
const roles=new Set(['build','defense','zombie']);
function validate(role,network,bind){
 if(!roles.has(role)||typeof bind!=='boolean'||!['solo','lan','internet'].includes(network))throw Error('Неизвестный режим Осады');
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
async function clone(root,target,progress){
 let count=0;
 async function copy(dir){
  await plain(path.join(target,dir));
  for(const entry of await fs.readdir(path.join(root,dir),{withFileTypes:true})){
   const rel=path.join(dir,entry.name);
   if(entry.isSymbolicLink()||skip(rel))continue;
   if(entry.isDirectory()){await copy(rel);continue}
   if(!entry.isFile())continue;
   const source=path.join(root,rel),dest=path.join(target,rel);
   const from=await fs.lstat(source),to=await stat(dest);
   if(to?.isSymbolicLink())throw Error('Обнаружена ссылка в серверной копии');
   if(++count%500===0)progress('Подготовка сервера · '+count+' файлов');
   const vpk=/\.vpk$/i.test(rel);
   if(to&&to.size===from.size&&Math.abs(to.mtimeMs-from.mtimeMs)<1&&(!vpk||from.ino===to.ino))continue;
   const tmp=dest+'.tmp-'+crypto.randomUUID();
   try{
    if(vpk){
     try{await fs.link(source,tmp)}
     catch{throw Error('Нужны жёсткие ссылки на том же диске. Проверь NTFS и права записи рядом с CS2.')}
    }else{
     await fs.copyFile(source,tmp,fs.constants.COPYFILE_EXCL);
     await fs.utimes(tmp,from.atime,from.mtime);
    }
    await fs.rename(tmp,dest);
   }finally{await fs.rm(tmp,{force:true}).catch(()=>{})}
  }
 }
 await copy('');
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
 const join=(bind?'bind b css_kokk_construct\r\n':'')+connect.replace('; ','\r\n')+'\r\n';
 return {config,args,join,connect};
}
async function prepare(game,resources,network,pass,bind,progress){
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
 await clone(root,target,progress);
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
 const clean=()=>Promise.all([request,cfg,marker,lan,net,joinFile].map(f=>fs.rm(f,{force:true})));
 await clean();
 try{
  if(await stat(log))await fs.rename(log,log+'.previous');
  await pack.atomicWrite(cfg,params.config);
  await pack.atomicWrite(marker,'launcher-041');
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
