const fs=require('node:fs/promises');
const path=require('node:path');
const LIMIT=2*1024*1024;
const int=(x,max=10000000)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const num=(x,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=max;
const validMap=x=>typeof x==='string'&&/^[a-zA-Z0-9_/-]{1,128}$/.test(x);
function parse(text){
 const rounds=new Map(),perf=[];
 for(const line of text.split(/\r?\n/)){
  if(line.length>65536)continue;
  const m=line.match(/^(\S+) telemetry (round|perf)-v1 (\{.*\})$/);
  if(!m)continue;
  const ts=Date.parse(m[1]);if(!Number.isFinite(ts))continue;
  let p;try{p=JSON.parse(m[3]);}catch{continue;}
  if(!p||typeof p.session!=='string'||! /^[a-f0-9]{32}$/.test(p.session)||!validMap(p.map))continue;
  if(m[2]==='round'){
   if(!int(p.round)||p.round===0||![2,3].includes(p.winner)||!int(p.reason,100)||!num(p.durationSec,86400)||!Array.isArray(p.players)||p.players.length>128)continue;
   if(!p.players.every(x=>x&&typeof x.name==='string'&&x.name.length<=64&&typeof x.bot==='boolean'&&int(x.slot,255)&&[2,3].includes(x.team)&&['kills','deaths','teamkills','damage'].every(k=>int(x[k]))))continue;
   const players=p.players.map(({name,bot,slot,team,kills,deaths,teamkills,damage})=>({name,bot,slot,team,kills,deaths,teamkills,damage}));
   const k=p.session+':'+p.round;
   rounds.set(k,{session:p.session,map:p.map,round:p.round,winner:p.winner,reason:p.reason,durationSec:p.durationSec,players,ts});
  }else{
   if(!int(p.samples,100000)||!p.samples||!num(p.avgMs,60000)||!num(p.maxMs,60000)||p.avgMs>p.maxMs||!int(p.droppedLogs,Number.MAX_SAFE_INTEGER))continue;
   perf.push({session:p.session,map:p.map,samples:p.samples,avgMs:p.avgMs,maxMs:p.maxMs,droppedLogs:p.droppedLogs,ts});
   if(perf.length>120)perf.shift();
  }
 }
 return {rounds:[...rounds.values()].sort((a,b)=>b.ts-a.ts).slice(0,100),perf:perf.sort((a,b)=>a.ts-b.ts).slice(-120)};
}
async function read(game){
 const empty={rounds:[],perf:[],truncated:false,available:false};
 if(!game)return empty;
 const parts=['addons','counterstrikesharp','plugins','KokkBridge','kokk_runtime.log'];
 let file=game,h;
 try{
  for(let i=0;i<parts.length;i++){file=path.join(file,parts[i]);const st=await fs.lstat(file);if(st.isSymbolicLink()||(i===parts.length-1?!st.isFile():!st.isDirectory()))throw Error('Недопустимый путь журнала');}
  h=await fs.open(file,'r');const st=await h.stat();
  if(!st.isFile())throw Error('Некорректный журнал');
  const offset=Math.max(0,st.size-LIMIT);const b=Buffer.alloc(st.size-offset);
  const {bytesRead}=await h.read(b,0,b.length,offset);let text=b.subarray(0,bytesRead).toString('utf8');
  if(offset>0){const first=text.indexOf('\n');text=first<0?'':text.slice(first+1);}
  // Ignore the final incomplete line while the plugin appends to the log.
  const end=text.lastIndexOf('\n');text=end<0?'':text.slice(0,end+1);
  return {...parse(text),truncated:offset>0,available:true};
 }catch(e){if(e.code==='ENOENT')return empty;throw e;}finally{if(h)await h.close();}
}
module.exports={parse,read,LIMIT};
