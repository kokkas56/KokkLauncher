const fs=require('node:fs/promises');
const path=require('node:path');
const catalog=new Map([["de_dust2","Dust II"],["de_dust2_night","DUST II NIGHT"],["de_mirage","Mirage"],["de_inferno","Inferno"],["de_nuke","Nuke"],["de_ancient","Ancient"],["de_anubis","Anubis"],["de_overpass","Overpass"],["cs_office","Office"],["cs_italy","Italy"],["de_train","Train"],["de_vertigo","Vertigo"],["de_cache","Cache"],["de_poseidon","Poseidon"],["ar_baggage","Baggage"],["ar_pool_day","Pool Day"],["ar_shoots","Shoots"],["cs_agency","Agency"],["cs_alpine","Alpine"],["de_basalt","Basalt"],["de_edin","Edin"],["de_grail","Grail"],["de_jura","Jura"],["de_dogtown","Dogtown"],["de_mills","Mills"],["de_thera","Thera"],["ar_shoots_night","Shoots Night"],["de_ancient_night","Ancient Night"],["de_cbble","Cobblestone"],["de_debris","Debris"],["de_eldorado","El Dorado"]]);
const workshopItems=Object.freeze({de_dust2_night:'3447707473',de_cache:'3437809122',de_poseidon:'3522144043',de_debris:'3539217452',de_eldorado:'3408790618',de_grail:'3246527710',de_jura:'3261289969',de_dogtown:'3414036782',cs_alpine:'3221491619'});
function workshopURL(id){
 if(!validId(id))throw Error('Некорректная карта');
 if(workshopItems[id])return 'https://steamcommunity.com/sharedfiles/filedetails/?id='+workshopItems[id];
 return 'https://steamcommunity.com/workshop/browse/?appid=730&searchtext='+encodeURIComponent(mapName(id))+'&browsesort=textsearch&section=items';
}
function validId(id){return typeof id==='string'&&/^(?:de|cs|ar)_[a-z0-9][a-z0-9_]{0,63}$/.test(id)&&!/(?:_preview|_vanity|_dir|_\d{3})$/.test(id);}
async function directory(p){
 try{return await fs.readdir(p,{withFileTypes:true});}catch(e){if(['ENOENT','EACCES','EPERM','ENOTDIR'].includes(e.code))return [];throw e;}
}
function fileMap(x){return x.isFile()&&/\.vpk$/i.test(x.name)?x.name.slice(0,-4).toLowerCase():'';}
async function workshopRoots(game,steam){
 const roots=[];
 // A typical CS2 install is <library>/steamapps/common/Counter-Strike Global Offensive/game/csgo.
 let dir=path.resolve(game);
 for(let i=0;i<7;i++){if(path.basename(dir).toLowerCase()==='steamapps'){roots.push(path.join(dir,'workshop','content','730'));break;}const next=path.dirname(dir);if(next===dir)break;dir=next;}
 roots.push(path.join(game,'maps','workshop'),path.resolve(game,'../bin/win64/steamapps/workshop/content/730'));
 if(steam){roots.push(path.join(steam,'steamapps','workshop','content','730'));
  try{const vdf=await fs.readFile(path.join(steam,'steamapps','libraryfolders.vdf'),'utf8');for(const match of vdf.matchAll(/"path"\s*"([^"\r\n]+)"/gi))roots.push(path.join(match[1].replace(/\\\\/g,'\\'),'steamapps','workshop','content','730'));}catch{}
 }
 return [...new Set(roots)];
}
// Known Workshop items can launch by published ID even if Steam's cache is elsewhere.
async function nightPackage(dir,depth=0){
 for(const entry of await directory(dir)){
  if(entry.isFile()&&/\.vpk$/i.test(entry.name))return true;
  if(depth<3&&entry.isDirectory()&&await nightPackage(path.join(dir,entry.name),depth+1))return true;
 }
 return false;
}
async function installedMaps(game,steam=''){
 if(!game)return {known:false,ids:[],local:[],workshop:{}};
 const mapsDir=path.join(game,'maps'),entries=await directory(mapsDir);
 const local=[...new Set(entries.map(fileMap).filter(id=>id!=='de_dust2_night'&&validId(id)))].sort();
 const found=new Map(), ambiguous=new Set();
 const itemToMap=new Map(Object.entries(workshopItems).map(([id,item])=>[item,id]));
 for(const root of await workshopRoots(game,steam)){
  // Probe this exact ID directly, including nested packages and directory VPKs.
  if(await nightPackage(path.join(root,workshopItems.de_dust2_night)))found.set('de_dust2_night',workshopItems.de_dust2_night);
  for(const item of (await directory(root)).filter(x=>x.isDirectory()&&/^\d{5,20}$/.test(x.name)).slice(0,2000)){
   const itemDir=path.join(root,item.name);
   const isPackage=x=>x.isFile()&&/\.vpk$/i.test(x.name)&&!/(?:_dir|_\d{3})\.vpk$/i.test(x.name);
   const all=(await directory(itemDir)).filter(isPackage);
   const nested=path.join(itemDir,'maps');
   for(const x of (await directory(nested)).filter(isPackage))all.push({name:x.name,isFile:()=>true});
   // Do not guess an unknown item with a generic VPK name. Known author item IDs may have generic filenames.
   const known=itemToMap.get(item.name);
   if(!all.length)continue;
   const names=[...new Set(all.map(fileMap).filter(validId))];
   const ids=known?[known]:names.length===1?names:[];
   for(const id of ids){if(id==='de_dust2_night'&&item.name!==workshopItems.de_dust2_night)continue;const prev=found.get(id);if(prev&&prev!==item.name){ambiguous.add(id);continue;}found.set(id,item.name);}
  }
 }
 const workshop=Object.fromEntries([...found].filter(([id])=>!ambiguous.has(id)&&(id==='de_dust2_night'||!local.includes(id))));
 return {known:local.includes('de_dust2')||local.includes('de_mirage'),ids:[...new Set([...local,...Object.keys(workshop)])].sort(),local,workshop};
}
async function mapCapacity(game,id,workshopId=null){
 if(!game||!validId(id)||workshopId!==null&&!/^\d{5,20}$/.test(workshopId))return null;
 const key=workshopId?'workshop_'+workshopId+'_'+id:id;
 try{
  const dir=path.join(game,'addons','counterstrikesharp','plugins','KokkBridge','kokk_map_capacity');
  const st=await fs.lstat(dir);if(!st.isDirectory()||st.isSymbolicLink())return null;
  const file=path.join(dir,key+'.json'),info=await fs.lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>4096)return null;
  const data=JSON.parse(await fs.readFile(file,'utf8'));
  const expected=workshopId?'workshop/'+workshopId+'/'+id:id;
  if(data.map!==expected||!Number.isInteger(data.ct)||!Number.isInteger(data.t)||data.ct<1||data.t<1||data.ct>512||data.t>512||!Number.isFinite(Date.parse(data.at)))return null;
  const observed=Date.parse(data.at);if(observed>Date.now()+60000||Date.now()-observed>30*86400000)return null;
  if(!workshopId){const vpk=await fs.stat(path.join(game,'maps',id+'.vpk'));if(vpk.mtimeMs>observed)return null;}
  return {ct:data.ct,t:data.t,total:Math.min(32,data.ct+data.t),at:data.at};
 }catch{return null;}
}
const customNames={ar_shoots_night:'Shoots Night',de_shoots_night:'Shoots Night',de_ancient_night:'Ancient Night',de_cbble:'Cobblestone',de_debris:'Debris',de_eldorado:'Eldorado'};
function mapName(id){return catalog.get(id)||customNames[id]||id.slice(3).split('_').filter(Boolean).map(x=>x[0].toUpperCase()+x.slice(1)).join(' ');}
function mapInfo(id){
 const night=/_night$/.test(id),base=id.replace(/_night$/,'');
 const preview=id==='de_shoots_night'?'ar_shoots_night':null;
 const standard=catalog.has(id);
 const wingman=['de_poseidon','de_debris','de_eldorado'].includes(id);
 const mode=wingman?'wingman':id.startsWith('ar_')?'ar':id.startsWith('cs_')?'cs':'de';
 // Recommendations are UI suggestions, not verified map spawn counts or limits.
 const teams=wingman?[2,2]:standard?(mode==='ar'?(base==='ar_pool_day'?[2,5]:[3,5]):[5,5]):null;
 return {name:mapName(id),night,mode,preview,teams,verifiedLimit:null,siege:siegeMap(id)};
}
function siegeMap(id){return id==='de_dust2'||id==='de_dust2_night';}
function matchesFilter(id,kind){return kind==='all'||(kind==='siege'?siegeMap(id):mapInfo(id).mode===kind);}
function workshopMapName(text){
 const names=new Set();
 for(const m of text.matchAll(/"(?:map|mapname|map_name|mapfile|map_file)"\s*"([^"\r\n]+)"/gi)){
  const name=m[1].replaceAll('\\','/').replace(/^maps\//i,'').replace(/\.(?:vmap|vmap_c|vpk)$/i,'');
  if(/^[a-z0-9_][a-z0-9_-]{0,127}$/i.test(name))names.add(name.toLowerCase());
 }
 return names.size===1?[...names][0]:null;
}
// Workshop packages are often named <item>.vpk. Read only the bounded
// directory tree, never inflate assets or pass arbitrary paths to CS2.
async function vpkMaps(file){
 const h=await fs.open(file,'r');
 try{
  const hdr=Buffer.alloc(28);
  if((await h.read(hdr,0,28,0)).bytesRead<12||hdr.readUInt32LE(0)!==0x55aa1234)return [];
  const v=hdr.readUInt32LE(4),size=hdr.readUInt32LE(8);
  if((v!==1&&v!==2)||!size||size>8388608)return [];
  const tree=Buffer.alloc(size);
  if((await h.read(tree,0,size,v===1?12:28)).bytesRead!==size)return [];
  let i=0;
  function token(){
   const end=tree.indexOf(0,i);
   if(end<0||end-i>1024)throw Error('VPK tree');
   const word=tree.toString('utf8',i,end).toLowerCase();i=end+1;return word;
  }
  const found=new Set();
  for(let ext=token();ext;ext=token()){
   for(let dir=token();dir;dir=token()){
    for(let leaf=token();leaf;leaf=token()){
     if(i+18>size||tree.readUInt16LE(i+16)!==65535)return [];
     i+=18+tree.readUInt16LE(i+4);
     if(dir==='maps'&&['vmap_c','vmap','vpk'].includes(ext)&&/^[a-z0-9_][a-z0-9_-]{0,127}$/.test(leaf))found.add(leaf);
    }
   }
  }
  return [...found];
 }finally{await h.close()}
}
async function resolveWorkshopName(game,steam,item){
 const names=new Set(),indexed=new Set(),loose=new Set();
 let budget=8;
 for(const root of await workshopRoots(game,steam)){
  const dir=path.join(root,item);
  for(const sub of [dir,path.join(dir,'maps'),path.join(dir,'content'),path.join(dir,'content','maps')]){
   for(const entry of await directory(sub)){
    if(!entry.isFile())continue;
    if(entry.name.toLowerCase()==='publish_data.txt'){
     try{const p=path.join(sub,entry.name);const st=await fs.stat(p);if(st.size<=128*1024){const name=workshopMapName(await fs.readFile(p,'utf8'));if(name)names.add(name);}}catch{}
    }else if(/\.vpk$/i.test(entry.name)&&!/_\d{3}\.vpk$/i.test(entry.name)){
     const name=fileMap(entry).replace(/_dir$/,'');
     if(validId(name))loose.add(name);
     if(budget-- > 0)try{for(const n of await vpkMaps(path.join(sub,entry.name)))indexed.add(n);}catch{}
    }
   }
  }
 }
 const source=indexed.size?indexed:names.size?names:loose;
 const result=source.size===1?[...source][0]:null;
 if(item===workshopItems.de_dust2_night&&result==='de_dust2')return null;
 return result;
}
function launchArgs(map,workshopId=null,internalName=null,shared=false){
 if(!validId(map))throw Error('Недопустимое название карты');
 if(!workshopId)return ['+map',map];
 if(!/^\d{5,20}$/.test(workshopId))throw Error('Некорректный Workshop ID');
 if(internalName!==null&&!/^[a-z0-9_][a-z0-9_-]{0,127}$/i.test(internalName))throw Error('Некорректное имя Workshop карты');
 return shared||workshopId===workshopItems.de_dust2_night&&!internalName?['+host_workshop_map',workshopId]:['+map_workshop',workshopId,...(internalName?[internalName]:[])];
}
function modeFor(id){return mapInfo(id).mode==='wingman'?['0','2']:id.startsWith('ar_')?['1','0']:['0','1'];}
async function validateMap(game,id,steam=''){
 if(!validId(id))throw Error('Недопустимое название карты');
 if(id==='de_dust2_night'){const workshopId=workshopItems[id];return {mode:modeFor(id),name:mapName(id),workshopId,internalName:await resolveWorkshopName(game,steam,workshopId)};}
 const inv=await installedMaps(game,steam);
 if(!catalog.has(id)&&!inv.ids.includes(id))throw Error('Карта не найдена в локальных файлах');
 if(inv.known&&!inv.ids.includes(id))throw Error('Карта не найдена в установленной CS2: '+id);
 const workshopId=inv.workshop[id]||null;return {mode:modeFor(id),name:mapName(id),workshopId,internalName:workshopId?await resolveWorkshopName(game,steam,workshopId):null};
}
module.exports={siegeMap,matchesFilter,workshopMapName,resolveWorkshopName,launchArgs,catalog,validId,installedMaps,mapName,modeFor,validateMap,mapInfo,workshopURL,mapCapacity};
