'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const pack=require('./pack.cjs');

// Translate only known events. Do not copy console lines, account details or passwords.
const checks=[
 ['cfg',/\bKOKK_(?:SOLO_CFG_044|HOST_CFG_045|FENIX_410)\b/i],
 ['core_error',/CoreConfig file not found\.|Failed to parse CoreConfig file|Could not read ['"][^\r\n]{0,380}[\\/]configs[\\/]core(?:\.json)?['"]/i],
 ['core_loaded',/\bCoreConfig loaded\./i],
 ['system_error',/Failed to initialize GameSystem|Failed to initialize CounterStrikeSharp hooks/i],
 ['css_api_error',/Failed to load CSS API|Bootstrap::Run return failure|Get delegate failed/i],
 ['runtime_ok',/\.NET Runtime Initiali[sz]ed\./i],
 ['steam_error',/failed to (?:init(?:ialize)?|load).{0,80}steam(?:works|api|client)|steamapi_init.{0,30}failed|unable to (?:find|load).{0,45}steamclient/i],
 ['bind_error',/could(?:n.t| not) bind|unable to bind|failed to bind|address already in use|couldn.t allocate any server ip port/i],
 ['gamedata_error',/(?:failed|unable|error).{0,100}gamedata|gamedata.{0,80}(?:failed|timed out|error)/i],
 ['dotnet_error',/(?:failed|error|cannot|couldn.t|missing).{0,100}(?:hostfxr|coreclr|hostpolicy|.net runtime)|(?:hostfxr|coreclr).{0,80}(?:failed|not found|error)/i],
 ['plugin_error',/(?:failed|error|exception|unable).{0,100}kokkbridge|kokkbridge.{0,80}(?:failed|exception)/i],
 ['map',/\bde_dust2\b/i],
 ['metamod',/\bmetamod\b/i],
 ['css',/\bcounterstrikesharp\b/i],
 ['bridge',/\[KOKK BRIDGE\]/i],
 ['module_error',/(?:error|failed|unable|exception|cannot).{0,180}(?:metamod|counterstrikesharp|kokkbridge|hostfxr|botnav|botcontroller|server\.dll)|(?:metamod|counterstrikesharp|kokkbridge|hostfxr|botnav|botcontroller|server\.dll).{0,180}(?:error|failed|exception|unable)/i],
 ['cfg_error',/(?:couldn.t|failed|unable|cannot|missing).{0,120}kokk_host_/i],
 ['map_error',/(?:failed to (?:start|load) (?:map\b|server for map\b)|map load failed|missing map\b|unable to load map\b|invalid map\b|map ['\x22]?(?:maps[\\/])?de_dust2(?:\.vpk)?['\x22]? (?:was )?not found)/i],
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
async function diagnostic({game,network,role,version,log,map="de_dust2"}){
 const consolePath=path.join(game,'console.log'),start=new Date().toISOString();
 const prev=await fileState(consolePath),before=await componentLogs(game);
 let at=prev?.size||0,restored=false;const flags=new Set();
 const code=s=>flags.add(s);
 function reader(tag){
  let partial='';
  return chunk=>{
   if(!chunk.length)return;
   code(tag);
   const data=partial+chunk.toString('utf8');
   partial=data.slice(-256);
   for(const [name,re] of checks)if(!flags.has(name)&&re.test(data))code(name);
  };
 }
 const consoleReader=reader('console');
 function stage(){
  const has=k=>flags.has(k);
  if(has('heartbeat'))return has('dust2')?'Проверяю условия «Осады»':'Жду Dust II';
  if(has('runtime')||has('bridge'))return 'KokkBridge запущен, жду сигнал карты';
  if(has('core_error')&&!has('core_loaded'))return 'CounterStrikeSharp не прочитал core.json';
  if(has('runtime_ok'))return '.NET запущен, жду KokkBridge';
  if(has('core_loaded'))return 'Настройки CounterStrikeSharp загружены, жду KokkBridge';
  if(has('cfg'))return 'Конфиг выполнен, жду KokkBridge';
  if(has('dotnet_loaded'))return 'Загружен .NET, жду KokkBridge';
  if(has('css_loaded')||has('css'))return 'Запуск CounterStrikeSharp';
  if(has('metamod_loaded')||has('metamod'))return 'Запуск MetaMod';
  if(has('server_loaded'))return 'Загружен сервер CS2';
  if(has('engine_loaded')||has('console')||has('output'))return 'Запуск движка CS2';
  return 'Жду ответ процесса CS2';
 }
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
    for(const [key,re] of checks)if((key.endsWith('_error')||key==='core_loaded'||key==='runtime_ok')&&re.test(data))code(key);
   }finally{await fh.close()}
  }
  if(network!=='solo'&&network!=='local')return;
  const st=await fileState(consolePath);
  if(!st)return;
  if(st.size<at||prev&&st.ino!==prev.ino&& !flags.has('console'))at=0;
  if(st.size<=at)return;
  const file=await fs.open(consolePath,'r');
  try{
   const buf=Buffer.alloc(Math.min(st.size-at,512*1024));
   const {bytesRead}=await file.read(buf,0,buf.length,at);
   at+=bytesRead;
   consoleReader(buf.subarray(0,bytesRead));
  }finally{await file.close()}
 }
 function line(s){
  const model=/^\S+ fort410 (fallback |stock )?(wood|metal|stakes|sandbags|embrasure|ammo|light)(?: custom| |$)/.exec(s);
  if(model)code(model[2]+'_'+(model[1]?.trim()||'custom'));
  const dims=/^\S+ fort410 size (wood|metal|stakes|sandbags|embrasure|ammo|light) ([\d.x]{1,32}) x([\d.]{1,12})$/.exec(s);
  if(dims)code(dims[1]+'='+dims[2]+'*'+dims[3]);
  if(role==='fenix'&&/^\S+ HOST40 phase=fenix map=\S+ private=1 .*local=1 .*gate=1 /.test(s))code('accepted');
  if(/^\S+ fort49 \w+ custom/.test(s))code('model_spawned');
  if(/^\S+ fort49 stock/.test(s))code('stock_spawned');
  if(/^\S+ fort49 fallback/.test(s))code('model_rejected');
  if(/^\S+ shield:/.test(s))code('shield_error');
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
  if(has('accepted')||has('build'))return role==='fenix'?'Стройка в тренировке подтверждена.':'Режим подтверждён.';
  if(has('request'))return 'Игрок вошёл, подтверждения режима нет.';
  if(has('launch_error'))return 'Не удалось запустить процесс игры или сервера.';
  if(has('gameinfo_changed'))return 'Во время запуска изменилась запись MetaMod в gameinfo.gi.';
  if(has('core_error')&&!has('core_loaded'))return 'CounterStrikeSharp не удалось прочитать configs/core.json.';
  if(has('system_error'))return 'Ошибка запуска игрового модуля CounterStrikeSharp.';
  if(has('css_api_error'))return 'Ошибка загрузки API CounterStrikeSharp.';
  if(has('bind_error'))return 'Сервер сообщил об ошибке привязки порта.';
  if(has('steam_error'))return 'Сервер сообщил об ошибке запуска Steam API.';
  if(has('gamedata_error'))return 'Ошибка загрузки данных модулей CS2.';
  if(has('dotnet_error'))return 'Не удалось запустить среду .NET.';
  if(has('plugin_error'))return 'Ошибка загрузки KokkBridge.';
  if(has('password_error'))return 'CS2 отклонила пароль.';
  if(has('module_error'))return 'В журнале есть ошибка модуля.';
  if(has('map_error'))return 'CS2 сообщила об ошибке загрузки карты.';
  if(has('cfg_error'))return 'CS2 не прочитала конфиг запуска.';
  if(has('pure_error'))return 'CS2 сообщила о проверке файлов.';
  if(role==='fenix'&&has('heartbeat')&&!has('gate'))return 'Не подтверждены условия приватной тренировки FENIX.';
  if(role==='fenix'&&has('heartbeat')&&!has('local'))return 'Жду входа хоста в тренировку FENIX.';
  if(has('dust2')&&!has('gate'))return 'Dust II открылась, условия запуска режима не выполнены.';
  if(has('dust2')&&!has('local')&&!has('client_start'))return 'Dust II открылась, вход игрока не подтверждён.';
  if(has('dust2')&&role!=='fenix'&&role!=='build'&&!has('nav'))return 'Нет подтверждения BotNav.';
  if(has('dust2')&&has('client_start')&&!has('request'))return 'Сервер готов, вход клиента не подтверждён.';
  if(has('bridge')||has('runtime'))return 'Плагин запустился, Dust II не подтверждена.';
  if(has('disconnect'))return 'CS2 сообщила об отключении до запуска режима.';
  if(has('dotnet_loaded'))return 'Среда .NET загружена. Нет ответа KokkBridge.';
  if(has('css_loaded'))return 'CounterStrikeSharp загружен. Запуск .NET не подтверждён.';
  if(has('metamod_loaded'))return 'MetaMod загружен. Нет подтверждения CounterStrikeSharp.';
  if(has('css'))return 'Есть записи CounterStrikeSharp, но нет ответа KokkBridge.';
  if(has('metamod'))return 'Есть записи MetaMod, но нет ответа KokkBridge.';
  if(has('server_loaded')||has('cfg'))return 'Сервер запустился. Нет подтверждения MetaMod.';
  if(has('engine_loaded'))return 'Движок загружен. Нет подтверждения запуска сервера.';
  if(has('server_timeout'))return 'За 90 секунд сервер не подтвердил готовность.';
  return 'Нет ответа KokkBridge. Загрузка плагина не подтверждена.';
 }
 function report(){
  return ['KokkLauncher '+version+' | '+start,network+' / '+role+' / '+map+' · '+Math.max(0,Math.floor((Date.now()-Date.parse(start))/1000))+' с',message(),[...flags].join(' ')||'prepared'].join('\r\n');
 }
 async function collect(){
  try{await scan()}catch{code('read_error')}
  return report();
 }
 return {code,line,collect,message,report,reader,stage,restored(){restored=true},confirmed:()=>flags.has('accepted')||flags.has('build')};
}
module.exports={diagnostic};
