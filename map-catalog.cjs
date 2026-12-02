const fs=require('node:fs/promises');
const path=require('node:path');
const catalog=new Map([["de_dust2","Dust II"],["de_mirage","Mirage"],["de_inferno","Inferno"],["de_nuke","Nuke"],["de_ancient","Ancient"],["de_anubis","Anubis"],["de_overpass","Overpass"],["cs_office","Office"],["cs_italy","Italy"],["de_train","Train"],["de_vertigo","Vertigo"],["de_cache","Cache"],["de_poseidon","Poseidon"],["ar_baggage","Baggage"],["ar_pool_day","Pool Day"],["ar_shoots","Shoots"],["cs_agency","Agency"],["cs_alpine","Alpine"],["de_basalt","Basalt"],["de_edin","Edin"],["de_grail","Grail"],["de_jura","Jura"],["de_dogtown","Dogtown"],["de_mills","Mills"],["de_thera","Thera"],["ar_shoots_night","Shoots Night"],["de_ancient_night","Ancient Night"],["de_cbble","Cobblestone"],["de_debris","Debris"],["de_eldorado","El Dorado"]]);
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
 return {name:mapName(id),night,mode,preview,teams,verifiedLimit:null};
}
function modeFor(id){return mapInfo(id).mode==='wingman'?['0','2']:id.startsWith('ar_')?['1','0']:['0','1'];}
async function validateMap(game,id){
 if(!validId(id))throw Error('Недопустимое название карты');
 const inv=await installedMaps(game);
 if(!catalog.has(id)&&!inv.ids.includes(id))throw Error('Карта не найдена в локальных файлах');
 if(inv.known&&!inv.ids.includes(id))throw Error('Карта не найдена в установленной CS2: '+id);
 return {mode:modeFor(id),name:mapName(id)};
}
module.exports={catalog,validId,installedMaps,mapName,modeFor,validateMap,mapInfo};
