const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {parse,read}=require('../telemetry.cjs');
const ts='2026-12-02T12:00:00.000Z',session='a'.repeat(32),map='de_mirage';
const round={session,map,round:1,winner:3,reason:8,durationSec:45,players:[{slot:1,name:'Алексей',team:3,bot:true,kills:2,deaths:1,teamkills:0,damage:180}]};
const perf={session,map,samples:640,avgMs:0.5,maxMs:3,droppedLogs:0};
const line=(kind,obj)=>ts+' telemetry '+kind+'-v1 '+JSON.stringify(obj);
test('valid round and performance are read, duplicate rounds count once',()=>{
 const r=parse([line('round',round),line('round',round),line('perf',perf)].join('\n'));
 assert.equal(r.rounds.length,1);assert.equal(r.rounds[0].players[0].name,'Алексей');assert.equal(r.perf[0].samples,640);
});
test('invalid, old and malformed logs are ignored',()=>{
 const r=parse([line('round',{...round,winner:1}),line('round',{...round,players:[{...round.players[0],kills:-1}]}),line('perf',{...perf,maxMs:0.1}),ts+' telemetry round-v1 {broken}',ts+' perf tick count=10 avgMs=1'].join('\n'));
 assert.deepEqual(r,{rounds:[],perf:[]});
});
test('reader returns complete lines only and missing log is not an error',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-telemetry-'));
 try{
  assert.equal((await read(root)).available,false);
  const dir=path.join(root,'addons','counterstrikesharp','plugins','KokkBridge');await fs.mkdir(dir,{recursive:true});
  await fs.writeFile(path.join(dir,'kokk_runtime.log'),line('round',round)+'\n'+line('perf',perf));
  const r=await read(root);assert.equal(r.available,true);assert.equal(r.rounds.length,1);assert.equal(r.perf.length,0);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
