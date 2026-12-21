const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');
const {parameters,skip,validate,heartbeat,clone}=require('../siege-server.cjs');
const {startSession}=require('../siege-session.cjs');
const keys=require('../siege-keys.cjs');
const pass='c'.repeat(32);
const ping=(local,extra='')=>'2026-12-21T11:00:00+03:00 HOST40 phase=waiting map=de_dust2 private=1 players='+local+' local='+local+' nav=1 gate=1 director=0'+extra+'\r\n';
test('only signed-in private Dust II heartbeat can trigger connection',()=>{
 assert.ok(heartbeat(ping(0)));
 for(const s of ['gate=1','private=1','map=de_dust2'])assert.equal(heartbeat(ping(1).replace(s,'no')),null);
 assert.equal(heartbeat('chat: '+ping(1)),null);assert.equal(heartbeat(ping(1,' extra')),null);
});
test('dedicated server binds solo locally and keeps credentials out of launch args',()=>{
 for(const mode of ['solo','lan','internet']){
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
test('custom bindings round trip and reject duplicated, reserved or injected input',()=>{
 const custom={buy:'MOUSE4',build:'H',orders:'F3',revive:'U',shop:''};
 assert.deepEqual(keys.read(JSON.parse(JSON.stringify(custom))),custom);
 assert.equal(keys.cfg(custom),'bind mouse4 buymenu\r\nbind h css_kokk_construct\r\nbind f3 css_kokk_rolewheel\r\nbind u css_kokk_revive\r\n');
 for(const bad of ['F3',';quit','C\n','MOUSE1','R','W','F6',{},null])assert.throws(()=>keys.validate({...custom,build:bad}));
 assert.throws(()=>keys.validate({...custom,exec:'quit'}));
 assert.deepEqual(keys.read(undefined),keys.defaults);
 assert.deepEqual(keys.read({build:'B'}),keys.defaults);
});
const denied=async()=>{throw Object.assign(Error('denied'),{code:'EPERM'})};
const failLinks={link:denied,symlink:denied,copyFile:fs.copyFile,statfs:async()=>({bavail:4096,bsize:1048576})};
async function tree(t){
 const base=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-retry-'));t.after(()=>fs.rm(base,{recursive:true,force:true}));
 const root=path.join(base,'game'),dest=path.join(base,'server'),file='проверка.vpk';
 await fs.mkdir(root);await fs.mkdir(dest);
 await fs.writeFile(path.join(root,file),'payload');
 return {root,dest,file};
}
test('denied links copy instead, second start reuses the previous file and refreshes changed VPK',async t=>{
 const {root,dest,file}=await tree(t);
 const run=()=>clone(root,dest,()=>{},{io:failLinks});
 assert.deepEqual(await run(),{copied:7,fallback:1});
 assert.equal(await fs.readFile(path.join(dest,file),'utf8'),'payload');
 assert.deepEqual(await run(),{copied:0,fallback:0});
 await fs.writeFile(path.join(root,file),'new version');
 assert.equal((await run()).copied,11);
 assert.equal(await fs.readFile(path.join(dest,file),'utf8'),'new version');
});
test('failed copy is retryable, partial files and source kept separate',async t=>{
 const {root,dest,file}=await tree(t);
 await assert.rejects(clone(root,dest,()=>{},{io:{...failLinks,copyFile:denied}}),/проверка.vpk.*EPERM/);
 assert.deepEqual(await fs.readdir(dest),[]);
 await clone(root,dest,()=>{},{io:failLinks});
 assert.equal(await fs.readFile(path.join(root,file),'utf8'),'payload');
});
test('space check before fallback copy',async t=>{
 const {root,dest}=await tree(t);
 await assert.rejects(clone(root,dest,()=>{},{io:{...failLinks,statfs:async()=>({bavail:1,bsize:1})}}),/свободно/);
 assert.deepEqual(await fs.readdir(dest),[]);
});
test('Steam starts only when closed and waits for login',async()=>{
 const {ensureSteam}=require('../steam-start.cjs');
 let open=false,tries=0,starts=0;
 const opts={running:async()=>open,launch:async()=>{starts++;open=true},active:async()=>++tries>2,progress:()=>{},delay:async()=>{}};
 await ensureSteam(opts);await ensureSteam(opts);
 assert.equal(starts,1);assert.equal(tries,4);
 await assert.rejects(ensureSteam({...opts,active:async()=>false}),/Steam/);
});
test('large fallback is confirmed before writing',async t=>{
 const {root,dest,file}=await tree(t);
 const f=await fs.open(path.join(root,file),'r+');
 await f.truncate(1024**3);await f.close();
 let confirmed=false;
 await assert.rejects(clone(root,dest,()=>{},{io:failLinks,approveCopy:async detail=>{confirmed=detail.count===1;return false}}),/отменено/);
 assert.equal(confirmed,true);assert.deepEqual(await fs.readdir(dest),[]);
});
