const fs=require('node:fs/promises');
const path=require('node:path');
const profiles=require('./ai-profile.cjs');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function recent(log,since){
 let h;try{h=await fs.open(log,'r');const {size}=await h.stat();const start=Math.max(0,size-128*1024);const b=Buffer.alloc(size-start);const {bytesRead}=await h.read(b,0,b.length,start);return b.subarray(0,bytesRead).toString('utf8').split(/\r?\n/).filter(line=>{const stamp=line.slice(0,line.indexOf(' '));return Number.isFinite(Date.parse(stamp))&&Date.parse(stamp)>=since;});}catch(e){if(e.code==='ENOENT'||e.code==='EBUSY')return [];throw e;}finally{if(h)await h.close();}
}
function ready(lines,map,privateLan=false){
 const ticks=lines.filter(l=>l.includes(' tick: '));
 const t=ticks.at(-1)||'';
 const starts=lines.filter(l=>l.includes(' map started: '));
 if(starts.length&&!starts.at(-1).endsWith(' map started: '+map))return false;
 if(!starts.length&&!lines.some(l=>l.includes(' load entered;')))return false;
 return /\blan=True\b/.test(t)&&/\bcheats=True\b/.test(t)&&/\bnativeAI=True\b/.test(t)&&(privateLan?(/\bprivateLan=True\b/.test(t)&&/\bhumans=[1-9][0-9]*\b/.test(t)):(/\bhumans=1\b/.test(t)&&/\bnonlocal=0\b/.test(t)&&!/\bprivateLan=True\b/.test(t)))&&/\bcontrolling=0\b/.test(t)&&/\bgate=True\b/.test(t)&&/\bnav=True\b/.test(t);
}
function result(lines){
 const l=lines.find(l=>l.includes(' KOKK ALL ON:'));
 if(l)return {ok:/movement=True, economy=True/.test(l),message:l.slice(l.indexOf(' KOKK ALL ON:')+1)};
 const no=lines.find(l=>l.includes(' request denied: ')||l.includes(' KOKK ALL: local gate')||l.includes(' KOKK OFF:'));
 if(no)return {ok:false,message:no.slice(no.indexOf(' ')+1)};
 return null;
}
async function activate({game,map,since,progress,signal,isRunning,privateLan=false,onConfirmed=()=>{},profile=null}){
 const dir=path.join(game,'addons','counterstrikesharp','plugins','KokkBridge');
 const log=path.join(dir,'kokk_runtime.log'),request=path.join(dir,'kokk_request.txt');
 const until=Date.now()+90000;
 const fallback='ИИ: не подтверждён. На локальной карте введи css_kokk_all и css_kokk_status.';
 const packet=profile?profiles.request(profile):null;
 const requestText=packet?.text||'all';
 let owned=false,requestAt=0;
 try{
  while(Date.now()<until&&!signal.aborted){
   const lines=await recent(log,since);
   if(!owned&&ready(lines,map,privateLan)){
    await delay(1500);
    if(signal.aborted)return;
    const confirmed=await recent(log,since);
    if(!ready(confirmed,map,privateLan)||!await isRunning())continue;
    requestAt=Date.now();
    try{await fs.writeFile(request,requestText,{flag:'wx'});owned=true;}catch(e){if(e.code==='EEXIST'){progress('ИИ: уже есть локальный запрос. Проверь css_kokk_status.');return;}throw e;}
    progress('ИИ: запрос полного пресета отправлен…');
   }
   if(owned){
    const fresh=await recent(log,requestAt);
    const reply=packet?profiles.reply(fresh,packet.id):result(fresh);
    if(reply){if(reply.ok)onConfirmed();progress(reply.ok?(packet?'ИИ: профиль и полный пресет подтверждены.':'ИИ: полный пресет подтверждён плагином.'):'ИИ: '+(reply.applied?'профиль применён, но не все провайдеры доступны. ':'')+reply.message);return;}
    if(Date.now()-requestAt>18000)break;
   }
   await delay(1000);
  }
  if(!signal.aborted)progress(packet?'ИИ: профиль не подтверждён. Нужен KokkBridge 1.9.5-profile-dev или новее; отключи профиль для старой версии.':fallback);
 }finally{
  if(owned){try{const st=await fs.stat(request);if(st.mtimeMs>=requestAt-5&&st.mtimeMs<=requestAt+2000&&(await fs.readFile(request,'utf8')).trim()===requestText)await fs.unlink(request);}catch(e){if(e.code!=='ENOENT'&&!signal.aborted)progress('ИИ: проверь оставшийся локальный запрос.');}}
 }
}
module.exports={ready,result,activate};
