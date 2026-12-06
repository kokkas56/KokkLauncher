function modArgs(map,mode){
 if(typeof map!=='string'||!/^([a-z0-9_]+)$/.test(map))throw Error('Некорректная карта');
 if(!Array.isArray(mode)||mode.length!==2||mode.some(x=>!Number.isInteger(x)))throw Error('Некорректный режим карты');
 return ['-applaunch','730','-insecure','-maxplayers_override','32','+sv_lan','1','+game_type',mode[0],'+game_mode',mode[1],'+map',map,'+sv_cheats','1','+exec_async','fenix_kokk_siege'];
}
function steamArgs(){return ['-applaunch','730','+exec_async','fenix_kokk_wheels_reset']}
module.exports={modArgs,steamArgs};
