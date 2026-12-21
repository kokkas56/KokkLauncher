const ACTIVE=/^([ \t]*)Game\s+"?csgo[\\/]addons[\\/]metamod"?[ \t]*(?:\/\/[^\r\n]*)?(\r?)$/im;
const DISABLED=/^([ \t]*)\/\/\s*KOKK_DISABLED\s+Game\s+"?csgo[\\/]addons[\\/]metamod"?[ \t]*(\r?)$/im;
function insert(text,line){
 const matches=[...text.matchAll(/^(\s*"?SearchPaths"?\s*\{)[ \t]*(\r?\n)/gim)];
 if(matches.length!==1)throw Error('Не удалось безопасно найти SearchPaths');
 const m=matches[0],at=m.index+m[0].length;return text.slice(0,at)+'\t\t\t'+line+m[2]+text.slice(at);
}
function toggleMetaMod(text,enabled){
 if(typeof text!=='string'||text.includes('\0'))throw Error('Неподдерживаемый gameinfo.gi');
 if(enabled){
  if(ACTIVE.test(text))return text;
  if(DISABLED.test(text))return text.replace(DISABLED,'$1Game\tcsgo/addons/metamod // KOKK$2');
  return insert(text,'Game\tcsgo/addons/metamod // KOKK');
 }
 // Steam checks the file contents. Remove the whole inserted line, including its newline.
 return text.replace(/^[ \t]*(?:\/\/[ \t]*KOKK_DISABLED[ \t]+)?Game[ \t]+"?csgo[\\/]addons[\\/]metamod"?[ \t]*(?:\/\/[^\r\n]*)?(?:\r?\n|$)/gim,'');
}
module.exports={toggleMetaMod};
