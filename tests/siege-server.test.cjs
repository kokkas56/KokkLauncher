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
 for(const mode of ['local','lan','internet']){
  const p=parameters(mode,pass,keys.defaults);
  assert.ok(p.args.includes('-dedicated')&&p.args.includes('27016')&&!p.args.join(' ').includes(pass));
  assert.equal(p.args.includes('127.0.0.1'),mode==='local');
  assert.ok(p.config.includes('sv_lan '+(mode==='internet'?0:1)));
  assert.equal(p.join,'bind b buymenu\r\nbind c css_kokk_construct\r\nbind v css_kokk_rolewheel\r\nbind n css_kokk_shop\r\nbind u css_kokk_revive\r\nbind j css_kokk_ghost\r\npassword '+pass+'\r\nconnect 127.0.0.1:27016\r\n');
  assert.ok(!parameters(mode,pass,Object.fromEntries(Object.keys(keys.defaults).map(k=>[k,'']))).join.includes('bind'));
 }
 assert.throws(()=>validate('quit','solo',keys.defaults));assert.throws(()=>parameters('unknown',pass,keys.defaults));
 assert.throws(()=>parameters('solo',pass+';quit',keys.defaults));
});
test('solo opens the map directly via Steam, credentials stay off the command line',()=>{
 const p=parameters('solo',pass,keys.defaults);
 assert.deepEqual(p.args,[]);assert.equal(p.join,'');assert.equal(p.connect,'');
 assert.ok(p.clientArgs.includes('de_dust2')&&p.clientArgs.includes('127.0.0.1'));
 assert.ok(!p.clientArgs.includes('-dedicated')&&!p.clientArgs.join(' ').includes(pass));
 assert.ok(p.config.includes('bind c css_kokk_construct'));
 assert.equal(p.clientArgs.includes('+exec'),false);
 assert.ok(p.clientArgs.includes('-condebug'));
 assert.ok(p.clientArgs.indexOf('+map')<p.clientArgs.indexOf('+exec_async'));
 assert.ok(!p.config.includes('sv_password')&&!p.config.includes(pass));
 assert.equal(p.retry,'map de_dust2; exec_async kokk_host.cfg');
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
 const custom={buy:'MOUSE4',build:'H',orders:'F3',revive:'U',shop:'',ghost:'X'};
 assert.deepEqual(keys.read(JSON.parse(JSON.stringify(custom))),custom);
 assert.equal(keys.cfg(custom),'bind mouse4 buymenu\r\nbind h css_kokk_construct\r\nbind f3 css_kokk_rolewheel\r\nbind u css_kokk_revive\r\nbind x css_kokk_ghost\r\n');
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
const {diagnostic}=require('../siege-diagnostics.cjs');
test('empty plugin folder after CS2 exits preserves an actionable report',async t=>{
 const {game,install}=await fixture(t);
 const launch=await mount(game,null,null,install);
 const log=path.join(game,'no-runtime.log'),consoleFile=path.join(game,'console.log');
 await fs.writeFile(consoleFile,'bad password\n');
 const diag=await diagnostic({game,network:'solo',role:'build',version:'0.4.4',log});
 let clock=0,outcome='',hint='',clean=false;
 const setup={solo:true,log,diag,clean:async()=>{await launch.unmount();clean=true}};
 const session=await startSession({setup,role:'build',launchClient:async()=>fs.appendFile(consoleFile,'hello secret 192.168.3.7\nKOKK_SOLO_CFG_044\nDisconnect reason: de_dust2\n'),
  hasClient:async()=>clock<50000,now:()=>clock,delay:async()=>{clock+=1000;if(clock>60000)throw Error('timeout')},
  done:s=>{outcome=s},notify:s=>{hint=s}});
 await session.finished;
 assert.ok(clean);assert.match(hint,/Команда для консоли/);assert.match(outcome,/отключении/);
 assert.match(diag.report(),/cfg map disconnect/);assert.doesNotMatch(diag.report(),/secret|192\.168|password_error|gameinfo_changed/);
});
test('new CSS log indicates a plugin load error even without runtime or console',async t=>{
 const {game,install}=await fixture(t);await mount(game,null,null,install);
 const dir=path.join(game,'addons/counterstrikesharp/logs');await fs.mkdir(dir,{recursive:true});
 const file=path.join(dir,'log.log');await fs.writeFile(file,'old exception\n');
 const diag=await diagnostic({game,network:'local',role:'build',version:'0.4.4',log:path.join(game,'absent')});
 assert.doesNotMatch(await diag.collect(),/module_error/);
 await fs.appendFile(file,'Failed to load KokkBridge: Exception private_name\n');
 assert.match(await diag.collect(),/css module_error bridge_reference/);
 assert.doesNotMatch(diag.report(),/private_name/);
});
test('tracks early Steam gameinfo replacement and distinguishes requested from active build',async t=>{
 const {game,install,info,original}=await fixture(t);
 await mount(game,null,null,install);
 const d=await diagnostic({game,network:'solo',role:'build',version:'0.4.4',log:path.join(game,'absent')});
 await fs.writeFile(info,original);assert.match(await d.collect(),/gameinfo_changed/);
 d.line(ping(1));d.code('request');assert.equal(d.confirmed(),false);
 d.line(ping(1).replace('phase=waiting','phase=build'));assert.ok(d.confirmed());
 assert.match(d.message(),/подтверждён/);
});
test('local fallback requests loopback, LAN restriction, password and delayed client',()=>{
 const p=parameters('local',pass,keys.defaults);
 assert.equal(p.solo,false);
 for(const key of ['-ip','+ip'])assert.equal(p.args[p.args.indexOf(key)+1],'127.0.0.1');
 assert.ok(p.config.includes('sv_password '+pass)&&p.config.includes('sv_lan 1'));
 assert.ok(!p.clientArgs.includes('+map')&&!p.clientArgs.join(' ').includes(pass));
});
test('isolated host exits before plugin, no client launch, retain process code',async t=>{
 const {game,install}=await fixture(t);const launch=await mount(game,null,null,install);
 const log=path.join(game,'absent');
 const diag=await diagnostic({game,network:'local',role:'build',version:'0.4.4',log});
 const child=new EventEmitter();let outcome='',client=false;
 const s=await startSession({setup:{diag,log,clean:launch.unmount},role:'build',
  launchServer(){queueMicrotask(()=>child.emit('spawn'));return child},
  launchClient:async()=>{client=true},notify(){},done(m){outcome=m},
  delay:async()=>child.emit('exit',11)});
 await s.finished;
 assert.equal(client,false);assert.match(outcome,/Скопировать отчёт/);assert.match(diag.report(),/server_exit_11/);
});
test('Fenix uses the host config in the game client and reserves F6 for its menu',async t=>{
 const {game}=await fixture(t);
 const f=path.join(game,'cfg','fenix_kokk.cfg'),raw='alias fenix_begin echo\r\nbind F6 fenix_menu\r\n';
 await fs.writeFile(f,raw);
 const params=(net,opt)=>require('../siege-server.cjs').fenixParameters(game,'',net,pass,keys.defaults,'host.cfg','guard.cfg',opt);
 for(const net of ['solo','lan','internet']){
  const p=await params(net,{map:'cs_office'});
  assert.match(p.config,/bind j css_kokk_ghost/);assert.ok(p.solo&&p.fenix);assert.equal(p.args.length,0);
  assert.ok(p.clientArgs.includes('cs_office')&&p.clientArgs.includes('-insecure'));
  assert.doesNotMatch(p.clientArgs.join(' '),/-dedicated|de_dust2|cccccccc/);
  assert.match(p.config,/sv_cheats 1[\s\S]*alias fenix_begin echo[\s\S]*bind F6 fenix_menu[\s\S]*bind c css_kokk_construct[\s\S]*KOKK_FENIX_END_412/);
  assert.doesNotMatch(p.config,/exec_async fenix_kokk|bot_kick|mp_restartgame|kokk_rolewheel|kokk_revive/i);
  assert.deepEqual(p.clientArgs.slice(-2),['+exec_async','host']);
  assert.equal(p.reload,'sv_cheats 1; exec_async host');
  assert.equal(p.guard.includes(pass),net!=='solo');
  assert.equal(p.config.includes('sv_lan 0'),net==='internet');
 }
 const w=await params('solo',{map:'de_cache',workshopId:'3437809122',internalName:'cache'});
 assert.ok(w.clientArgs.includes('+map_workshop')&&w.clientArgs.includes('3437809122'));
 await assert.rejects(params('solo',{map:'de_dust2;quit'}));
 assert.equal(await fs.readFile(f,'utf8'),raw);
});
test('Fenix readiness requires the selected map, private gate and matching workshop id',()=>{
 const map={map:'de_mirage'},line=ping(1).replace('de_dust2','de_mirage');
 assert.ok(heartbeat(line,map));assert.equal(heartbeat(line),null);
 for(const bad of [ping(1),line.replace('private=1','private=0'),line.replace('gate=1','gate=0')])assert.equal(heartbeat(bad,map),null);
 const item={map:'de_cache',workshopId:'3437809122',internalName:'cache'};
 assert.ok(heartbeat(line.replace('de_mirage','workshop/3437809122/cache'),item));
 assert.ok(heartbeat(line.replace('de_mirage','cache'),item));
 assert.equal(heartbeat(line.replace('de_mirage','workshop/11111/cache'),item),null);
});
test('model diagnostics distinguish individual fallbacks and do not echo arbitrary logs',async t=>{
 const {game}=await fixture(t);
 const d=await require('../siege-diagnostics.cjs').diagnostic({game,network:'solo',role:'fenix',map:'cs_italy',version:'0.4.10',log:path.join(game,'test.log')});
 d.line('time fort410 size stakes 112.00x18.00x36.00 x1.0000');
 d.line('time fort410 stakes custom');d.line('time fort410 fallback wood invalid model do_not_copy');
 d.line('time fort410 stock wood parts=5 private_name');
 const out=d.report();assert.match(out,/cs_italy/);assert.match(out,/stakes_custom/);assert.match(out,/wood_fallback/);
 assert.match(out,/wood_stock/);assert.match(out,/112.00x18.00x36.00/);assert.doesNotMatch(out,/private_name|do_not_copy/);
});
test('Fenix provides matching host credentials before map and retries without copying the secret',async t=>{
 const {game}=await fixture(t);
 await fs.writeFile(path.join(game,'cfg','fenix_kokk.cfg'),'bind F6 fenix_menu\n');
 for(const network of ['lan','internet','solo']){
  const p=await require('../siege-server.cjs').fenixParameters(game,'',network,pass,keys.defaults,'host.cfg','guard.cfg',{map:'de_dust2'});
  assert.ok(!p.clientArgs.join(' ').includes(pass)&&!p.retry.includes(pass));
  if(network==='solo'){
   assert.equal(p.guard,'');assert.doesNotMatch(p.config,/password/);assert.equal(p.retry,'map de_dust2; exec_async host');continue;
  }
  for(const payload of [p.guard,p.config]){
   assert.ok(payload.includes('password "'+pass+'"\r\nsv_password "'+pass+'"'));
   assert.ok(payload.includes('sv_lan '+Number(network==='lan')));
  }
  assert.ok(p.clientArgs.indexOf('guard.cfg')>0&&p.clientArgs.indexOf('guard.cfg')<p.clientArgs.indexOf('+map'));
  assert.equal(p.retry,'exec guard.cfg; map de_dust2; exec_async host');
 }
});
test('Fenix keeps waiting when the map is ready without a host and permits a retry',async t=>{
 const {game}=await fixture(t),log=path.join(game,'fake.log'),events=[],notes=[];
 let clock=0;
 const diag=await diagnostic({game,network:'lan',role:'fenix',version:'0.4.11',log});
 diag.restored();
 const setup={solo:true,fenix:true,selection:{map:'de_dust2'},log,diag,clientArgs:['game'],
  ready:async()=>events.push('ready'),command:async r=>events.push(r),clean:async()=>events.push('clean')};
 const s=await startSession({setup,role:'fenix',launchServer(){assert.fail()},launchClient:async()=>fs.writeFile(log,ping(0)),
  hasClient:async()=>clock<20000,notify:m=>notes.push(m),done(){events.push('done')},now:()=>clock,delay:async()=>{
   clock+=1000;if(clock>30000)throw Error('timeout');
   if(clock===15000){assert.deepEqual(events,[]);await fs.appendFile(log,ping(1));}
   if(clock===17000)await fs.appendFile(log,ping(1).replace('phase=waiting','phase=fenix'));
  }});
 await s.finished;
 assert.ok(notes.some(s=>s.includes('Команда для консоли')));
 assert.deepEqual(events,['ready','fenix','clean','done']);assert.ok(s.joined);
 assert.match(diag.report(),/empty_map/);assert.ok(diag.confirmed());
});
test('LAN and internet reports use only current console data and fixed reason flags',async t=>{
 const {game}=await fixture(t),file=path.join(game,'console.log');
 for(const network of ['lan','internet']){
  await fs.writeFile(file,'old NETWORK_DISCONNECT_REJECT_SERVERFULL\r\n');
  const diag=await diagnostic({game,network,role:'fenix',version:'0.4.11',log:path.join(game,'none')});
  diag.code('cs2');diag.restored();diag.line(ping(0));assert.match(await diag.collect(),/no_new_console/);
  await fs.appendFile(file,'KOKK_GUARD_411\r\nKOKK_FENIX_411\r\npassword '+pass+' 192.168.10.8\r\n[Client] Disconnecting from server: NETWORK_DISCONNECT_REJECT_BADPASSWORD\r\n');
  const report=await diag.collect();
  assert.match(report,/пароль/);assert.match(report,/password_error/);assert.match(report,/guard_cfg/);
  assert.doesNotMatch(report,/server_full|192\.168|cccccccc|no_new_console/);
 }
});
test('Fenix can diagnose host failure without a console and distinguishes a peer dropping',async t=>{
 const {game}=await fixture(t);
 const d=await diagnostic({game,network:'lan',role:'fenix',version:'0.4.11',log:path.join(game,'none')});
 d.line(ping(0));d.line('time FENIX411 drop peer 134 0\r');assert.doesNotMatch(d.report(),/password_error/);
 d.line('time FENIX411 drop local 133 0\r');assert.match(d.report(),/lan_reject/);assert.match(d.report(),/drop_before_join/);
});
test('model size and fallback reports support CRLF on Windows and horizontal axis information',async t=>{
 const {game}=await fixture(t);
 const d=await diagnostic({game,network:'local',role:'build',version:'0.4.11',log:path.join(game,'unused')});
 d.line('time fort410 size metal 18.00x112.00x112.00 x0.0000\r');
 d.line('time fort410 fallback metal invalid model\r');
 d.line('time fort411 size stakes 19.94x112.00x36.02 x1.0000 axis=y\r');
 d.line('time fort411 stakes custom\r');
 assert.match(d.report(),/metal=18.00x112.00x112.00\*0.0000/);assert.match(d.report(),/metal_invalid_model/);
 assert.match(d.report(),/stakes=19.94x112.00x36.02\*1.0000_y/);assert.match(d.report(),/stakes_custom/);
});
test('FENIX activation and menu binding are separate from joining a training server',async t=>{
 const {game}=await fixture(t),log=path.join(game,'absent.log');
 const d=await require('../siege-diagnostics.cjs').diagnostic({game,network:'solo',role:'fenix',version:'0.4.12',log});
 d.line(ping(1).replace('phase=waiting','phase=fenix'));
 assert.match(d.report(),/Нет отметки/);
 await fs.appendFile(path.join(game,'console.log'),'KOKK_FENIX_412\r\nKOKK_FENIX_END_412\r\nKOKK_F6_BIND_412\r\n');
 const report=await d.collect();
 assert.match(report,/привязки F6/);
 assert.match(report,/fenix_end/);
 assert.match(report,/f6_bind/);
});
test('module diagnostics accept the new pieces without copying raw asset messages',async t=>{
 const {game}=await fixture(t);
 const d=await require('../siege-diagnostics.cjs').diagnostic({game,network:'local',role:'build',version:'0.4.12',log:path.join(game,'absent')});
 for(const name of ['stairs','ladder','deck','narrow','low','closed','door','leaf']){
  d.line('time fort412 '+name+' custom');
  assert.ok(d.report().includes(name+'_custom'));
 }
 d.line('time fort412 fallback door invalid model private');
 assert.doesNotMatch(d.report(),/private/);
});

test('ghost key respects migrated controls, empty bindings and conflicts',()=>{
 const {ghost,...old}=keys.defaults;
 assert.deepEqual(keys.read(old),keys.defaults);
 assert.equal(keys.read({...old,build:'J'}).ghost,'');
 assert.equal(keys.read(Object.fromEntries(Object.keys(old).map(id=>[id,'']))).ghost,'');
 assert.throws(()=>keys.validate({...old,ghost:'C'}));
 assert.doesNotMatch(keys.cfg({...old,ghost:''}),/ghost/);
});
test('VPN bind requires a LAN launch and a valid adapter address',async()=>{
 const server=require('../siege-server.cjs');
 for(const [mode,ip] of [['internet','26.1.2.3'],['solo','26.1.2.3'],['lan','1.2.3.4'],['lan','26.1.2.3;exit']])
  await assert.rejects(server.prepare('','',mode,pass,keys.defaults,null,null,null,ip),/Radmin VPN/);
});
test('Night accepts the short Workshop alias, verifies item and uses a different solo retry',async t=>{
 const {game}=await fixture(t),id='3447707473',selection={map:'de_dust2_night',workshopId:id};
 await fs.writeFile(path.join(game,'cfg','fenix_kokk.cfg'),'bind F6 fenix_menu\n');
 const params=internalName=>require('../siege-server.cjs').fenixParameters(game,'','solo',pass,keys.defaults,'host.cfg','guard.cfg',{...selection,internalName});
 const unknown=await params(null),known=await params('de_dust2_n');
 assert.deepEqual(unknown.clientArgs.slice(-4),['+host_workshop_map',id,'+exec_async','host']);
 assert.equal(unknown.retry,'map_workshop '+id+'; exec_async host');
 assert.equal(known.retry,'host_workshop_map '+id+'; exec_async host');
 for(const name of ['de_dust2_n','maps/DE_DUST2_N.vpk','workshop/'+id,'workshop/'+id+'/maps/night.vmap_c'])
  assert.ok(heartbeat(ping(1).replace('de_dust2',name),selection),name);
 for(const name of ['de_dust2','workshop/9222222222/de_dust2_n','workshop/'+id+'/../night','lobby_mapveto'])
  assert.equal(heartbeat(ping(1).replace('de_dust2',name),selection),null,name);
});
test('Night changing map before local_full still requests FENIX and diagnoses a subsequent map_end',async t=>{
 const {game}=await fixture(t),log=path.join(game,'test-night.log'),map='de_dust2_night',events=[];
 const diag=await diagnostic({game,network:'solo',role:'fenix',version:'0.4.16',log,map});
 const setup={solo:true,fenix:true,selection:{map,workshopId:'3447707473'},log,diag,clientArgs:['game'],
  ready:async()=>events.push('ready'),command:async r=>events.push(r),clean:async()=>{}};
 const night=ping(1).replace('de_dust2','de_dust2_n');
 let clock=0;
 const s=await startSession({setup,role:'fenix',launchClient:async()=>fs.writeFile(log,'time FENIX411 map_end\n'+ping(0)+'time FENIX411 local_full\n'+ping(1)),
  hasClient:async()=>clock<5000,notify(){},done(){},now:()=>clock,delay:async()=>{
   clock+=1000;if(clock>11000)throw Error('timeout');
   if(clock===1000){assert.match(diag.report(),/workshop_day/);assert.deepEqual(events,[]);await fs.appendFile(log,night);}
   if(clock===2000)await fs.appendFile(log,night.replace('phase=waiting','phase=fenix'));
  }});
 await s.finished;
 assert.deepEqual(events,['ready','fenix']);assert.ok(s.joined&&diag.confirmed());
 assert.match(diag.report(),/workshop_match/);assert.doesNotMatch(diag.report(),/host_map_end|workshop_day/);
 diag.line('time FENIX411 map_end');assert.match(diag.message(),/Карта закрылась/);
});
test('fort routing and ghost report codes contain no names or positions',async t=>{
 const {game}=await fixture(t);
 const diag=await diagnostic({game,network:'solo',role:'fenix',version:'0.4.17',log:path.join(game,'absent')});
 diag.line('time fort detour slot=5 id=32');diag.line('time fort breach slot=5 id=32 probes=12');
 diag.line('time spirit end clear');diag.line('time spirit end embedded');
 assert.match(diag.report(),/fort_detour fort_breach ghost_clear ghost_in_wall/);assert.doesNotMatch(diag.report(),/slot=|id=32/);
});
test('FENIX dedicated keeps rules off the client and the password off argv, binds only the selected host',async t=>{
 const {game}=await fixture(t),cfg=path.join(game,'cfg','fenix_kokk.cfg');
 const content='alias fenix_menu "echo menu"\nmp_roundtime 10\n';
 await fs.writeFile(cfg,content);
 const launch=(network,ip,selection)=>require('../siege-server.cjs').dedicatedFenix(game,'',network,pass,keys.defaults,'h.cfg','j.cfg',selection,ip);
 const r=await launch('internet','26.2.3.4',{map:'de_mirage'});
 assert.equal(r.solo,false);assert.equal(r.fenix,true);
 assert.match(r.args.join(' '),/-dedicated -ip 26\.2\.3\.4 -port 27016 .*\+map de_mirage/);
 assert.equal(r.rules,content);assert.match(r.config,/sv_lan 0/);
 assert.match(r.join,/bind F6 fenix_menu/);assert.match(r.join,/alias 9 "css_kokk_f6 9"/);
 assert.match(r.join,/connect 26\.2\.3\.4:27016/);assert.doesNotMatch(r.join,/mp_roundtime|sv_cheats/);
 assert.doesNotMatch(r.args.concat(r.clientArgs).join(' '),/ccccccc|fenix_kokk|exec_async/);
 const local=await launch('lan','',{map:'de_dust2_night',workshopId:'3447707473'});
 assert.match(local.args.join(' '),/\+host_workshop_map 3447707473/);assert.match(local.config,/sv_lan 1/);
 assert.match(local.join,/connect 127\.0\.0\.1:27016/);
 assert.equal(await fs.readFile(cfg,'utf8'),content);
});
test('dedicated Fenix accepts only confirmed server rules after local join and cleans up on stop',async t=>{
 const {game}=await fixture(t),log=path.join(game,'test.log'),events=[];
 const child=new EventEmitter();child.pid=77;child.kill=()=>child.emit('exit',0);
 const diag=await diagnostic({game,network:'lan',role:'fenix',version:'test',log});diag.restored();
 const setup={fenix:true,solo:false,selection:{map:'de_mirage'},log,joinFile:path.join(game,'cfg','join.cfg'),join:'test',diag,
  ready:async()=>events.push('ready'),command:async r=>{events.push(r);if(r==='exit')child.emit('exit',0)},clean:async()=>events.push('clean')};
 const here=ping(1).replace('de_dust2','de_mirage').replace('nav=1','nav=0');
 await fs.writeFile(log,ping(0));
 let tick=0,s;
 s=await startSession({setup,role:'fenix',launchServer(){queueMicrotask(()=>child.emit('spawn'));return child},
 launchClient:async()=>events.push('client'),notify(){},done(){},hasClient:async()=>true,now:()=>tick*1000,
 delay:async()=>{
  if(++tick===1){assert.deepEqual(events,[]);await fs.appendFile(log,here.replace('players=1 local=1','players=0 local=0'))}
  if(tick===2){assert.deepEqual(events,['ready','client']);await fs.appendFile(log,here)}
  if(tick===3){assert.equal(s.joined,false);await fs.appendFile(log,'time FENIX420 applied menu=1 ignored=0\ntime TACTICS424 active\ntime TACTICS424 retake\ntime TACTICS424 turret\n'+here.replace('phase=waiting','phase=fenix'))}
  if(tick===4){assert.ok(s.joined);await s.stop()}
  if(tick>4)throw Error('timeout');
 }});
 await s.finished;assert.deepEqual(events,['ready','client','fenix','exit','clean']);assert.equal(tick,4);
 assert.match(diag.report(),/server_rules server_menu/);assert.match(diag.report(),/ai_active ai_retake ai_turret/);assert.match(diag.report(),/подтверждена/);
});
test('FENIX launcher applies selected template to the correct process in every mode',async t=>{
 const {game}=await fixture(t),svc=require('../siege-server.cjs'),training=require('../training-presets.cjs');
 const settings=training.presets.army.settings;
 const aliases=[...new Set(training.commands(settings).filter(cmd=>cmd.startsWith('fenix_')))].map(a=>'alias '+a+' "echo run"');
 const raw=[...aliases,'alias fenix_menu "echo menu"','showconsole','echo FENIX ONE TEAMS LOADED','','// Kokk integration - original FENIX definitions above.','fenix_begin','exec kokk_smart_bots',''].join('\n');
 await fs.writeFile(path.join(game,'cfg','fenix_kokk.cfg'),raw);
 for(const mode of ['solo','lan','internet','radmin']){
  const dedicated=mode==='lan'||mode==='radmin';
  const launch=dedicated?svc.dedicatedFenix:svc.fenixParameters;
  const p=await launch(game,'',mode==='radmin'?'internet':mode,pass,keys.defaults,'h.cfg','j.cfg',{map:'de_dust2',settings},mode==='radmin'?'26.1.2.3':'');
  const payload=dedicated?p.rules:p.config;
  assert.equal((payload.match(/^fenix_add_ct$/gm)||[]).length,2);
  assert.equal((payload.match(/^fenix_add_t$/gm)||[]).length,12);
  assert.equal(p.args.includes('-dedicated'),dedicated);
  if(dedicated)assert.doesNotMatch(p.join,/fenix_add_t/);
 }
});
