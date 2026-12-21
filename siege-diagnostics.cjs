'use strict';
const fs=require('node:fs/promises'),path=require('node:path');
const pack=require('./pack.cjs');

// Translate only known events. Do not copy console lines, account details or passwords.
const checks=[
 ['cfg',/\bKOKK_(?:SOLO_CFG_044|HOST_CFG_045|FENIX_41[012])\b/i],
 ['fenix_end',/\bKOKK_FENIX_END_412\b/],
 ['f6_bind',/\bKOKK_F6_BIND_412\b/],
 ['fenix_unknown',/unknown command.{0,12}fenix_menu\b/i],
 ['guard_cfg',/\bKOKK_GUARD_411\b/i],
 ['server_full',/NETWORK_DISCONNECT_REJECT_SERVERFULL\b|server is full\b/i],
 ['lan_reject',/NETWORK_DISCONNECT_REJECT_LANRESTRICT\b/i],
 ['lobby_reject',/NETWORK_DISCONNECT_(?:REJECT_NOLOBBY|DIRECT_CONNECT_RESERVATION|REJECT_INVALIDRESERVATION)\b/i],
 ['join_timeout',/NETWORK_DISCONNECT_(?:CONNECT_REQUEST_TIMEDOUT|TIMEDOUT|REMOTE_TIMEOUT_CONNECTING)\b/i],
 ['map_mismatch',/NETWORK_DISCONNECT_CLIENT_(?:NO_MAP|DIFFERENT_MAP|UNABLE_TO_CRC_MAP)\b/i],
 ['client_mismatch',/NETWORK_DISCONNECT_(?:PURESERVER_MISMATCH|PURESERVER_CLIENTEXTRA|CLIENT_CONSISTENCY_FAIL)\b/i],
 ['host_disconnect',/\[Client\]\s+Disconnecting from server:\s*NETWORK_DISCONNECT_(?!LOOPDEACTIVATE|LOOP_LEVELLOAD_ACTIVATE|RECONNECTION|DISCONNECT_BY_USER)\w+/i],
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
 ['cfg_error',/(?:couldn.t|failed|unable|cannot|missing).{0,120}kokk_(?:host|join)_/i],
 ['map_error',/(?:failed to (?:start|load) (?:map\b|server for map\b)|map load failed|missing map\b|unable to load map\b|invalid map\b|map ['\x22]?(?:maps[\\/])?de_dust2(?:\.vpk)?['\x22]? (?:was )?not found)/i],
 ['disconnect',/network_discon|disconnect(?:ed|ing) from server|disconnect reason|rejected by server/i],
 ['password_error',/NETWORK_DISCONNECT_(?:REJECT_BADPASSWORD|BAD_SERVER_PASSWORD)\b|bad password|invalid password|password incorrect|password refused/i],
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
 let at=prev?.size||0,restored=false,peerIssue=null;const flags=new Set();
 const code=s=>{
  if(s==='host_map_end'||s==='host_peer_full')peerIssue=null;
  if(s==='host_map_end')flags.delete('host_peer_full');
  if(s.startsWith('workshop_'))for(const k of ['workshop_menu','workshop_day','workshop_other_name','workshop_other_id','workshop_match'])flags.delete(k);
  if(s==='host_map_end'||s==='host_local_full'&&flags.has('host_map_end')){
   for(const k of ['local','host_map_end','host_local_full','request','accepted','drop_after_join','drop_before_join','workshop_match','workshop_other_id','workshop_other_name','workshop_menu','workshop_day'])flags.delete(k);
  }
  if(s==='local'||s==='host_local_full')flags.delete('host_map_end');
  if(s.startsWith('workshop_')&&s!=='workshop_match')flags.delete('accepted');
  return flags.add(s);
 };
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
  if(network!=='solo'&&network!=='local'&&role!=='fenix')return;
  const st=await fileState(consolePath);
  if(!st)return;
  if(st.size<at||prev&&st.ino!==prev.ino&& !flags.has('console'))at=0;
  if(st.size<=at)return;
  const file=await fs.open(consolePath,'r');
  try{
   // A busy startup can add megabytes before the first status report.
   // Prefer recent disconnects to the oldest shader messages.
   if(role==='fenix')at=Math.max(at,st.size-2*1024*1024);
   const buf=Buffer.alloc(Math.min(st.size-at,role==='fenix'?2*1024*1024:512*1024));
   const {bytesRead}=await file.read(buf,0,buf.length,at);
   at+=bytesRead;
   consoleReader(buf.subarray(0,bytesRead));
  }finally{await file.close()}
 }
 function line(s){
  s=s.trimEnd();
  const mode=/^\S+ tick: lan=(True|False)\b/.exec(s);
  if(mode){
   flags.delete('sv_lan_1');flags.delete('sv_lan_0');
   code(mode[1]==='True'?'sv_lan_1':'sv_lan_0');
  }
  if(role==='fenix'){
   const ai=/^\S+ TACTICS424 (active|retake|scan|hop|throw|turret|ct_site|gun_shot|gun_hit|gun_hunt|shell_fire|shell_burst|shell_hit|shell_lost)$/.exec(s);
   if(ai)code('ai_'+ai[1]);
   const applied=/^\S+ FENIX420 applied menu=([01]) ignored=(\d+)$/.exec(s);
   if(applied){code('server_rules');code(applied[1]==='1'?'server_menu':'no_menu');if(+applied[2])code('rules_skipped')}
   if(/^\S+ FENIX420 failed /.test(s))code('rules_failed');
   if(/^\S+ FENIX420 menu$/.test(s))code('menu_used');
   const event=/^\S+ FENIX411 (connect|local_full|peer_full|identity_unknown|map_end)\s*$/.exec(s);
   if(event)code('host_'+event[1]);
   const drop=/^\S+ FENIX411 drop (local|peer|unknown) (\d{1,3}) ([01])\s*$/.exec(s);
   if(drop&&Number(drop[2])<=164){
    const reason=Number(drop[2]);
    code(drop[1]+'_drop_'+reason);
    if(drop[1]==='peer'&&drop[3]==='0')peerIssue=require('./guest-report.cjs').reason('Disconnect reason: '+reason)||null;
    if(drop[1]==='local'){
     code(drop[3]==='1'?'drop_after_join':'drop_before_join');
     const detail=({49:'password_error',134:'password_error',135:'server_full',133:'lan_reject',72:'join_timeout',129:'lobby_reject',136:'lobby_reject',50:'lobby_reject',43:'client_mismatch',44:'client_mismatch',62:'client_mismatch',63:'map_mismatch',64:'map_mismatch',65:'map_mismatch'})[reason];
     if(detail)code(detail);
    }
   }
   const state=/^\S+ HOST40 phase=\w+ map=\S+ private=([01]) players=(\d+) local=0 /.exec(s);
   if(state){
    code(state[1]==='1'?'private_ok':'private_wait');
    code(state[2]==='0'?'empty_map':'no_local_player');
   }
  }
  const model=/^\S+ fort(?:41[0123]|425) (fallback |stock )?(wood|metal|stakes|sandbags|embrasure|ammo|light|deck|stairs|ladder|door|low|narrow|closed|leaf|mine|turret|mortar)(?: custom| |$)/.exec(s);
  if(model)code(model[2]+'_'+(model[1]?.trim()||'custom'));
  const dims=/^\S+ fort(?:41[0123]|425) size (wood|metal|stakes|sandbags|embrasure|ammo|light|deck|stairs|ladder|door|low|narrow|closed|leaf|mine|turret|mortar) ([\d.x]{1,32}) x([\d.]{1,12})(?: axis=([xy]))?$/.exec(s);
  if(dims)code(dims[1]+'='+dims[2]+'*'+dims[3]+(dims[4]?'_'+dims[4]:''));
  const failure=/^\S+ fort(?:41[0123]|425) fallback (wood|metal|stakes|sandbags|embrasure|ammo|light|deck|stairs|ladder|door|low|narrow|closed|leaf|mine|turret|mortar) (unexpected model|missing hull|invalid model|scale not applied|spawn bespoke)$/.exec(s);
  if(failure)code(failure[1]+'_'+failure[2].replaceAll(' ','_'));
  if(role==='fenix'&&/^\S+ HOST40 phase=fenix map=\S+ private=1 .*local=1 .*gate=1 /.test(s))code('accepted');
  if(/^\S+ fort49 \w+ custom/.test(s))code('model_spawned');
  if(/^\S+ fort49 stock/.test(s))code('stock_spawned');
  if(/^\S+ fort49 fallback/.test(s))code('model_rejected');
  if(/^\S+ guest catalog (?:fallback|unavailable|poll)/.test(s))code('guest_catalog_fallback');
  const obstacle=/^\S+ fort (detour|breach) slot=\d+ id=\d+/.exec(s);
  if(obstacle)code('fort_'+obstacle[1]);
  if(/^\S+ spirit end (clear|embedded)$/.test(s))code(s.endsWith('clear')?'ghost_clear':'ghost_in_wall');
  if(/^\S+ spirit fade /.test(s))code('ghost_fade_error');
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
  if(role==='fenix'&&has('accepted')&&peerIssue)return 'Стройка подтверждена. Гость не вошёл. '+require('./guest-report.cjs').messages[peerIssue];
  if(role==='fenix'&&has('accepted')){
   if(has('server_rules'))return 'Стройка подтверждена. Сервер обработал FENIX.'+(has('rules_skipped')?' Часть команд пропущена.':'')+(has('server_menu')?' Меню хоста на F6.':' В CFG нет меню F6.');
   if(has('fenix_unknown'))return 'Стройка подтверждена. CS2 не распознала fenix_menu. Перезапусти FENIX.';
   return has('f6_bind')?'Стройка подтверждена. Выполнена строка привязки F6.':has('fenix_end')?'Стройка подтверждена. Конфиг выполнен, проверь F6.':'Стройка подтверждена. Нет отметки о завершении конфига FENIX.';
  }
  if(has('rules_failed'))return 'Ошибка обработки настроек FENIX на сервере.';
  if(has('accepted')||has('build'))return 'Режим подтверждён.';
  if(role==='fenix'){
   if(has('password_error'))return 'CS2 отклонила пароль тренировки. Повтори вход командой хоста.';
   if(has('server_full'))return 'CS2 сообщила, что нет свободного места для подключения.';
   if(has('lan_reject'))return 'CS2 отклонила подключение из-за ограничений локальной сети.';
   if(has('lobby_reject'))return 'CS2 отклонила вход из-за лобби или брони места. Выйди из лобби и повтори запуск.';
   if(has('map_mismatch'))return 'CS2 не нашла карту или обнаружила другую версию карты.';
   if(has('client_mismatch'))return 'CS2 отклонила подключение при проверке файлов.';
   if(has('join_timeout'))return 'CS2 не дождалась ответа при входе на карту.';
   if(has('drop_before_join'))return 'CS2 отключила хоста до завершения входа на карту.';
   if(has('host_disconnect')||has('drop_after_join'))return 'Клиент CS2 отключился до подтверждения стройки.';
   if(has('workshop_day'))return 'Загружен обычный Dust II. Ожидаю выбранную карту Мастерской.';
   if(has('workshop_menu'))return 'CS2 вернулась в меню. Используй «Команда для консоли» для повторного запуска карты.';
   if(has('workshop_other_id'))return 'CS2 запустила другой пакет Мастерской.';
   if(has('workshop_other_name'))return 'Вход подтверждён, но имя карты не совпало с выбранной картой Мастерской.';
   if(has('host_map_end'))return 'Карта закрылась до подтверждения стройки.';
   if(has('no_local_player')&&!has('local'))return 'На карте есть игроки, но KokkBridge не распознал локального хоста.';
   if(has('empty_map')&&has('gate')&&!has('local'))return 'Карта запущена, но игрок ещё не вошёл.';
  }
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
  if(has('bridge')||has('runtime'))return 'Плагин запустился, загрузка карты не подтверждена.';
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
  const summary=[...flags];
  if(role==='fenix'&&!flags.has('server_rules')&&!flags.has('console')&&flags.has('cs2'))summary.push('no_new_console');
  return ['KokkLauncher '+version+' | '+start,network+' / '+role+' / '+map+' · '+Math.max(0,Math.floor((Date.now()-Date.parse(start))/1000))+' с',message(),summary.join(' ')||'prepared'].join('\r\n');
 }
 async function collect(){
  try{await scan()}catch{code('read_error')}
  return report();
 }
 return {code,line,collect,message,report,reader,stage,restored(){restored=true},confirmed:()=>flags.has('accepted')||flags.has('build')};
}
module.exports={diagnostic};
