const fs=require('node:fs/promises');
const path=require('node:path');
const catalog=new Map([["de_dust2","Dust II"],["de_mirage","Mirage"],["de_inferno","Inferno"],["de_nuke","Nuke"],["de_ancient","Ancient"],["de_anubis","Anubis"],["de_overpass","Overpass"],["cs_office","Office"],["cs_italy","Italy"],["de_train","Train"],["de_vertigo","Vertigo"],["de_cache","Cache"],["de_poseidon","Poseidon"],["ar_baggage","Baggage"],["ar_pool_day","Pool Day"],["ar_shoots","Shoots"],["cs_agency","Agency"],["cs_alpine","Alpine"],["de_basalt","Basalt"],["de_edin","Edin"],["de_grail","Grail"],["de_jura","Jura"],["de_dogtown","Dogtown"],["de_mills","Mills"],["de_thera","Thera"]]);
const nightId='workshop_3447707473';
const workshopId='3447707473';
const workshopName='DUST II NIGHT';
function validId(id){if(id===nightId)return true;return typeof id==='string'&&/^(?:de|cs|ar)_[a-z0-9][a-z0-9_]{0,63}$/.test(id)&&!/(?:_preview|_vanity|_dir|_\d{3})$/.test(id);}
async function installedMaps(game,steam=''){
 if(!game)return {known:false,ids:[],workshopMaps:{}};
 const workshopMaps={};
 const roots=[path.join(game,'maps','workshop',workshopId),path.resolve(game,'../../../..','workshop','content','730',workshopId)];
 if(steam){const libs=[steam];try{const vdf=await fs.readFile(path.join(steam,'steamapps','libraryfolders.vdf'),'utf8');for(const m of vdf.matchAll(/"path"\s*"([^"\r\n]+)"/gi))libs.push(m[1].replace(/\\\\/g,'\\'));}catch{}
 for(const lib of new Set(libs))roots.push(path.join(lib,'steamapps','workshop','content','730',workshopId));}
 const names=new Set();let found=false;
 for(const dir of new Set(roots)){try{for(const entry of await fs.readdir(dir,{withFileTypes:true})){if(!entry.isFile()||!entry.name.toLowerCase().endsWith('.vpk'))continue;const stem=entry.name.slice(0,-4).toLowerCase();if(/_\d{3}$/.test(stem))continue;const stat=await fs.stat(path.join(dir,entry.name));if(stat.size<=0)continue;found=true;if(/^(?:de|cs|ar)_[a-z0-9][a-z0-9_]{0,63}$/.test(stem)&&!/(?:_dir|_preview|_vanity)$/.test(stem)&&stem!=='de_dust2')names.add(stem);}}catch(e){if(!['ENOENT','EACCES','EPERM','ENOTDIR'].includes(e.code))throw e;}}
 if(found)workshopMaps[nightId]={name:workshopName,id:workshopId,mapNames:[...names]};
 try{
  const entries=await fs.readdir(path.join(game,'maps'),{withFileTypes:true});
  const ids=[...new Set(entries.filter(x=>x.isFile()&&/\.vpk$/i.test(x.name)).map(x=>x.name.slice(0,-4).toLowerCase()).filter(id=>id!==nightId&&validId(id)))].sort();
  // Avoid claiming absence when maps are stored differently by the game.
  return {known:ids.includes('de_dust2')||ids.includes('de_mirage'),ids:[...ids,...Object.keys(workshopMaps)],workshopMaps};
 }catch(e){if(e.code==='ENOENT'||e.code==='EACCES'||e.code==='EPERM')return {known:false,ids:Object.keys(workshopMaps),workshopMaps};throw e;}
}
function mapName(id){if(id===nightId)return workshopName;return catalog.get(id)||id.slice(3).split('_').map(x=>x[0].toUpperCase()+x.slice(1)).join(' ');}
function modeFor(id){return id.startsWith('ar_')?['1','0']:['0','1'];}
async function validateMap(game,id,steam=''){
 if(!validId(id))throw Error('Недопустимое название карты');
 const inv=await installedMaps(game,steam);
 if(id===nightId){const workshop=inv.workshopMaps[id];if(!workshop)throw Error('DUST II NIGHT не найдена в папках Steam Workshop. Проверь подписку и загрузку карты.');return {mode:modeFor(id),name:workshopName,workshop,launchArgs:['+map_workshop',workshopId]};}
 if(!catalog.has(id)&&!inv.ids.includes(id))throw Error('Карта не найдена в локальных файлах');
 if(inv.known&&!inv.ids.includes(id))throw Error('Карта не найдена в установленной CS2: '+id);
 return {mode:modeFor(id),name:mapName(id),launchArgs:['+map',id]};
}
module.exports={nightId,workshopId,catalog,validId,installedMaps,mapName,modeFor,validateMap};
