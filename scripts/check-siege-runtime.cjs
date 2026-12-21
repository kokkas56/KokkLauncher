'use strict';
// Exercise the package that is about to be shipped, not a mock deployment.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const server=require('../siege-server.cjs'),keys=require('../siege-keys.cjs');
async function checkRuntime(resources){
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-runtime-'));
 try{
  const game=path.join(temp,'game/csgo'),info=path.join(game,'gameinfo.gi');
  const original='SearchPaths\r\n{\r\n Game csgo\r\n}\r\n';
  await fs.mkdir(path.join(game,'cfg'),{recursive:true});
  await fs.mkdir(path.join(game,'addons'));
  await fs.writeFile(path.join(game,'addons/prior.txt'),'keep');
  await fs.writeFile(info,original);
  await fs.mkdir(path.join(temp,'game/bin/win64'),{recursive:true});
  await fs.writeFile(path.join(temp,'game/bin/win64/cs2.exe'),'placeholder');
  const setup=await server.prepare(game,resources,'local','1'.repeat(32),keys.defaults,()=>{});
  try{
   const css=path.join(game,'addons/counterstrikesharp');
   for(const rel of ['configs/core.json','configs/core.example.json']){
    const cfg=JSON.parse(await fs.readFile(path.join(css,rel),'utf8'));
    assert.equal(cfg.PluginAutoLoadEnabled,true);assert.equal(cfg.FollowCS2ServerGuidelines,true);
   }
   for(const rel of ['metamod/bin/win64/server.dll','metamod/bin/win64/metamod.2.cs2.dll',
     'metamod/counterstrikesharp.vdf','counterstrikesharp/bin/win64/counterstrikesharp.dll',
     'counterstrikesharp/api/CounterStrikeSharp.API.dll','counterstrikesharp/gamedata/gamedata.json',
     'counterstrikesharp/plugins/BotNav/BotNav.dll','counterstrikesharp/plugins/KokkBridge/KokkBridge.dll']){
    assert.ok((await fs.stat(path.join(game,'addons',rel))).size>0,rel);
   }
   await setup.ready();
  }finally{await setup.clean()}
  assert.equal(await fs.readFile(info,'utf8'),original);
  assert.deepEqual(await fs.readdir(path.join(game,'addons')),['prior.txt']);
  console.log('Siege runtime and restoration verified');
 }finally{await fs.rm(temp,{force:true,recursive:true})}
}
module.exports={checkRuntime};
