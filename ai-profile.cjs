const crypto=require('node:crypto');
const presets=Object.freeze({
 active:Object.freeze({chat:true,pace:3,banter:true,names:true,retaliation:5,ping:'hold',support:true,sectors:true,adaptive:true,intensity:3}),
 balanced:Object.freeze({chat:true,pace:2,banter:true,names:true,retaliation:4,ping:'hold',support:true,sectors:true,adaptive:true,intensity:2}),
 quiet:Object.freeze({chat:false,pace:1,banter:false,names:true,retaliation:0,ping:'follow',support:true,sectors:true,adaptive:true,intensity:1})
});
const bools=['chat','banter','names','support','sectors','adaptive'];
function validate(p){
 if(!p||typeof p!=='object'||Array.isArray(p)||bools.some(k=>typeof p[k]!=='boolean')||!Number.isInteger(p.pace)||p.pace<1||p.pace>3||!Number.isInteger(p.retaliation)||(p.retaliation!==0&&(p.retaliation<2||p.retaliation>8))||!['hold','move','follow','off'].includes(p.ping)||!Number.isInteger(p.intensity)||p.intensity<0||p.intensity>3)throw Error('Некорректный профиль ИИ');
 return Object.fromEntries(Object.keys(presets.active).map(k=>[k,p[k]]));
}
function request(p,id=crypto.randomBytes(16).toString('hex')){
 p=validate(p);if(!/^[a-f0-9]{32}$/.test(id))throw Error('Invalid profile request ID');
 return {id,text:['profile-v1',id,+p.chat,p.pace,+p.banter,+p.names,p.retaliation,p.ping,+p.support,+p.sectors,+p.adaptive,p.intensity].join(' ')};
}
function reply(lines,id){
 if(!/^[a-f0-9]{32}$/.test(id))throw Error('Invalid profile request ID');
 for(const l of lines){
  const m=l.match(/ KOKK PROFILE (APPLIED|DENIED): id=([a-f0-9]{32}) (.*)$/);
  if(m&&m[2]===id)return {ok:m[1]==='APPLIED'&&/^providers=True\b/.test(m[3]),applied:m[1]==='APPLIED',message:m[3]};
 }
 return null;
}
module.exports={presets,validate,request,reply};
