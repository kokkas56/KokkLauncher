const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events'),{PassThrough}=require('node:stream');
const {launchHost,inspectHost,moduleStages}=require('../siege-host.cjs');
const {diagnostic}=require('../siege-diagnostics.cjs');
const {parameters}=require('../siege-server.cjs');
const {startSession}=require('../siege-session.cjs');
const keys=require('../siege-keys.cjs');
async function fixture(t){
 const game=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-host-'));t.after(()=>fs.rm(game,{recursive:true,force:true}));
 await fs.writeFile(path.join(game,'gameinfo.gi'),'Game csgo/addons/metamod\r\n');
 const log=path.join(game,'no-runtime.log');
 const diag=await diagnostic({game,network:'local',role:'build',version:'0.4.5',log});
 const exe=path.join(game,'bin','win64','cs2.exe');
 return {game,log,diag,exe,...parameters('local','b'.repeat(32),keys.defaults)};
}
test('dedicated startup uses the engine directory and consumes both streams without exporting text',async t=>{
 const setup=await fixture(t);
 const c=launchHost(setup,(exe,args,options)=>{
  assert.equal(options.cwd,path.dirname(exe));assert.deepEqual(options.stdio,['ignore','pipe','pipe']);
  assert.ok(args.includes('-dedicated')&&args.includes('-condebug')&&!args.includes('-console'));
  return {stdout:new PassThrough(),stderr:new PassThrough()};
 });
 c.stdout.write('KOKK_HOST_CFG_045\nsv_password secret123\n');
 c.stderr.write('Failed to initi');c.stderr.write('alize Steamworks SDK for gameserver. name123 1.2.3.4');
 const report=await setup.diag.collect();
 assert.match(report,/output cfg steam_error/);assert.doesNotMatch(report,/secret123|name123|1\.2\.3\.4|SDK/);
});
test('module evidence is restricted to the child server PID and six well-known libraries',async()=>{
 const csv='"cs2.exe","78","server.dll, Engine2.DLL, private.dll"\r\n"cs2.exe","79","metamod.2.cs2.dll, counterstrikesharp.dll, hostfxr.dll, coreclr.dll"';
 assert.deepEqual(moduleStages(csv,78),['engine_loaded','server_loaded']);
 assert.deepEqual(moduleStages(csv,79),['metamod_loaded','css_loaded','hostfxr_loaded','dotnet_loaded']);
 assert.deepEqual(moduleStages(csv,7),[]);
 const flags=[];let calls=0;
 const run=async(exe,args)=>{calls++;assert.ok(args.includes('PID eq 78'));return {stdout:csv}};
 const diag={code:s=>flags.push(s)};
 await inspectHost({pid:78},diag,run);
 await inspectHost({pid:78,killed:true},diag,run);await inspectHost({pid:78,exitCode:0},diag,run);
 assert.equal(calls,1);assert.deepEqual(flags,['engine_loaded','server_loaded']);
});
test('local server reads new engine events, ignoring previous launch and private strings',async t=>{
 const setup=await fixture(t),file=path.join(setup.game,'console.log');
 await fs.writeFile(file,'bad password\n');
 const d=await diagnostic({...setup,network:'local',role:'build',version:'0.4.5'});
 await fs.appendFile(file,'Failed to bind port 27016 private_user\n');
 const r=await d.collect();assert.match(r,/bind_error/);assert.doesNotMatch(r,/private_user|bad password|password_error/);
});
test('server without KokkBridge reports its last known stage, times out and cleans up without starting client',async t=>{
 const setup=await fixture(t),child=new EventEmitter(),events=[];
 let clock=0,outcome='',starts=0;
 setup.command=async role=>{assert.equal(role,'exit');child.emit('exit',0)};
 setup.clean=async()=>events.push('clean');
 const s=await startSession({setup,role:'build',launchServer(){queueMicrotask(()=>child.emit('spawn'));return child},
  inspect:async(c,d)=>{assert.equal(c,child);d.code('engine_loaded');d.code('metamod_loaded')},
  launchClient:async()=>{starts++},notify:s=>events.push(s),done:s=>{outcome=s},
  now:()=>clock,delay:async()=>{clock+=1000;if(clock>95000)throw Error('timeout')}});
 await s.finished;
 assert.equal(clock,90000);assert.equal(starts,0);assert.equal(events.at(-1),'clean');
 assert.match(events[0],/MetaMod · 3 из 90/);assert.match(setup.diag.report(),/server_timeout/);assert.match(outcome,/Нет подтверждения CounterStrikeSharp/);
});
test('a clean Siege cache and a cache upgraded from 0.4.5 have both core files',async t=>{
 const {ensureCore}=require('../siege-server.cjs');
 const {game}=await fixture(t);
 const dir=path.join(game,'addons/counterstrikesharp/configs');
 const core=path.join(dir,'core.json'),example=path.join(dir,'core.example.json');
 await ensureCore(game);
 const settings=JSON.parse(await fs.readFile(core,'utf8'));
 assert.equal(settings.PluginAutoLoadEnabled,true);
 assert.equal(settings.FollowCS2ServerGuidelines,true);
 assert.equal(settings.AutoUpdateEnabled,false);
 assert.equal(await fs.readFile(core,'utf8'),await fs.readFile(example,'utf8'));
 assert.ok((await fs.stat(path.join(dir,'plugins'))).isDirectory());
 await fs.rm(dir,{recursive:true});
 await ensureCore(game);assert.deepEqual(JSON.parse(await fs.readFile(core,'utf8')),settings);
 await fs.writeFile(core,'{"ServerLanguage":"ru"}');await ensureCore(game);
 assert.equal(await fs.readFile(core,'utf8'),'{"ServerLanguage":"ru"}');
});
test('invalid core or disabled autoload is reported before CS2 starts, without overwriting existing files',async t=>{
 const {ensureCore}=require('../siege-server.cjs');
 const {game}=await fixture(t);
 await ensureCore(game);const file=path.join(game,'addons/counterstrikesharp/configs/core.json');
 for(const bad of ['{','null','[]','{"PublicChatTrigger":false}','{"PluginAutoLoadEnabled":false}']){
  await fs.writeFile(file,bad);
  await assert.rejects(ensureCore(game),/core.json/);
  assert.equal(await fs.readFile(file,'utf8'),bad);
 }
});
test('native CSS config errors, template fallback and server plugin errors stay distinct from map failures',async t=>{
 const {diag}=await fixture(t);
 const read=diag.reader('output');
 read('Failed to load server plugin CounterStrikeSharp\r\nCoreConfig file not ');
 read('found.\r\n');
 assert.match(diag.report(),/core_error/);assert.match(diag.message(),/core.json/);
 assert.doesNotMatch(diag.report(),/map_error/);
 const second=await fixture(t);const ok=second.diag.reader('output');
 ok('CoreConfig file not found, creating one from example.\r\nCoreConfig loaded.\r\n.NET Runtime Initialised.\r\n');
 assert.match(second.diag.report(),/core_loaded runtime_ok/);assert.doesNotMatch(second.diag.report(),/core_error/);
 ok('Failed to load map de_dust2');assert.match(second.diag.report(),/map_error/);
});
