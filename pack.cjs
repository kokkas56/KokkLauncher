const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const {createReadStream}=require('node:fs');
const {Readable,Transform}=require('node:stream');
const {pipeline}=require('node:stream/promises');
const AdmZip=require('adm-zip');
const ROOT='https://github.com/kokkas56/KokkFenix-pack/releases/download/';
const LIMIT=1024*1024*1024;
const headers={'User-Agent':'KokkLauncher/0.1.0',Accept:'application/vnd.github+json'};
function hash(data){return crypto.createHash('sha256').update(data).digest('hex')}
async function fileHash(file){const h=crypto.createHash('sha256');for await(const chunk of createReadStream(file))h.update(chunk);return h.digest('hex')}
async function latest(){
 const res=await fetch('https://api.github.com/repos/kokkas56/KokkFenix-pack/releases/latest',{headers,signal:AbortSignal.timeout(30000)});
 if(res.status===404)return null;
 if(!res.ok)throw Error('GitHub: HTTP '+res.status);
 const r=await res.json();
 if(r.draft||r.prerelease||typeof r.tag_name!=='string'||!/^pack-[A-Za-z0-9.-]+$/.test(r.tag_name))throw Error('Некорректный тег стабильного релиза');
 const a=r.assets.filter(x=>x.name==='Kokk_Fenix_Windows.zip'&&x.state==='uploaded');
 if(a.length!==1)throw Error('В релизе нет пакета Kokk_Fenix_Windows.zip');
 const x=a[0];if(!/^sha256:[a-f0-9]{64}$/i.test(x.digest||'')||!Number.isSafeInteger(x.size)||x.size<1||x.size>LIMIT||x.browser_download_url!==ROOT+r.tag_name+'/Kokk_Fenix_Windows.zip')throw Error('Некорректные данные пакета');
 return {tag:r.tag_name,notes:String(r.body||'').slice(0,1800),url:x.browser_download_url,size:x.size,sha:x.digest.slice(7).toLowerCase()};
}
function safePath(input){
 if(typeof input!=='string'||input.length>250)throw Error('Недопустимый путь');
 const p=input.replace(/\\/g,'/');const parts=p.split('/');
 if(parts.some(s=>!s||s==='.'||s==='..'||/[<>:"|?*\x00-\x1f]/.test(s)||/[. ]$/.test(s)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)))throw Error('Недопустимый путь: '+p);
 if(!/^(addons\/(?:metamod(?:\/|$)|counterstrikesharp(?:\/|$)|BotController(?:\/|$)|[^/]+\.vdf$)|cfg\/(?:fenix_[^/]+|kokk_smart_bots)\.cfg$)/i.test(p))throw Error('Файл вне разрешённых путей: '+p);
 return p;
}
async function download(release,file,progress){
 const res=await fetch(release.url,{headers:{'User-Agent':'KokkLauncher/0.1.0'},signal:AbortSignal.timeout(15*60*1000)});
 if(!res.ok||!res.body||new URL(res.url).protocol!=='https:')throw Error('Не удалось скачать пакет');
 const h=crypto.createHash('sha256');let size=0,last=0;
 const verify=new Transform({transform(chunk,_,cb){size+=chunk.length;if(size>release.size)return cb(Error('Размер превышен'));h.update(chunk);const n=Math.floor(100*size/release.size);if(n>=last+2){last=n;progress('Загрузка: '+n+'%')}cb(null,chunk)}});
 await pipeline(Readable.fromWeb(res.body),verify,require('node:fs').createWriteStream(file,{flags:'wx'}));
 if(size!==release.size||h.digest('hex')!==release.sha)throw Error('SHA-256 или размер пакета не совпадает');
}
async function unpack(file,stage){
 const z=new AdmZip(file);const seen=new Map();let total=0;
 for(const e of z.getEntries()){
  if(e.isDirectory)continue;
  const n=e.entryName.replace(/\\/g,'/');
  if(n!=='manifest.json'&&!n.startsWith('payload/'))continue;
  const rel=n==='manifest.json'?n:'payload/'+safePath(n.slice(8));
  if(seen.has(rel.toLowerCase()))throw Error('Повтор пути: '+rel);
  if((e.attr>>>16&0xf000)===0xa000)throw Error('Символьная ссылка в архиве');
  total+=e.header.size;if(total>2*LIMIT||seen.size>=20000||e.header.size<0||e.header.size>LIMIT)throw Error('Слишком большой архив');
  seen.set(rel.toLowerCase(),{e,rel});
 }
 const m=seen.get('manifest.json');if(!m||m.e.header.size>8*1024*1024)throw Error('Нет манифеста');
 const records=JSON.parse(m.e.getData().toString('utf8').replace(/^\uFEFF/,''));
 if(!Array.isArray(records)||!records.length||records.length>20000)throw Error('Некорректный манифест');
 const declared=new Set();const out=[];
 for(const x of records){
  const rel=safePath(x.path);const key='payload/'+rel.toLowerCase();if(declared.has(key))throw Error('Повтор манифеста');
  declared.add(key);const item=seen.get(key);
  if(!item||!Number.isSafeInteger(x.size)||x.size<0||x.size!==item.e.header.size||!(/^[a-f0-9]{64}$/i.test(x.sha256)))throw Error('Неверный размер или SHA-256: '+rel);
  const data=item.e.getData();if(data.length!==x.size||hash(data)!==x.sha256.toLowerCase())throw Error('Повреждён: '+rel);
  const dest=path.join(stage,rel);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,data,{flag:'wx'});
  out.push({rel,sha:x.sha256.toLowerCase()});
 }
 if(declared.size!==seen.size-1)throw Error('Лишние файлы в payload');
 for(const p of ['addons/counterstrikesharp/plugins/kokkbridge/kokkbridge.dll','addons/botcontroller/bin/win64/botcontroller.dll','cfg/fenix_kokk.cfg'])if(!declared.has('payload/'+p))throw Error('Отсутствует '+p);
 return out;
}
async function statMaybe(p){try{return await fs.lstat(p)}catch(e){if(e.code==='ENOENT')return null;throw e}}
async function assertPlain(root,rel){
 const names=rel.split('/');let cur=root;
 for(let i=0;i<names.length;i++){cur=path.join(cur,names[i]);const s=await statMaybe(cur);if(!s)continue;if(s.isSymbolicLink()||(i<names.length-1?!s.isDirectory():!s.isFile()))throw Error('Небезопасный путь: '+cur)}
 return cur;
}
async function atomicWrite(dest,data){const tmp=dest+'.kokk-'+crypto.randomUUID()+'.tmp';try{await fs.writeFile(tmp,data,{flag:'wx'});await fs.rename(tmp,dest)}finally{await fs.rm(tmp,{force:true}).catch(()=>{})}}
function hasMetamod(text){
 return /^\s*"?Game"?[ \t]+"?csgo[\\/]addons[\\/]metamod"?[ \t]*(?:\/\/[^\r\n]*)?\r?$/im.test(text);
}
async function metamodStatus(game){
 try{
  const file=await assertPlain(game,'gameinfo.gi'),data=await fs.readFile(file),str=data.toString('utf8');
  if(!Buffer.from(str,'utf8').equals(data))return 'unreadable';
  return hasMetamod(str)?'ok':'inactive';
 }catch(e){return e.code==='ENOENT'?'missing':'unreadable';}
}
const {toggleMetaMod}=require('./game-mode.cjs');
async function patchGameInfo(game){
 const file=await assertPlain(game,'gameinfo.gi');const old=await fs.readFile(file);
 const text=old.toString('utf8');if(!Buffer.from(text,'utf8').equals(old))throw Error('Неподдерживаемая кодировка gameinfo.gi');
 const changed=toggleMetaMod(text,false);return changed===text?null:Buffer.from(changed,'utf8');
}
async function setMetaMod(game,enabled){
 const file=await assertPlain(game,'gameinfo.gi');const old=await fs.readFile(file);const text=old.toString('utf8');
 if(!Buffer.from(text,'utf8').equals(old))throw Error('Неподдерживаемая кодировка gameinfo.gi');
 const changed=toggleMetaMod(text,enabled);if(changed!==text)await atomicWrite(file,Buffer.from(changed,'utf8'));
 return changed!==text;
}
async function atomicCopy(src,dest){
 const tmp=dest+'.kokk-'+crypto.randomUUID()+'.tmp';
 try{await fs.copyFile(src,tmp,require('node:fs').constants.COPYFILE_EXCL);await fs.rename(tmp,dest);}
 finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
}
async function restore(game,backup,state,verify=true){
 if(state.game!==game||!Array.isArray(state.files)||state.files.length>20001)throw Error('Некорректная резервная копия');
 const seen=new Set(),plan=[],done=[];
 const snapshot=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'kokk-rollback-'));
 let preserve=false;
 try{
  // Validate and snapshot all current files before making any changes.
  for(const x of state.files){
   const rel=x.rel==='gameinfo.gi'?x.rel:safePath(x.rel),key=rel.toLowerCase();
   if(seen.has(key)||typeof x.existed!=='boolean'||!(/^[a-f0-9]{64}$/i.test(x.sha||'')))throw Error('Некорректный журнал отката: '+rel);
   seen.add(key);
   const target=await assertPlain(game,rel),st=await statMaybe(target);
   const currentSha=st?await fileHash(target):null;
   if(verify&&(x.removed?!!st:(!st||currentSha!==x.sha)))throw Error('Файл изменён после установки: '+rel);
   const saved=st?path.join(snapshot,'current-'+plan.length):null;
   if(saved){await fs.copyFile(target,saved);if(await fileHash(saved)!==currentSha)throw Error('Файл изменился при резервировании: '+rel);}
   let old=null,oldSha=null;
   if(x.existed){
    const src=await assertPlain(backup,rel);old=path.join(snapshot,'old-'+plan.length);
    await fs.copyFile(src,old);oldSha=await fileHash(old);
    if(x.beforeSha!==undefined&&(!/^[a-f0-9]{64}$/i.test(x.beforeSha)||oldSha!==x.beforeSha))throw Error('Повреждена резервная копия: '+rel);
   }
   plan.push({rel,target,currentSha,saved,old,oldSha});
  }
  try{
   for(const x of [...plan].reverse()){
    await assertPlain(game,x.rel);const st=await statMaybe(x.target);
    if(x.currentSha===null?!!st:(!st||await fileHash(x.target)!==x.currentSha))throw Error('Файл изменился во время отката: '+x.rel);
    if(x.old===null)await fs.rm(x.target,{force:true});
    else await atomicCopy(x.old,x.target);
    done.push(x);
    if(x.old!==null&&await fileHash(x.target)!==x.oldSha)throw Error('Ошибка проверки отката: '+x.rel);
   }
  }catch(e){
   const failed=[];
   for(const x of done.reverse()){
    try{await assertPlain(game,x.rel);if(x.saved===null)await fs.rm(x.target,{force:true});else await atomicCopy(x.saved,x.target);}
    catch(r){failed.push(x.rel+': '+r.message);}
   }
   if(failed.length){preserve=true;throw Error(e.message+'; не удалось отменить частичный откат: '+failed.join('; ')+'; снимок: '+snapshot);}
   throw e;
  }
 }finally{if(!preserve)await fs.rm(snapshot,{recursive:true,force:true}).catch(()=>{});}
}
async function install(game,stage,records,backup,release,progress,previousRecords=[]){
 const changes=[];for(const x of records){const target=await assertPlain(game,x.rel);const s=await statMaybe(target);if(s&&await fileHash(target)===x.sha)continue;changes.push({...x,existed:!!s})}
 // Only delete obsolete files that are proven to belong to the previous pack
 // and still match its installed hash. Preserve all unknown/user-edited files.
 const incoming=new Set(records.map(x=>x.rel.toLowerCase()));
 const previousSeen=new Set(),preserved=[];
 for(const x of previousRecords){
  const rel=safePath(x.rel),key=rel.toLowerCase();
  if(previousSeen.has(key)||typeof x.sha!=='string'||!/^[a-f0-9]{64}$/i.test(x.sha))throw Error('Некорректный предыдущий манифест: '+rel);
  previousSeen.add(key);
  if(incoming.has(key))continue;
  const target=await assertPlain(game,rel),st=await statMaybe(target);
  if(!st)continue;
  if(await fileHash(target)!==x.sha.toLowerCase()){preserved.push(rel);continue;}
  changes.push({rel,sha:x.sha.toLowerCase(),existed:true,removed:true});
 }
 const patch=await patchGameInfo(game);if(patch){await fs.writeFile(path.join(stage,'gameinfo.gi'),patch);changes.push({rel:'gameinfo.gi',sha:hash(patch),existed:true})}
 await fs.mkdir(backup,{recursive:true});const state={game,tag:release.tag,files:changes,preserved};
 for(const x of changes){if(!x.existed)continue;const dest=path.join(backup,x.rel);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.copyFile(path.join(game,x.rel),dest);x.beforeSha=await fileHash(dest)}
 await fs.writeFile(path.join(backup,'state.json'),JSON.stringify(state,null,2),{flag:'wx'});
 const written=[];try{let i=0;for(const x of changes){const target=await assertPlain(game,x.rel);if(x.removed){
   if(await fileHash(target)!==x.sha)throw Error('Устаревший файл изменился во время обновления: '+x.rel);
   await fs.unlink(target);written.push(x);
  }else{
   await fs.mkdir(path.dirname(target),{recursive:true});await atomicWrite(target,await fs.readFile(path.join(stage,x.rel)));written.push(x);if(await fileHash(target)!==x.sha)throw Error('Ошибка записи: '+x.rel);
  }progress('Установка '+(++i)+' / '+changes.length)}}
 catch(e){try{await restore(game,backup,{...state,files:written},false)}catch(r){throw Error(e.message+'; ошибка отката: '+r.message+'; резервная копия: '+backup)}throw e}
 return state;
}

