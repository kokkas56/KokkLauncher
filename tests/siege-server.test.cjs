const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');
const {parameters,visit,validate,heartbeat,mount,recover}=require('../siege-server.cjs');
const {startSession}=require('../siege-session.cjs');
const keys=require('../siege-keys.cjs');
const pass='c'.repeat(32);
const ping=(local,extra='')=>'2026-12-21T11:00:00+03:00 HOST40 phase=waiting map=de_dust2 private=1 players='+local+' local='+local+' nav=1 gate=1 director=0'+extra+'\r\n';
test('only signed-in private Dust II heartbeat can trigger connection',()=>{
 assert.ok(heartbeat(ping(0)));
 for(const s of ['gate=1','private=1','map=de_dust2'])assert.equal(heartbeat(ping(1).replace(s,'no')),null);
 assert.equal(heartbeat('chat: '+ping(1)),null);assert.equal(heartbeat(ping(1,' extra')),null);
});
test('dedicated server keeps credentials out of launch args',()=>{
 for(const mode of ['lan','internet']){
  const p=parameters(mode,pass,keys.defaults);
  assert.ok(p.args.includes('-dedicated')&&p.args.includes('27016')&&!p.args.join(' ').includes(pass));
  assert.equal(p.args.includes('127.0.0.1'),mode==='solo');
  assert.ok(p.config.includes('sv_lan '+(mode==='internet'?0:1)));
  assert.equal(p.join,'bind b buymenu\r\nbind c css_kokk_construct\r\nbind v css_kokk_rolewheel\r\nbind n css_kokk_shop\r\nbind u css_kokk_revive\r\npassword '+pass+'\r\nconnect 127.0.0.1:27016\r\n');
  assert.ok(!parameters(mode,pass,Object.fromEntries(Object.keys(keys.defaults).map(k=>[k,'']))).join.includes('bind'));
 }
 assert.throws(()=>validate('quit','solo',keys.defaults));assert.throws(()=>parameters('local',pass,keys.defaults));
 assert.throws(()=>parameters('solo',pass+';quit',keys.defaults));
});
test('solo opens the map directly via Steam, credentials stay off the command line',()=>{
 const p=parameters('solo',pass,keys.defaults);
 assert.deepEqual(p.args,[]);assert.equal(p.join,'');assert.equal(p.connect,'');
 assert.ok(p.clientArgs.includes('de_dust2')&&p.clientArgs.includes('127.0.0.1'));
 assert.ok(!p.clientArgs.includes('-dedicated')&&!p.clientArgs.join(' ').includes(pass));
 assert.ok(p.config.includes('bind c css_kokk_construct'));
});
test('join supports private IPv4 servers and rejects injected console commands',()=>{
 assert.ok(visit('192.168.10.1:27016','abc!5',keys.defaults).endsWith('password "abc!5"\r\nconnect 192.168.10.1:27016\r\n'));
 assert.ok(visit('127.0.0.1','',keys.defaults).includes('password ""\r\nconnect 127.0.0.1:27015'));
 for(const host of ['1.2.3.4:65536','1.2.3.4;quit','localhost','1.2.3.4:80',''])assert.throws(()=>visit(host,'',keys.defaults));
 for(const pw of ['aa;quit','a"','abc\n','a'.repeat(65)])assert.throws(()=>visit('127.0.0.1',pw,keys.defaults));
});
async function fixture(t,old=true){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-session-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const game=path.join(root,'game','csgo'),info=path.join(game,'gameinfo.gi'),original='SearchPaths\r\n{\r\n}\r\n';
 for(const name of ['csgo/cfg','bin/win64','core/maps/error.vpk'])await fs.mkdir(path.join(root,'game',name),{recursive:true});
 await fs.writeFile(path.join(root,'game/bin/win64/cs2.exe'),'game');
 await fs.writeFile(info,original);
 const backup=path.join(game,'addons','my.dll');
 if(old){await fs.mkdir(path.dirname(backup));await fs.writeFile(backup,'keep')}
 const install=async base=>{await fs.mkdir(path.join(base,'addons'),{recursive:true})};
 return {game,info,original,backup,install};
}
for(const old of [true,false])test('recovery after interruption, no copy of VPK, prior addons '+old,async t=>{
 const {game,info,original,backup,install}=await fixture(t,old);
 const setup=await mount(game,null,null,install);
 await assert.rejects(fs.access(backup));assert.match(await fs.readFile(info,'utf8'),/metamod/);
 await assert.rejects(fs.access(path.join(setup.base,'game')));
 await recover(game);await recover(game);
 assert.equal(await fs.readFile(info,'utf8'),original);
 if(old)assert.equal(await fs.readFile(backup,'utf8'),'keep');
 else await assert.rejects(fs.access(path.dirname(backup)));
 const next=await mount(game,null,null,install);await next.restore();
 assert.equal(await fs.readFile(info,'utf8'),original);
 await fs.writeFile(info,original+'// Steam update');
 await next.unmount();assert.equal(await fs.readFile(info,'utf8'),original+'// Steam update');
});
test('deployment failure leaves game intact',async t=>{
 const {game,info,original,backup}=await fixture(t);
 await assert.rejects(mount(game,null,null,async()=>{throw Error('error')}),/error/);
 assert.equal(await fs.readFile(info,'utf8'),original);assert.equal(await fs.readFile(backup,'utf8'),'keep');
});
test('solo waits for local player, never opens or terminates a dedicated process',async t=>{
 const {game}=await fixture(t),events=[];
 const log=path.join(game,'test.log');let clock=0;
 const setup={solo:true,log,clientArgs:['game'],ready:async()=>events.push('ready'),command:async r=>events.push(r),clean:async()=>events.push('clean')};
 const s=await startSession({setup,role:'build',launchServer(){assert.fail()},launchClient:async()=>{events.push('launch');await fs.writeFile(log,ping(0)+ping(1)+ping(1))},
  hasClient:async()=>clock<2000,notify(){},done(){events.push('done')},now:()=>clock,delay:async()=>{clock+=1000;if(clock>8000)throw Error('timeout')}});
 await s.finished;
 assert.deepEqual(events,['launch','ready','build','clean','done']);
});
for(const role of ['build','defense','zombie'])test(role+' starts once after local host joins and quits server on exit',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-session-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const child=new EventEmitter(),events=[];
 let clock=0;
 const setup={log:path.join(dir,'log'),joinFile:path.join(dir,'join.cfg'),join:'test',clientArgs:['game'],
  ready:async()=>events.push('restore'),command:async r=>{events.push(r);if(r==='exit')child.emit('exit',0)},clean:async()=>events.push('clean')};
 await fs.writeFile(setup.log,ping(0));
 const s=await startSession({setup,role,launchServer(){queueMicrotask(()=>child.emit('spawn'));return child},
  async launchClient(args){events.push('game');assert.deepEqual(args,['game']);assert.equal(await fs.readFile(setup.joinFile,'utf8'),'test');await fs.appendFile(setup.log,ping(1)+ping(1))},
  hasClient:async()=>clock<5000,notify(){},done(){events.push('done')},now:()=>clock,delay:async()=>{clock+=1000;if(clock>15000)throw Error('timeout')}});
 await s.finished;
 assert.deepEqual(events,['restore','game',role,'exit','clean','done']);
 await assert.rejects(fs.access(setup.joinFile));
});
test('custom bindings round trip and reject duplicated, reserved or injected input',()=>{
 const custom={buy:'MOUSE4',build:'H',orders:'F3',revive:'U',shop:''};
 assert.deepEqual(keys.read(JSON.parse(JSON.stringify(custom))),custom);
 assert.equal(keys.cfg(custom),'bind mouse4 buymenu\r\nbind h css_kokk_construct\r\nbind f3 css_kokk_rolewheel\r\nbind u css_kokk_revive\r\n');
 for(const bad of ['F3',';quit','C\n','MOUSE1','R','W','F6',{},null])assert.throws(()=>keys.validate({...custom,build:bad}));
 assert.throws(()=>keys.validate({...custom,exec:'quit'}));
 assert.deepEqual(keys.read(undefined),keys.defaults);
 assert.deepEqual(keys.read({build:'B'}),keys.defaults);
});
test('Steam starts only when closed and waits for login',async()=>{
 const {ensureSteam}=require('../steam-start.cjs');
 let open=false,tries=0,starts=0;
 const opts={running:async()=>open,launch:async()=>{starts++;open=true},active:async()=>++tries>2,progress:()=>{},delay:async()=>{}};
 await ensureSteam(opts);await ensureSteam(opts);
 assert.equal(starts,1);assert.equal(tries,4);
 await assert.rejects(ensureSteam({...opts,active:async()=>false}),/Steam/);
});

test('Steam starting CS2 during extraction aborts before changing game files',async t=>{
 const {game,info,original,backup,install}=await fixture(t);
 await assert.rejects(mount(game,null,null,install,async()=>{throw Error('CS2')}),/CS2/);
 assert.equal(await fs.readFile(info,'utf8'),original);
 assert.equal(await fs.readFile(backup,'utf8'),'keep');
});
