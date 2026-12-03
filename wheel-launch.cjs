'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
async function args(game,mode='kokk'){
 if(!['kokk','unchanged','standard'].includes(mode))throw Error('Неизвестный режим колеса');
 if(mode==='unchanged')return {args:[],note:''};
 const name=mode==='kokk'?'fenix_kokk_wheels':'fenix_kokk_wheels_reset';
 try{
  const dir=path.join(game,'cfg'),d=await fs.lstat(dir);
  if(!d.isDirectory()||d.isSymbolicLink())throw Error('Небезопасная папка cfg');
  const f=await fs.lstat(path.join(dir,name+'.cfg'));if(!f.isFile()||f.isSymbolicLink()||f.size>65536)throw Error('Некорректный CFG колеса');
  return {args:['+exec',name],note:mode==='kokk'?' · раскладка KOKK запрошена':' · стандартная раскладка запрошена'};
 }catch(e){if(e.code==='ENOENT')return {args:[],note:' · файл колеса отсутствует: установи Smart Bots 2.0.14'};throw e;}
}
module.exports={args};
