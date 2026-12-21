'use strict';
const crypto=require('node:crypto'),dgram=require('node:dgram'),net=require('node:net');
const {startCatalog,parseRequest}=require('./siege-catalog.cjs');
const port=27026;
function setupVisit(target,password,build,cfg){
 const [host,p]=target.trim().split(':');
 if(!build||p!=='27016'||net.isIPv4(host)===false||!/^(?:10\.|26\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)||!(/^[0-9a-f]{32}$/).test(password))return {cfg};
 const secret=crypto.randomBytes(16).toString('hex');
 const binding='bind '+build.toLowerCase()+' css_kokk_construct\r\n';
 if(!cfg.includes(binding))return {cfg};
 // Keep the per-launch key in a temporary game alias, out of persistent binds.
 return {host,secret,cfg:cfg.replace(binding,'alias kokk_visit_build "css_kokk_construct '+secret+'"\r\nbind '+build.toLowerCase()+' kokk_visit_build\r\n')};
}
function transport(host,secret,opts={}){
 const socket=dgram.createSocket('udp4'),key=Buffer.from(secret,'hex');
 let closed=false,current=null,last=0,pending=null;
 const sent=new Map(),used=new Set();
 const tag=s=>crypto.createHmac('sha256',key).update(s,'ascii').digest('hex');
 function write(text){
  if(closed)return;
  socket.send(text+' '+tag(text),opts.port||port,host,()=>{});
 }
 function pulse(){
  const now=Date.now();
  if(pending){
   if(now>=pending.until){const p=pending;pending=null;p.finish(false);}
   else{write(pending.msg);return}
  }
  if(now-last<350)return;
  last=now;
  for(const [id,t] of sent)if(now-t>1450)sent.delete(id);
  const nonce=crypto.randomBytes(8).toString('hex');
  sent.set(nonce,now);write('ping '+nonce);
 }
 socket.on('error',()=>{}); // In-game text is the server-side fallback.
 socket.on('message',(buf,remote)=>{
  if(closed||remote.address!==host||remote.port!==(opts.port||port)||buf.length>180||buf.length<96)return;
  const s=buf.toString('latin1'),body=s.slice(0,-65),mac=s.slice(-64);
  if(s.at(-65)!==' '||!/^[a-f0-9]{64}$/.test(mac)||!crypto.timingSafeEqual(Buffer.from(tag(body)),Buffer.from(mac)))return;
  if(pending&&body==='ack '+pending.nonce+' '+pending.id){
   const p=pending;pending=null;current=null;used.add(p.id);if(used.size>64)used.delete(used.values().next().value);
   p.finish(true);return;
  }
  const offer=/^menu ([0-9a-f]{16}) (.+)$/.exec(body);
  if(!offer||!sent.delete(offer[1])||pending)return;
  const data=parseRequest(offer[2]);
  if(data&&!used.has(data.id))current={...data,until:Date.now()+1650};
 });
 const timer=setInterval(pulse,100);timer.unref();socket.unref();pulse();
 return {
  request(){if(!current||Date.now()>current.until)return null;const {id,left,cash}=current;return {id,left,cash}},
  send(id,kind){
   if(closed||pending||id!==current?.id||!(/^[a-z]{1,12}$/).test(kind))return false;
   return new Promise(finish=>{
    const nonce=crypto.randomBytes(8).toString('hex');
    pending={msg:'pick '+nonce+' '+id+' '+kind,id,nonce,finish,until:Date.now()+1250};
    write(pending.msg);
   });
  },
  stop(){closed=true;clearInterval(timer);pending?.finish(false);pending=current=null;socket.close();}
 };
}
function startGuestCatalog({host,secret,modelMode='shared'},electron,notice,running){
 const channel=transport(host,secret);
 let ui;
 try{ui=startCatalog({channel,modelMode,selection:{map:'В гостях'}},electron,notice)}
 catch(e){channel.stop();throw e}
 const started=Date.now();
 let seen=false,misses=0,busy=false,closed=false;
 async function stop(){
  if(closed)return;
  closed=true;clearInterval(check);channel.stop();await ui.stop();
 }
 const check=setInterval(async()=>{
  if(busy||closed)return;
  busy=true;
  try{
   if(await running()){seen=true;misses=0}
   else if(seen&&++misses>=2||!seen&&Date.now()-started>180000)await stop();
  }catch{}finally{busy=false}
 },5000);check.unref();
 return {stop};
}
module.exports={setupVisit,startGuestCatalog,transport};
