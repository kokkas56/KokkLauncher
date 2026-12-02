const fs=require('node:fs/promises');
const path=require('node:path');
const catalog=new Map([["de_dust2","Dust II"],["de_mirage","Mirage"],["de_inferno","Inferno"],["de_nuke","Nuke"],["de_ancient","Ancient"],["de_anubis","Anubis"],["de_overpass","Overpass"],["cs_office","Office"],["cs_italy","Italy"],["de_train","Train"],["de_vertigo","Vertigo"],["de_cache","Cache"],["de_poseidon","Poseidon"],["ar_baggage","Baggage"],["ar_pool_day","Pool Day"],["ar_shoots","Shoots"],["cs_agency","Agency"],["cs_alpine","Alpine"],["de_basalt","Basalt"],["de_edin","Edin"],["de_grail","Grail"],["de_jura","Jura"],["de_dogtown","Dogtown"],["de_mills","Mills"],["de_thera","Thera"]]);
function validId(id){return typeof id==='string'&&/^(?:de|cs|ar)_[a-z0-9][a-z0-9_]{0,63}$/.test(id)&&!/(?:_preview|_vanity|_dir|_\d{3})$/.test(id);}
async function installedMaps(game){
 if(!game)return {known:false,ids:[]};
 try{
  const entries=await fs.readdir(path.join(game,'maps'),{withFileTypes:true});
  const ids=[...new Set(entries.filter(x=>x.isFile()&&/\.vpk$/i.test(x.name)).map(x=>x.name.slice(0,-4).toLowerCase()).filter(validId))].sort();
  // Avoid claiming absence when maps are stored differently by the game.
  return {known:ids.includes('de_dust2')||ids.includes('de_mirage'),ids};
 }catch(e){if(e.code==='ENOENT'||e.code==='EACCES'||e.code==='EPERM')return {known:false,ids:[]};throw e;}
}
function mapName(id){return catalog.get(id)||id.slice(3).split('_').map(x=>x[0].toUpperCase()+x.slice(1)).join(' ');}
function modeFor(id){return id.startsWith('ar_')?['1','0']:['0','1'];}
async function validateMap(game,id){
 if(!validId(id))throw Error('Недопустимое название карты');
 const inv=await installedMaps(game);
 if(!catalog.has(id)&&!inv.ids.includes(id))throw Error('Карта не найдена в локальных файлах');
 if(inv.known&&!inv.ids.includes(id))throw Error('Карта не найдена в установленной CS2: '+id);
 return {mode:modeFor(id),name:mapName(id)};
}
module.exports={catalog,validId,installedMaps,mapName,modeFor,validateMap};
