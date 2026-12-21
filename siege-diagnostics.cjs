'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const pack=require('./pack.cjs');

// Translate only known events. Do not copy console lines, account details or passwords.
const checks=[
 ['cfg',/\bKOKK_SOLO_CFG_044\b/i],
 ['map',/\bde_dust2\b/i],
 ['metamod',/\bmetamod\b/i],
 ['css',/\bcounterstrikesharp\b/i],
 ['bridge',/\[KOKK BRIDGE\]/i],
 ['module_error',/(?:error|failed|unable|exception|cannot).{0,180}(?:metamod|counterstrikesharp|kokkbridge|hostfxr|botnav|botcontroller|server\.dll)|(?:metamod|counterstrikesharp|kokkbridge|hostfxr|botnav|botcontroller|server\.dll).{0,180}(?:error|failed|exception|unable)/i],
 ['cfg_error',/(?:couldn.t|failed|unable|cannot|missing).{0,120}kokk_host_/i],
 ['map_error',/(?:failed to (?:start|load) (?:map|server)|map load failed|missing map|unable to load map|invalid map|map .{0,180}? not found)/i],
 ['disconnect',/network_discon|disconnect(?:ed|ing) from server|disconnect reason|rejected by server/i],
 ['password_error',/bad password|invalid password|password incorrect|password refused/i],
 ['pure_error',/pure server|verify.*game files|game files.*modified|file does not match/i]
];
async function fileState(file){
 try{const st=await fs.lstat(file);return st.isFile()?st:null}catch{return null}
}
async function componentLogs(game){
 const base=path.join(game,'addons'),css=path.join(base,'counterstrikesharp','logs');
 const files=new Map();
 for(const dir of [base,path.join(base,'metamod'),path.join(base,'metamod','bin','win64'),css]){
  try{
   if(!(await fs.lstat(dir)).isDirectory())continue;
   for(const name of (await fs.readdir(dir)).filter(n=>/\.log$/i.test(n)).sort().slice(-15)){
    if(dir!==css&&!/metamod|fatal/i.test(name))continue;
    const file=path.join(dir,name),st=await fileState(file);
    if(st)files.set(file,{tag:dir===css?'css':'metamod',size:st.size,mtime:st.mtimeMs});
   }
  }catch{}
 }
 return files;
}
async function diagnostic({game,network,role,version,log}){
 const consolePath=path.join(game,'console.log'),start=new Date().toISOString();
 const prev=await fileState(consolePath),before=await componentLogs(game);
 let at=prev?.size||0,carry='',restored=false;const flags=new Set();
 const code=s=>flags.add(s);
 async function scan(){
  if(!restored&&await pack.metamodStatus(game)!=='ok')code('gameinfo_changed');
  if((await fileState(log))?.size)code('runtime');
  for(const [file,st] of await componentLogs(game)){
   const old=before.get(file);
   if(old&&old.mtime===st.mtime&&old.size===st.size)continue;
   code(st.tag);
   const from=Math.max(old&&old.size<st.size?old.size:0,st.size-128*1024);
   const fh=await fs.open(file,'r');
   try{
    const b=Buffer.alloc(st.size-from);
    await fh.read(b,0,b.length,from);
    const data=b.toString('utf8');
    if(/(?:fatal|exception|failed to load|\[erro?r?\])/i.test(data))code('module_error');
    if(/kokkbridge/i.test(data))code('bridge_reference');
   }finally{await fh.close()}
  }
  if(network!=='solo')return;
  const st=await fileState(consolePath);
  if(!st)return;
  if(st.size<at||prev&&st.ino!==prev.ino&& !flags.has('console'))at=0;
  if(st.size<=at)return;
  const file=await fs.open(consolePath,'r');
  try{
   const buf=Buffer.alloc(Math.min(st.size-at,512*1024));
   const {bytesRead}=await file.read(buf,0,buf.length,at);
   at+=bytesRead;
   if(bytesRead)code('console');
   const data=carry+buf.toString('utf8',0,bytesRead);
   carry=data.slice(-256);
   for(const [name,re] of checks)if(!flags.has(name)&&re.test(data))code(name);
  }finally{await file.close()}
 }
 function line(s){
  if(/^\S+ load entered/.test(s))code('bridge');
  if(/^\S+ HOST40 phase=/.test(s)){
   code('heartbeat');
   if(s.includes('map=de_dust2 '))code('dust2');
   if(s.includes('gate=1 '))code('gate');
   if(s.includes('local=1 '))code('local');
   if(s.includes('nav=1 '))code('nav');
   if(s.includes('phase=build '))code('build');
  }
  if(/^\S+ HOST40 (Стройка ·|выбор принят)/.test(s))code('accepted');
 }
 function message(){
  const has=k=>flags.has(k);
  if(has('accepted')||has('build'))return 'Режим подтверждён.';
  if(has('request'))return 'Игрок вошёл, подтверждения режима нет.';
  if(has('launch_error'))return 'Не удалось запустить процесс игры или сервера.';
  if(has('gameinfo_changed'))return 'Во время запуска изменилась запись MetaMod в gameinfo.gi.';
  if(has('password_error'))return 'CS2 отклонила пароль.';
  if(has('module_error'))return 'В журнале есть ошибка модуля.';
  if(has('map_error'))return 'CS2 сообщила об ошибке загрузки карты.';
  if(has('cfg_error'))return 'CS2 не прочитала конфиг запуска.';
  if(has('pure_error'))return 'CS2 сообщила о проверке файлов.';
  if(has('dust2')&&!has('gate'))return 'Dust II открылась, условия запуска режима не выполнены.';
  if(has('dust2')&&!has('local')&&!has('client_start'))return 'Dust II открылась, вход игрока не подтверждён.';
  if(has('dust2')&&role!=='build'&&!has('nav'))return 'Нет подтверждения BotNav.';
  if(has('dust2')&&has('client_start')&&!has('request'))return 'Сервер готов, вход клиента не подтверждён.';
  if(has('bridge')||has('runtime'))return 'Плагин запустился, Dust II не подтверждена.';
  if(has('disconnect'))return 'CS2 сообщила об отключении до запуска режима.';
  if(has('css'))return 'Есть записи CounterStrikeSharp, но нет ответа KokkBridge.';
  if(has('metamod'))return 'Есть записи MetaMod, но нет ответа KokkBridge.';
  return 'Нет ответа KokkBridge. Загрузка плагина не подтверждена.';
 }
 function report(){
  return ['KokkLauncher '+version+' | '+start,network+' / '+role+' / de_dust2',message(),[...flags].join(' ')||'prepared'].join('\r\n');
 }
 async function collect(){
  try{await scan()}catch{code('read_error')}
  return report();
 }
 return {code,line,collect,message,report,restored(){restored=true},confirmed:()=>flags.has('accepted')||flags.has('build')};
}
module.exports={diagnostic};
