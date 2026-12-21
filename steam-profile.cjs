const fs=require('node:fs/promises'),path=require('node:path');
const {atomicWrite}=require('./pack.cjs');
async function profile(game,keys){
 const cfg=path.join(game,'cfg'),d=await fs.lstat(cfg);
 if(!d.isDirectory()||d.isSymbolicLink())throw Error('Проверь папку cfg');
 async function read(name){
  const file=path.join(cfg,name);
  try{const st=await fs.lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.size>2097152)throw Error('Проверь '+name);return await fs.readFile(file)}
  catch(e){if(e.code==='ENOENT')return null;throw e}
 }
 async function put(name,data){
  const old=await read(name),file=path.join(cfg,name);
  if(old?.equals(data))return;
  if(old)await fs.writeFile(file+'.kokk-'+Date.now()+'.bak',old,{flag:'wx'});
  await atomicWrite(file,data);
 }
 const auto=await read('autoexec.cfg')||Buffer.alloc(0);
 if(auto.includes(0))throw Error('Проверь кодировку autoexec.cfg');
 await put('fenix_f6_menu.cfg',await fs.readFile(path.join(__dirname,'fenix_f6_menu.cfg')));
 const lines=['alias fenix_menu "exec_async fenix_f6_menu"','bind F6 fenix_menu','exec_async fenix_f6_menu'];
 if(keys)lines.push('bind B buymenu','bind MOUSE3 player_ping');
 await put('fenix_f6.cfg',Buffer.from(lines.join('\r\n')+'\r\n'));
 if(!/^\s*exec\s+"?fenix_f6(?:\.cfg)?"?\s*(?:\/\/.*)?$/im.test(auto.toString()))
 await put('autoexec.cfg',Buffer.concat([auto,Buffer.from('\r\nexec fenix_f6\r\n')]));
}
module.exports={profile};
