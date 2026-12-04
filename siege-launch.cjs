'use strict';
const crypto=require('node:crypto');
const training=require('./training-presets.cjs');
const MAP='de_dust2';
const settings=Object.freeze(training.validate({...training.defaults,ct:2,t:24,expectedCt:4,expectedT:0,respawn:'none',minutes:60,rounds:30,vamp:'off',ff:false,takeover:false}));
function request(id=crypto.randomBytes(16).toString('hex')){
 if(!/^[a-f0-9]{32}$/.test(id))throw Error('Invalid siege id');
 return {id,text:'siege-v1 '+id};
}
function reply(lines,p){
 const accepted=lines.some(l=>l.endsWith(' KOKK SIEGE ACCEPTED: id='+p.id));
 for(const l of [...lines].reverse()){
  if(l.endsWith(' KOKK SIEGE APPLIED: id='+p.id+' map='+MAP))return {ok:true,accepted,message:'Осада началась · Dust II'};
  const prefix=' KOKK SIEGE DENIED: id='+p.id+' ';
  if(l.includes(prefix))return {ok:false,accepted,message:l.slice(l.indexOf(prefix)+prefix.length)};
 }
 if(lines.some(l=>l.endsWith(' local request: '+p.text))&&lines.some(l=>l.includes(' unknown request;')))return {ok:false,accepted,message:'Нужен Smart Bots 2.2.1 или новее.'};
 return {pending:true,accepted};
}
module.exports={MAP,settings,request,reply};