// Read-only audit of managed files; never scan or modify unrelated game files.
async function audit(game,records,progress=()=>{}){
 if(!Array.isArray(records)||!records.length||records.length>20001)throw Error('Нет полного манифеста установки');
 const seen=new Set(),issues=[];let checked=0,ok=0;
 for(const x of records){
  const rel=x.rel==='gameinfo.gi'?x.rel:safePath(x.rel);
  const key=rel.toLowerCase();
  if(seen.has(key)||typeof x.sha!=='string'||!/^[a-f0-9]{64}$/i.test(x.sha))throw Error('Некорректный манифест проверки: '+rel);
  seen.add(key);
  try{
   const target=await assertPlain(game,rel),st=await statMaybe(target);
   if(!st)issues.push({rel,kind:'missing'});
   else if(await fileHash(target)!==x.sha.toLowerCase())issues.push({rel,kind:'changed'});
   else ok++;
  }catch(e){issues.push({rel,kind:'unreadable'});}
  checked++;if(checked%25===0||checked===records.length)progress('Проверка '+checked+' / '+records.length);
 }
 const activation=await metamodStatus(game);
 if(activation==='ok'||activation==='inactive')ok++;else issues.push({rel:'gameinfo.gi (MetaMod)',kind:activation});
 return {total:records.length+1,ok,issues};
}
module.exports={latest,download,unpack,install,restore,safePath,fileHash,atomicWrite,audit,setMetaMod,metamodStatus};
