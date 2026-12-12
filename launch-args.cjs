function modArgs(map,mode,siege=true){
 if(typeof map!=='string'||!/^([a-z0-9_]+)$/.test(map))throw Error('Некорректная карта');
 if(!Array.isArray(mode)||mode.length!==2||![mode[0],mode[1]].every(x=>(typeof x==='string'||typeof x==='number')&&/^[0-9]$/.test(String(x))))throw Error('Некорректный режим карты');
 return ['-applaunch','730','-insecure','-maxplayers_override','32','+sv_lan','1','+game_type',String(mode[0]),'+game_mode',String(mode[1]),'+map',map,'+sv_cheats','1','+exec_async',siege?'fenix_kokk_siege':'fenix_kokk'];
}
function steamArgs(){return ['-applaunch','730','+exec_async','fenix_kokk_wheels_reset']}
module.exports={modArgs,steamArgs};
