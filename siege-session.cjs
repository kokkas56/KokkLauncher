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
async function startSession({setup,role,launchServer,launchClient,hasClient,notify,done,delay=sleep,now=Date.now}){
 const child=launchServer(setup);
 await new Promise((ok,fail)=>{child.once('spawn',ok);child.once('error',fail)});
 const cursor={at:0,partial:''};
 const session={stopping:false,ready:false,joined:false,role,setup,child};
 let connected=false,lastPing=now(),since=now(),lastCheck=now(),lastLocal=0,stopped=false,seen=false,missing=0;
 const closed=new Promise(resolve=>child.once('exit',()=>{stopped=true;resolve()}));
 session.stop=async()=>{
  if(session.stopping||stopped)return;
  session.stopping=true;
  await setup.command('exit').catch(()=>{});
  await Promise.race([closed,sleep(4000)]);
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
     const status=heartbeat(line);
     if(!status){
      const report=line.match(/^\S+ HOST40 (?!phase=)(.+)/);
      if(report)notify(report[1].slice(0,200));
      continue;
     }
     lastPing=now();
     if(!session.ready){
      if(role!=='build'&&!status.nav){if(now()-since>90000)throw Error('BotNav не загружен. Проверь журнал сервера.');continue}
      session.ready=true;
      notify('Dust II готова. Запускаю CS2 через Steam…');
      await fs.writeFile(setup.joinFile,setup.join,{flag:'wx'});
      await launchClient(setup.clientArgs);
      since=now();
     }
     if(status.local){
      lastLocal=now();
      if(!session.joined){
       await fs.rm(setup.joinFile,{force:true});
       if(!connected||status.phase==='waiting')await setup.command(session.role);
       connected=session.joined=true;
       notify('Вход подтверждён. Запускаю режим…');
      }
     }else if(session.joined&&now()-lastLocal>10000){
      session.joined=false;notify('Чтобы вернуться, нажми «Копировать вход».');
     }
    }
    if(!session.ready&&now()-since>90000)throw Error('Сервер не подтвердил готовность. Открой журнал «Осады».');
    if(session.ready&&now()-lastPing>30000)throw Error('Плагин перестал отвечать. Проверь журнал «Осады».');
    if(session.ready&&now()-lastCheck>=3000){
     lastCheck=now();
     const running=await hasClient(child.pid);
     if(running===true){seen=true;missing=0}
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
   if(!stopped)await session.stop();
   await closed;
   try{await setup.clean()}catch{outcome+=' Проверь очистку временного конфига.'}
   done(outcome);
  }
 }
 session.finished=monitor();
 return session;
}
module.exports={startSession,readLog};
