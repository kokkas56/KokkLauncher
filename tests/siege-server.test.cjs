const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');
const {parameters,skip,validate,heartbeat,clone}=require('../siege-server.cjs');
const {startSession}=require('../siege-session.cjs');
const pass='c'.repeat(32);
const ping=(local,extra='')=>'2026-12-21T11:00:00+03:00 HOST40 phase=waiting map=de_dust2 private=1 players='+local+' local='+local+' nav=1 gate=1 director=0'+extra+'\r\n';
test('only signed-in private Dust II heartbeat can trigger connection',()=>{
 assert.ok(heartbeat(ping(0)));
 for(const s of ['gate=1','private=1','map=de_dust2'])assert.equal(heartbeat(ping(1).replace(s,'no')),null);
 assert.equal(heartbeat('chat: '+ping(1)),null);assert.equal(heartbeat(ping(1,' extra')),null);
});
test('dedicated server binds solo locally and keeps credentials out of launch args',()=>{
 for(const mode of ['solo','lan','internet']){
  const p=parameters(mode,pass,true);
  assert.ok(p.args.includes('-dedicated')&&p.args.includes('27016')&&!p.args.join(' ').includes(pass));
  assert.equal(p.args.includes('127.0.0.1'),mode==='solo');
  assert.ok(p.config.includes('sv_lan '+(mode==='internet'?0:1)));
  assert.equal(p.join,'bind b css_kokk_construct\r\npassword '+pass+'\r\nconnect 127.0.0.1:27016\r\n');
  assert.ok(!parameters(mode,pass,false).join.includes('bind'));
 }
 assert.throws(()=>validate('quit','solo',true));assert.throws(()=>parameters('local',pass,true));
 assert.throws(()=>parameters('solo',pass+';quit',false));
});
test('server copy skips mods, personal configs and symlinks',async t=>{
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-copy-'));t.after(()=>fs.rm(base,{recursive:true,force:true}));
 const root=path.join(base,'game'),dest=path.join(base,'copy');
 for(const rel of ['csgo/cfg/autoexec.cfg','csgo/addons/old.dll','csgo/gameinfo.gi','csgo/cfg/server.cfg','csgo/maps/workshop/abc.vpk'])assert.ok(skip(rel));
 await fs.mkdir(path.join(root,'csgo/cfg'),{recursive:true});
 await fs.writeFile(path.join(root,'csgo/cfg/autoexec.cfg'),'custom');
 await fs.writeFile(path.join(root,'csgo/game.vpk'),'vpk');
 await clone(root,dest,()=>{});
 await assert.rejects(fs.access(path.join(dest,'csgo/cfg/autoexec.cfg')));
 assert.equal(await fs.readFile(path.join(dest,'csgo/game.vpk'),'utf8'),'vpk');
 assert.equal((await fs.stat(path.join(root,'csgo/game.vpk'))).nlink,2);
});
for(const role of ['build','defense','zombie'])test(role+' starts once after local host joins and quits server on exit',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-session-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const child=new EventEmitter(),events=[];
 let clock=0;
 const setup={log:path.join(dir,'log'),joinFile:path.join(dir,'join.cfg'),join:'test',clientArgs:['game'],
  command:async r=>{events.push(r);if(r==='exit')child.emit('exit',0)},clean:async()=>events.push('clean')};
 await fs.writeFile(setup.log,ping(0));
 const s=await startSession({setup,role,launchServer(){queueMicrotask(()=>child.emit('spawn'));return child},
  async launchClient(args){events.push('game');assert.deepEqual(args,['game']);assert.equal(await fs.readFile(setup.joinFile,'utf8'),'test');await fs.appendFile(setup.log,ping(1)+ping(1))},
  hasClient:async()=>clock<5000,notify(){},done(){events.push('done')},now:()=>clock,delay:async()=>{clock+=1000;if(clock>15000)throw Error('timeout')}});
 await s.finished;
 assert.deepEqual(events,['game',role,'exit','clean','done']);
 await assert.rejects(fs.access(setup.joinFile));
});
