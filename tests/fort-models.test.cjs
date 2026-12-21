'use strict';
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict'),test=require('node:test');
const {prepareModels,park,paths,models,hasResources}=require('../fort-models.cjs');
async function fixture(t){
 const work=await fs.mkdtemp(path.join(os.tmpdir(),'Осада CS2 '));
 t.after(()=>fs.rm(work,{recursive:true,force:true}));
 const p={work,game:path.join(work,'game','csgo'),base:path.join(work,'test'),exe:path.join(work,'game','bin','win64','cs2.exe')};
 for(const dir of [p.game,p.base,path.dirname(p.exe)])await fs.mkdir(dir,{recursive:true});
 return p;
}
test('missing tools and network sessions use stock models without edits',async t=>{
 const p=await fixture(t);
 assert.equal(await prepareModels(p,'local',assert.fail),'missing');
 for(const network of ['lan','internet'])assert.equal(await prepareModels(p,network,assert.fail),'shared');
 assert.deepEqual(await fs.readdir(p.game),[]);
});
test('local kit has meshes and four independent firing port hulls, stages and reuses a complete batch',async t=>{
 const p=await fixture(t),{live,cache,src,bin}=paths(p);
 await fs.writeFile(bin,'test');
 const fake=Buffer.from('DATA'.repeat(40));let calls=0;
 const build=async(exe,args,opts)=>{
  assert.equal(exe,bin);assert.equal(opts.cwd,path.dirname(bin));assert.equal(opts.shell,undefined);
  assert.deepEqual(args.slice(0,3),['-game',p.game,'-i']);assert.equal(path.dirname(args[3]),src);
  const name=path.basename(args[3]);
  const input=await fs.readFile(args[3],'utf8');
  if(name.endsWith('.vmdl')){
   const hulls=input.match(/"PhysicsHullFile"/g)||[];
   assert.equal(hulls.length,name==='embrasure.vmdl'?4:name==='stakes.vmdl'?16:name==='stairs.vmdl'?8:['door.vmdl','turret.vmdl','mortar.vmdl'].includes(name)?3:1);
   for(const [,mesh] of input.matchAll(/filename = "models\/kokk_siege_0425\/(\w+.fbx)"/g)){
    const bytes=await fs.readFile(path.join(src,mesh));assert.match(bytes.subarray(0,21).toString(),/Kaydara FBX Binary/);
   }
  }else await fs.writeFile(path.join(live,'siding.vtex_c'),fake);
  await fs.writeFile(path.join(live,name+'_c'),fake);calls++;
  return {stdout:'ok',stderr:''};
 };
 assert.equal(await prepareModels(p,'local',()=>{},build),'custom');
 assert.equal(calls,models.length+1);assert.ok(await hasResources(live));
 await park(p);assert.ok(await hasResources(cache));
 assert.equal(await prepareModels(p,'solo',assert.fail,assert.fail),'custom');
 await park(p);assert.ok(await hasResources(cache));
});
test('a failed compiler never enables partial content and foreign files are left untouched',async t=>{
 const p=await fixture(t),{live,cache,bin}=paths(p);
 await fs.writeFile(bin,'test');
 const failing=async()=>{throw Error('test compilation failed')};
 assert.equal(await prepareModels(p,'local',()=>{},failing),'failed');
 await park(p);assert.ok(!await hasResources(cache));
 await fs.mkdir(live);await fs.writeFile(path.join(live,'user'),'keep');
 assert.equal(await prepareModels(p,'solo',assert.fail,assert.fail),'failed');
 await park(p);assert.equal(await fs.readFile(path.join(live,'user'),'utf8'),'keep');
});
