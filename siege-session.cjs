'use strict';
const fs=require('node:fs/promises'),{setTimeout:sleep}=require('node:timers/promises');
const {heartbeat}=require('./siege-server.cjs');
async function readLog(file,cursor){
 let fh;
 try{fh=await fs.open(file,'r')}catch(e){if(e.code==='ENOENT')return [];throw e}
 try{
  const {size}=await fh.stat();
  if(size<cursor.at){cursor.at=0;cursor.partial=''}
  if(size===cursor.at)return [];
  const bytes=Buffer.alloc(Math.min(size-cursor.at,256*1024));
  const result=await fh.read(bytes,0,bytes.length,cursor.at);
  cursor.at+=result.bytesRead;
  const lines=(cursor.partial+bytes.toString('utf8',0,result.bytesRead)).split('\n');
  cursor.partial=lines.pop().slice(-1024);
  return lines;
 }finally{await fh.close()}
}
async function startSolo({setup,role,launchClient,hasClient,notify,done,delay,now}){
 const cursor={at:0,partial:''},since=now();
 const session={setup,role,ready:false,joined:false};
 const diag=setup.diag;
 session.switch=async next=>{
  if(!session.joined)throw Error('Дождись входа на карту');
  await setup.command(next);session.role=next;
 };
 await launchClient(setup.clientArgs);
 async function monitor(){
  let seen=false,misses=0,hinted=false,nextRequest=0,mapSince=null,outcome=setup.fenix?'Тренировка FENIX завершена.':'CS2 закрыта. Соло завершено.';
  for(;;){
   const running=await hasClient(-1).catch(()=>null);
   if(running){if(!seen&&!session.joined)notify('Клиент CS2 запущен. Жду входа на '+(setup.selection?.map||'Dust II')+'…');seen=true;misses=0;diag?.code('cs2')}
   if(running===false){
    if(seen&&++misses>=3)break;
    if(!seen&&now()-since>120000){outcome='Steam не запустил CS2. Проверь вход и обновления игры.';break}
   }
   try{
    for(const line of await readLog(setup.log,cursor)){
     setup.diag?.line(line);
     if(setup.fenix&&/^\S+ FENIX411 map_end\s*$/.test(line)){
      session.joined=false;nextRequest=0;mapSince=null;
     }
     const status=heartbeat(line,setup.selection);
     if(setup.fenix&&setup.selection?.workshopId){
      const mismatch=/^\S+ HOST40 phase=\w+ map=(\S+) private=1 players=\d+ local=1 nav=[01] gate=1 director=[01]\s*$/.exec(line);
      if(mismatch){
       const name=mismatch[1].toLowerCase();
       diag?.code(status?'workshop_match':name==='de_dust2'?'workshop_day':/^lobby|^background|^menu/.test(name)?'workshop_menu':/^workshop[\\/]/.test(name)?'workshop_other_id':'workshop_other_name');
      }
     }
     if(!status){
      const report=line.match(/^\S+ HOST40 (?!phase=)(.+)/);
      if(report)notify(report[1].slice(0,200));
      continue;
     }
     seen=true;
     if(setup.fenix&&!status.local){
      // A server heartbeat alone is not proof that the listen client joined.
      mapSince??=now();
      continue;
     }
     if(!session.ready){await diag?.collect();await setup.ready();diag?.restored();session.ready=true}
     if(setup.fenix){
      if(status.local&&status.phase==='fenix'){
       if(!session.joined){session.joined=true;notify('FENIX · '+setup.selection.map+' · F6 меню · !build покупки · !ghost полёт · если F6 не работает, скопируй перезапуск FENIX')}
      }else if(status.local&&status.phase==='waiting'&&now()>=nextRequest){
       nextRequest=now()+6000;session.joined=false;
       await setup.command('fenix');diag?.code('request');
      }
      continue;
     }
     if(!session.joined&&status.local&&(session.role==='build'||status.nav)){
      await setup.command(session.role);diag?.code('request');session.joined=true;
      notify('Dust II загружена. Для завершения соло закрой CS2.');
     }
    }
   }catch(e){if(!hinted){notify('Проверь журнал «Осады». '+e.message);hinted=true}}
   if(!session.joined&&!hinted&&(now()-since>45000||mapSince!==null&&now()-mapSince>=12000)){
    hinted=true;await diag?.collect();
    notify(setup.fenix?(diag?.message()||'Жду подтверждения стройки.')+' Если CS2 в меню, нажми «Команда для консоли» в блоке FENIX.':(diag?.message()||'Жду входа на Dust II.')+' Если ты в меню, нажми «Команда для консоли» или после выхода выбери «Соло · отдельный сервер».');
   }
   await delay(1100);
  }
  await diag?.collect();
  if(diag&&seen&&!diag.confirmed())outcome=diag.message()+(setup.fenix?' Проверь отчёт тренировки.':' Попробуй «Соло · отдельный сервер».');
  try{await setup.clean()}catch(e){outcome+=' Восстановление файлов при следующем запуске. '+e.message}
  await done(outcome);
 }
 session.finished=monitor();
 return session;
}
async function startSession({setup,role,launchServer,launchClient,hasClient,notify,done,delay=sleep,now=Date.now,inspect=require('./siege-host.cjs').inspectHost}){
 if(setup.solo)return startSolo({setup,role,launchClient,hasClient,notify,done,delay,now});
 const child=launchServer(setup);
 await new Promise((ok,fail)=>{child.once('spawn',ok);child.once('error',fail)});
 setup.diag?.code('server');
 const cursor={at:0,partial:''};
 const session={stopping:false,ready:false,joined:false,role,setup,child};
 let attempts=0,nextRequest=0,connected=false,lastPing=now(),since=now(),lastCheck=now(),lastLocal=0,stopped=false,seen=false,missing=0;
 let nextView=since+2500,nextProbe=since+2500;
 const closed=new Promise(resolve=>child.once('exit',code=>{
  stopped=true;
  if(!session.stopping)setup.diag?.code(Number.isInteger(code)?'server_exit_'+code:'server_interrupted');
  resolve();
 }));
 session.stop=async()=>{
  if(session.stopping||stopped)return;
  session.stopping=true;
  await setup.command('exit').catch(()=>{});
  await Promise.race([closed,sleep(4000,undefined,{ref:false})]);
  if(!stopped)child.kill();
 };
 session.switch=async next=>{
  if(!session.joined||session.stopping)throw Error('Дождись входа на карту');
  await setup.command(next);session.role=next;
 };
 async function monitor(){
  let outcome='Сервер остановлен';
  try{
   while(!stopped&&!session.stopping){
    for(const line of await readLog(setup.log,cursor)){
     if(stopped||session.stopping)break;
     setup.diag?.line(line);
     if(setup.fenix&&/^\S+ FENIX420 failed /.test(line))throw Error('Сервер отклонил конфиг FENIX. Проверь fenix_kokk.cfg и отчёт.');
     if(setup.fenix&&/^\S+ FENIX411 map_end/.test(line)){session.joined=false;attempts=nextRequest=0;lastPing=now()}
     const status=heartbeat(line,setup.selection);
     if(!status){
      const report=line.match(/^\S+ HOST40 (?!phase=)(.+)/);
      if(report)notify(report[1].slice(0,200));
      continue;
     }
     lastPing=now();
     if(!session.ready){
      if(role!=='build'&&!setup.fenix&&!status.nav){if(now()-since>90000)throw Error('BotNav не загружен. Проверь журнал сервера.');continue}
      await setup.diag?.collect();await setup.ready();setup.diag?.restored();
      if(stopped||session.stopping)break;
      session.ready=true;
      notify((setup.selection?.map||'Dust II')+' готова. Запускаю CS2 через Steam…');
      await fs.writeFile(setup.joinFile,setup.join,{flag:'wx'});
      if(stopped||session.stopping)break;
      await launchClient(setup.clientArgs);setup.diag?.code('client_start');
      since=now();
     }
     if(status.local){
      lastLocal=now();
      if(setup.fenix){
       if(!connected){await fs.rm(setup.joinFile,{force:true});connected=true}
       if(status.phase==='fenix'){
        if(!session.joined){session.joined=true;attempts=0;notify('FENIX · '+setup.selection.map+' · отдельный сервер · F6 меню хоста · !build стройка · !ghost полёт')}
       }else if(status.phase==='waiting'&&now()>=nextRequest){
        if(attempts>=3)throw Error('Сервер не подтвердил FENIX. Скопируй отчёт.');
        attempts++;nextRequest=now()+8000;session.joined=false;
        await setup.command('fenix');setup.diag?.code('request');notify('Хост вошёл. Применяю настройки FENIX…');
       }
      }else if(!session.joined){
       await fs.rm(setup.joinFile,{force:true});
       if(!connected||status.phase==='waiting')await setup.command(session.role);
       setup.diag?.code('request');connected=session.joined=true;
       notify('Вход подтверждён. Запускаю режим…');
      }
     }else if(session.joined&&now()-lastLocal>10000){
      session.joined=false;notify('Чтобы вернуться, нажми «Копировать вход».');
     }
    }
    if(stopped||session.stopping)break;
    if(!session.ready&&setup.diag&&now()>=nextView&&now()-since<(setup.selection?.workshopId?240000:90000)){
     const dt=Math.floor((now()-since)/1000);
     if(now()>=nextProbe){
      nextProbe=now()+15000;
      await inspect(child,setup.diag);
     }
     if(stopped||session.stopping)break;
     await setup.diag.collect();
     if(stopped||session.stopping)break;
     notify(setup.diag.stage()+' · '+dt+' из '+(setup.selection?.workshopId?240:90)+' с');
     nextView=now()+4000;
    }
    if(!session.ready&&now()-since>=(setup.selection?.workshopId?240000:90000)){
     setup.diag?.code('server_timeout');
     throw Error('Сервер не подтвердил готовность. Открой журнал «Осады».');
    }
    if(session.ready&&now()-lastPing>30000)throw Error('Плагин перестал отвечать. Проверь журнал «Осады».');
    if(session.ready&&now()-lastCheck>=3000){
     lastCheck=now();
     const running=await hasClient(child.pid);
     if(running===true){if(!seen){setup.diag?.code('cs2');if(!session.joined)notify('Сервер готов. Клиент CS2 запущен. Жду входа на '+(setup.selection?.map||'Dust II')+'…')}seen=true;missing=0}
     if(seen&&running===false&&++missing>=2){outcome='CS2 закрыта. Сервер остановлен.';break}
     if(!connected&&now()-since>30000&&!session.hinted){
      session.hinted=true;notify('Если CS2 осталась в меню, нажми «Копировать вход» и вставь в консоль игры.');
     }
     if(!connected&&now()-since>240000)throw Error('Вход не подтверждён за 4 минуты. Проверь Steam и журнал.');
    }
    await delay(800);
   }
   if(stopped&&!session.stopping)outcome='Процесс сервера завершился. Проверь журнал «Осады».';
  }catch(e){outcome=e.message}
  finally{
   if(!stopped){
    if(session.stopping)setup.diag?.code('manual_stop');
    await session.stop();
   }
   await closed;
   await setup.diag?.collect();
   if(setup.diag&&!session.ready&&outcome!=='Сервер остановлен')outcome='Сервер остановлен. '+setup.diag.message()+' Нажми «Скопировать отчёт».';
   try{await setup.clean()}catch(e){outcome+=' Восстановление файлов при следующем запуске. '+e.message}
   await done(outcome);
  }
 }
 session.finished=monitor();
 return session;
}
module.exports={startSession,readLog};
