'use strict';
const crypto=require('node:crypto');
const training=require('./training-presets.cjs');
function request(settings,id=crypto.randomBytes(16).toString('hex')){
 if(!/^[a-f0-9]{32}$/.test(id))throw Error('Invalid roster id');
 const p=training.validate(settings);
 return {id,ct:p.ct,t:p.t,difficulty:p.difficulty,text:['roster-v1',id,p.ct,p.t,p.difficulty,Number(p.ff)].join(' ')};
}
function reply(lines,p){
 const accepted=lines.some(l=>l.includes(' KOKK ROSTER ACCEPTED: id='+p.id+' '));
 for(const line of [...lines].reverse()){
  const ok=line.match(/ KOKK ROSTER APPLIED: id=([a-f0-9]{32}) ct=(\d+) t=(\d+) difficulty=(\d+)$/);
  if(ok&&ok[1]===p.id){
   const actual={ct:Number(ok[2]),t:Number(ok[3]),difficulty:Number(ok[4])};
   const match=actual.ct===p.ct&&actual.t===p.t&&actual.difficulty===p.difficulty;
   return {ok:match,accepted,message:'CT '+actual.ct+' · T '+actual.t+' · сложность '+actual.difficulty};
  }
  const prefix=' KOKK ROSTER DENIED: id='+p.id+' ';
  if(line.includes(prefix))return {ok:false,accepted,message:line.slice(line.indexOf(prefix)+prefix.length)};
 }
 if(lines.some(l=>l.includes(' local request: '+p.text))&&lines.some(l=>l.includes(' unknown request;')))return {ok:false,accepted,message:'Нужен Smart Bots 2.0.10 или новее.'};
 return {pending:true,accepted};
}
module.exports={request,reply};
