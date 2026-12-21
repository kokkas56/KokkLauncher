'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const exec=require('node:util').promisify(require('node:child_process').execFile);
const AdmZip=require('adm-zip');
const pack=require('./pack.cjs');
const kit='kokk_siege_0425',sha='f63df2026ff3da3254ddf7510f7723575123088d88a90b36227b42c87a85d322';
const models=['wood','metal','stakes','embrasure','ammo','light','sandbags','deck','stairs','door','ladder','narrow','low','leaf','mine','turret','mortar'];
const status={
 custom:'Модели построек',shared:'Сетевая игра · стандартные модели',missing:'Стандартные модели · нет Resource Compiler',failed:'Стандартные модели · ошибка сборки'
};
async function stat(f){try{return await fs.lstat(f)}catch(e){if(e.code==='ENOENT')return null;throw e}}
async function directory(dir,create=true){
 if(create)await fs.mkdir(dir).catch(e=>{if(e.code!=='EEXIST')throw e});
 const st=await stat(dir);
 if(!st?.isDirectory()||st.isSymbolicLink())throw Error('Не удалось проверить каталог моделей');
}
function paths(p){
 return {live:path.join(p.game,'models',kit),cache:path.join(p.base,kit),
  src:path.join(p.work,'content','csgo','models',kit),bin:path.join(path.dirname(p.exe),'resourcecompiler.exe')};
}
async function owned(dir){
 const marker=path.join(dir,'.kokk-0425');
 return (await stat(dir))?.isDirectory()&&(await stat(marker))?.isFile()&&await fs.readFile(marker,'utf8')===sha;
}
async function hasResources(dir){
 for(const f of [...models.map(n=>n+'.vmdl_c'),'siege.vmat_c']){
  const file=path.join(dir,f),st=await stat(file);
  if(!st?.isFile()||st.size<64||st.size>16777216)return false;
  const bytes=await fs.readFile(file);
  if(!bytes.includes(Buffer.from('DATA')))return false;
 }
 for(const f of await fs.readdir(dir))if(f.endsWith('.vtex_c')){
  const st=await stat(path.join(dir,f));if(st?.isFile()&&st.size>64)return true;
 }
 return false;
}
async function park(p){
 const {live,cache}=paths(p);
 if(!(await stat(path.dirname(live)))?.isDirectory()||!await owned(live)||await stat(cache))return;
 await fs.rename(live,cache);
}
async function prepareModels(p,network,progress,run=exec){
 if(!['local','solo'].includes(network))return 'shared';
 const {live,cache,src,bin}=paths(p);
 const note=path.join(p.base,'model-build.log');
 try{
  const cached=await owned(cache);
  if(!cached&&!(await stat(bin))?.isFile())return 'missing';
  await directory(path.dirname(live));
  if(await stat(live))throw Error('Каталог моделей занят');
  if(cached){
   await fs.rename(cache,live);
   if(await hasResources(live))return 'custom';
  }else{
   if(await stat(cache))throw Error('Каталог кэша занят');
   await directory(live);
   await fs.writeFile(path.join(live,'.kokk-0425'),sha,{flag:'wx'});
  }
  if(!(await stat(bin))?.isFile())return 'missing';
  const zip=path.join(__dirname,'server','fort-kit.zip');
  if(await pack.fileHash(zip)!==sha)throw Error('Контрольная сумма пакета моделей');
  let base=p.work;
  for(const name of ['content','csgo','models']){base=path.join(base,name);await directory(base)}
  if(!await stat(src)){
   await directory(src);
   await fs.writeFile(path.join(src,'.kokk-0425'),sha,{flag:'wx'});
  }
  if(!await owned(src))throw Error('Чужая папка исходников');
  for(const entry of new AdmZip(await fs.readFile(zip)).getEntries()){
   if(!/^[a-z0-9_]+\.(fbx|vmdl|vmat|png)$/.test(entry.entryName))throw Error('Имя ресурса');
   const target=path.join(src,entry.entryName),bytes=entry.getData(),st=await stat(target);
   if(st){if(!st.isFile()||!(await fs.readFile(target)).equals(bytes))throw Error('Изменённый исходник '+entry.entryName)}
   else await fs.writeFile(target,bytes,{flag:'wx'});
  }
  await pack.atomicWrite(note,'Kokk · 0.4.25\n');
  for(const [i,name] of ['siege.vmat',...models.map(n=>n+'.vmdl')].entries()){
   progress('Собираю модели построек · '+(i+1)+'/'+(models.length+1));
   const args=['-game',p.game,'-i',path.join(src,name)];
   const result=await run(bin,args,{cwd:path.dirname(bin),windowsHide:true,timeout:45000,maxBuffer:4*1024*1024});
   await fs.appendFile(note,(name+'\n'+result.stdout+'\n'+result.stderr+'\n').slice(-16384));
   if(!(await stat(path.join(live,name+'_c')))?.isFile())throw Error('Компилятор не создал '+name);
  }
  if(!await hasResources(live))throw Error('Не все ресурсы собраны');
  return 'custom';
 }catch(e){
  await pack.atomicWrite(path.join(p.base,'model-error.log'),[e.message,e.stdout,e.stderr].join('\n').slice(-16384)).catch(()=>{});
  return 'failed';
 }
}
module.exports={prepareModels,park,status,models,paths,hasResources};
