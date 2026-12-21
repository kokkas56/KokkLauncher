const fs=require('node:fs/promises');
const path=require('node:path');
const profiles=require('./ai-profile.cjs');
const sessions=require('./private-session.cjs');
const roster=require('./roster.cjs');
const siegeLaunch=require('./siege-launch.cjs');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function recent(log,since){
 let h;try{h=await fs.open(log,'r');const {size}=await h.stat();const start=Math.max(0,size-128*1024);const b=Buffer.alloc(size-start);const {bytesRead}=await h.read(b,0,b.length,start);return b.subarray(0,bytesRead).toString('utf8').split(/\r?\n/).filter(line=>{const stamp=line.slice(0,line.indexOf(' '));return Number.isFinite(Date.parse(stamp))&&Date.parse(stamp)>=since;});}catch(e){if(e.code==='ENOENT'||e.code==='EBUSY')return [];throw e;}finally{if(h)await h.close();}
}
function ready(lines,map,sessionMode=false,workshopId=null,internalName=null){
 const ticks=lines.filter(l=>l.includes(' tick: '));
 const t=ticks.at(-1)||'';
 const starts=lines.filter(l=>l.includes(' map started: '));
 if(starts.length){const actual=starts.at(-1).split(' map started: ').at(-1).replaceAll('\\','/');if(map===siegeLaunch.MAP&&workshopId===siegeLaunch.WORKSHOP_ID){if(!siegeLaunch.matchesMap(actual)&&(!internalName||actual!==internalName))return false;}else if(actual!==map&&actual!==internalName&&(!workshopId||!actual.startsWith('workshop/'+workshopId+'/')))return false;}else if(workshopId)return false;
 if(!starts.length&&!lines.some(l=>l.includes(' load entered;')))return false;
 return sessions.readyMode(t,sessionMode)&&/\bcheats=True\b/.test(t)&&/\bnativeAI=True\b/.test(t)&&/\bcontrolling=0\b/.test(t)&&/\bgate=True\b/.test(t)&&/\bnav=True\b/.test(t);
}
function result(lines){
 const l=lines.find(l=>l.includes(' KOKK ALL ON:'));
 if(l)return {ok:/movement=True, economy=True/.test(l),message:l.slice(l.indexOf(' KOKK ALL ON:')+1)};
 const no=lines.find(l=>l.includes(' request denied: ')||l.includes(' KOKK ALL: local gate')||l.includes(' KOKK OFF:'));
 if(no)return {ok:false,message:no.slice(no.indexOf(' ')+1)};
 return null;
}
async function confirmRoster({settings,log,request,progress,signal,isRunning}){
 const p=roster.request(settings),sent=Date.now();
 let owned=false;
 try{
  await fs.writeFile(request,p.text,{flag:'wx'});owned=true;
  progress('ИИ: проверяю фактический состав CT '+p.ct+' / T '+p.t+'. Выбери команду в игре.');
  let accepted=false,lastCheck=0;
  while(!signal.aborted&&Date.now()-sent<115000){
   const r=roster.reply(await recent(log,sent),p);
   if(!r.pending){progress('ИИ: '+(r.ok?'состав подтверждён — ':'состав не подтверждён — ')+r.message);return r.ok;}
   accepted||=r.accepted;
   if(!accepted&&Date.now()-sent>15000){progress('ИИ: состав не подтверждён. Для проверки нужен Smart Bots 2.0.10 или новее.');return false;}
   if(Date.now()-lastCheck>5000){lastCheck=Date.now();if(!await isRunning())return false;}
   await delay(1000);
  }
  if(!signal.aborted)progress('ИИ: истекло время проверки состава. Проверь TAB и журнал KokkBridge.');
  return false;
 }catch(e){if(!signal.aborted)progress('ИИ: состав не подтверждён — '+e.message);return false;}
 finally{if(owned){try{const s=await fs.lstat(request);if(s.isFile()&&!s.isSymbolicLink()&&s.mtimeMs>=sent-5&&s.mtimeMs<=sent+2000&&(await fs.readFile(request,'utf8')).trim()===p.text)await fs.unlink(request);}catch{}}}
}
async function confirmSiege({log,request,progress,signal,isRunning}){
 const p=siegeLaunch.request(),sent=Date.now();let owned=false;
 try{
  if(signal.aborted||!await isRunning())return false;
  await fs.writeFile(request,p.text,{flag:'wx'});owned=true;
  progress('ИИ: Zombie Siege — запрос запуска. Автоматическое назначение CT и доступной толпы.');
  let accepted=false;
  while(!signal.aborted&&Date.now()-sent<80000){
   const r=siegeLaunch.reply(await recent(log,sent),p);accepted||=r.accepted;
   if(!r.pending){progress('ИИ: Zombie Siege — '+r.message);return r.ok;}
   if(!accepted&&Date.now()-sent>15000)break;
   if(!await isRunning())return false;
   await delay(1000);
  }
  if(!signal.aborted)progress('ИИ: Zombie Siege не подтверждён. Нужен Smart Bots 2.4.12+. Проверь kokk_runtime.log.');
  return false;
 }catch(e){if(!signal.aborted)progress('ИИ: Zombie Siege не подтверждён — '+e.message);return false;}
 finally{if(owned){try{const s=await fs.lstat(request);if(s.isFile()&&!s.isSymbolicLink()&&s.mtimeMs>=sent-5&&s.mtimeMs<=sent+2000&&(await fs.readFile(request,'utf8')).trim()===p.text)await fs.unlink(request);}catch{}}}
}
async function activate({game,map,workshopId=null,internalName=null,since,progress,signal,isRunning,privateLan=false,sessionMode=privateLan,onConfirmed=()=>{},profile=null,settings=null,siege=false,manualSiege=false}){
 const dir=path.join(game,'addons','counterstrikesharp','plugins','KokkBridge');
 const log=path.join(dir,'kokk_runtime.log'),request=path.join(dir,'kokk_request.txt');
 const until=Date.now()+(workshopId?180000:90000);
 const fallback=workshopId?'ИИ: карта не подтверждена. В меню CS2 открой консоль: '+(sessionMode==='solo'?'map_workshop ':'host_workshop_map ')+workshopId+(sessionMode==='solo'&&internalName?' '+internalName:'')+(manualSiege?' · после загрузки: sv_lan 1; sv_cheats 1; css_kokk_siege start':''):(manualSiege?'ИИ: карта не подтверждена. После загрузки введи css_kokk_siege start.':'ИИ: не подтверждён. На локальной карте введи css_kokk_all и css_kokk_status.');
 const packet=profile?profiles.request(profile):null;
 const requestText=packet?.text||'all';
 let owned=false,requestAt=0;
 try{
  while(Date.now()<until&&!signal.aborted){
   const lines=await recent(log,since);
   if(!owned&&ready(lines,map,sessionMode,workshopId,internalName)){
    await delay(1500);
    if(signal.aborted)return;
    const confirmed=await recent(log,since);
    if(!ready(confirmed,map,sessionMode,workshopId,internalName)||!await isRunning())continue;
    if(manualSiege){progress('ИИ: карта готова. Запрошено лобби осады. Если оно не появилось, введи css_kokk_siege lobby');onConfirmed();return;}
    if(siege&&!siegeLaunch.supported(confirmed)){progress('ИИ: для Zombie Siege обнови серверный мод до 2.4.12+; осада не запущена.');return;}
    requestAt=Date.now();
    try{await fs.writeFile(request,requestText,{flag:'wx'});owned=true;}catch(e){if(e.code==='EEXIST'){progress('ИИ: уже есть локальный запрос. Проверь css_kokk_status.');return;}throw e;}
    progress('ИИ: запрос полного пресета отправлен…');
   }
   if(owned){
    const fresh=await recent(log,requestAt);
    const reply=packet?profiles.reply(fresh,packet.id):result(fresh);
    if(reply){progress(reply.ok?(packet?'ИИ: профиль и полный пресет подтверждены.':'ИИ: полный пресет подтверждён плагином.'):'ИИ: '+(reply.applied?'профиль применён, но не все провайдеры доступны. ':'')+reply.message);if(reply.ok){if(siege){if(signal.aborted)return;if(!await confirmSiege({log,request,progress,signal,isRunning}))return;}else if(settings&&!signal.aborted)await confirmRoster({settings,log,request,progress,signal,isRunning});if(!signal.aborted)onConfirmed();}return;}
    if(Date.now()-requestAt>18000)break;
   }
   await delay(1000);
  }
  if(!signal.aborted)progress(packet?'ИИ: профиль не подтверждён. Нужен KokkBridge с поддержкой профилей; отключи профиль для старой версии.':fallback);
 }finally{
  if(owned){try{const st=await fs.stat(request);if(st.mtimeMs>=requestAt-5&&st.mtimeMs<=requestAt+2000&&(await fs.readFile(request,'utf8')).trim()===requestText)await fs.unlink(request);}catch(e){if(e.code!=='ENOENT'&&!signal.aborted)progress('ИИ: проверь оставшийся локальный запрос.');}}
 }
}
module.exports={ready,result,activate};
