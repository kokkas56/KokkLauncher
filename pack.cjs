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
async function patchGameInfo(game){
 const file=await assertPlain(game,'gameinfo.gi');const old=await fs.readFile(file);
 const text=old.toString('utf8');if(!Buffer.from(text,'utf8').equals(old))throw Error('Неподдерживаемая кодировка gameinfo.gi');
 if(/^\s*Game\s+"?csgo[\\/]addons[\\/]metamod"?[ \t]*(?:\/\/[^\r\n]*)?\r?$/im.test(text))return null;
 const matches=[...text.matchAll(/^(\s*"?SearchPaths"?\s*\{)[ \t]*(\r?\n)/gim)];
 if(matches.length!==1)throw Error('Не удалось безопасно найти SearchPaths');
 const m=matches[0],at=m.index+m[0].length;return Buffer.from(text.slice(0,at)+'\t\t\tGame\tcsgo/addons/metamod'+m[2]+text.slice(at),'utf8');
}
async function restore(game,backup,state,verify=true){
 if(state.game!==game)throw Error('Резервная копия относится к другой папке');
 for(const x of state.files){const rel=x.rel==='gameinfo.gi'?x.rel:safePath(x.rel);const target=await assertPlain(game,rel);const s=await statMaybe(target);if(verify&&(!s||await fileHash(target)!==x.sha))throw Error('Файл изменён после установки: '+rel);if(x.existed&&!await statMaybe(path.join(backup,rel)))throw Error('Нет резервной копии: '+rel)}
 for(const x of [...state.files].reverse()){const target=await assertPlain(game,x.rel);if(x.existed)await atomicWrite(target,await fs.readFile(path.join(backup,x.rel)));else await fs.rm(target,{force:true})}
}
// Built-in initial map profiles; never overwrite local editor data.
const SIEGE_DIR='addons/counterstrikesharp/plugins/KokkBridge/';
const SIEGE_DEFAULTS={
 "kokk_siege_dust2.json": [
  {
   "X": 1422.3762,
   "Y": 939.1526,
   "Z": -8.29029
  },
  {
   "X": -690.53235,
   "Y": 2338.0864,
   "Z": -111.067245
  },
  {
   "X": -1964.1403,
   "Y": 2213.4707,
   "Z": -1.3652992
  },
  {
   "X": -1716.6469,
   "Y": 330.02155,
   "Z": 0.21283579
  },
  {
   "X": 475.27805,
   "Y": -171.38437,
   "Z": -4.195441
  },
  {
   "X": 351.17953,
   "Y": 1487.79,
   "Z": 1.3344264
  },
  {
   "X": 529.5673,
   "Y": 2415.046,
   "Z": 127.09935
  }
 ],
 "kokk_siege_dust2_spawns.json": [
  {
   "X": 1552.0526,
   "Y": 2861.69,
   "Z": 126.108086
  },
  {
   "X": 1471.2351,
   "Y": 3042.1936,
   "Z": 120.88273
  },
  {
   "X": 1319.2303,
   "Y": 3050.3818,
   "Z": 129.03125
  },
  {
   "X": 1176.5452,
   "Y": 3059.567,
   "Z": 129.06062
  },
  {
   "X": 1051.2078,
   "Y": 2996.2864,
   "Z": 129.36613
  },
  {
   "X": 1075.025,
   "Y": 2823.848,
   "Z": 127.03125
  },
  {
   "X": 1246.4706,
   "Y": 2865.2551,
   "Z": 127.20445
  },
  {
   "X": 1375.3428,
   "Y": 2776.1733,
   "Z": 110.642624
  },
  {
   "X": 1092.0397,
   "Y": 2658.153,
   "Z": 95.541725
  },
  {
   "X": 1342.3285,
   "Y": 2547.091,
   "Z": 75.812546
  }
 ]
};
function isSiegeProfile(rel){return /^addons\/counterstrikesharp\/plugins\/kokkbridge\/kokk_siege_[a-z0-9_.-]+\.json$/i.test(rel)}
async function install(game,stage,records,backup,release,progress){
 const incoming=[...records];
 const declared=new Set(incoming.map(x=>x.rel.toLowerCase()));
 for(const [name,points] of Object.entries(SIEGE_DEFAULTS)){
  const rel=safePath(SIEGE_DIR+name);
  if(declared.has(rel.toLowerCase()))continue;
  const target=await assertPlain(game,rel);
  if(await statMaybe(target))continue;
  const data=Buffer.from(JSON.stringify(points),'utf8');
  const dest=await assertPlain(stage,rel);
  await fs.mkdir(path.dirname(dest),{recursive:true});
  await fs.writeFile(dest,data,{flag:'wx'});
  incoming.push({rel,sha:hash(data)});
 }
 const changes=[];for(const x of incoming){const target=await assertPlain(game,x.rel);const s=await statMaybe(target);if(s&&isSiegeProfile(x.rel))continue;if(s&&await fileHash(target)===x.sha)continue;changes.push({...x,existed:!!s})}
 const patch=await patchGameInfo(game);if(patch){await fs.writeFile(path.join(stage,'gameinfo.gi'),patch);changes.push({rel:'gameinfo.gi',sha:hash(patch),existed:true})}
 await fs.mkdir(backup,{recursive:true});const state={game,tag:release.tag,files:changes};
 for(const x of changes){if(!x.existed)continue;const dest=path.join(backup,x.rel);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.copyFile(path.join(game,x.rel),dest)}
 await fs.writeFile(path.join(backup,'state.json'),JSON.stringify(state,null,2),{flag:'wx'});
 const written=[];try{let i=0;for(const x of changes){const target=await assertPlain(game,x.rel);await fs.mkdir(path.dirname(target),{recursive:true});await atomicWrite(target,await fs.readFile(path.join(stage,x.rel)));written.push(x);if(await fileHash(target)!==x.sha)throw Error('Ошибка записи: '+x.rel);progress('Установка '+(++i)+' / '+changes.length)}}
 catch(e){try{await restore(game,backup,{...state,files:written},false)}catch(r){throw Error(e.message+'; ошибка отката: '+r.message+'; резервная копия: '+backup)}throw e}
 return state;
}
module.exports={latest,download,unpack,install,restore,safePath,fileHash,atomicWrite};
