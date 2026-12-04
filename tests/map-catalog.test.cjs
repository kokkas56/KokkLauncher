const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const m=require('../map-catalog.cjs');
test('catalog contains 25 maps with proper mode and safe ids',()=>{
 assert.equal(m.catalog.size,25);
 assert.deepEqual(m.modeFor('ar_pool_day'),['1','0']);
 assert.deepEqual(m.modeFor('cs_office'),['0','1']);
 for(const id of m.catalog.keys())assert.ok(m.validId(id));
 for(const id of ['de_../../foo','de_test;quit','de_test_dir','de_test_001','workshop/foo','de_test_preview'])assert.equal(m.validId(id),false);
});
test('detect installed maps without treating VPK fragments as maps',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'map-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const dir=path.join(root,'maps');await fs.mkdir(dir);
 for(const name of ['de_dust2.vpk','de_train.vpk','de_custom.vpk','de_dust2_001.vpk','de_dust2_dir.vpk','de_preview_preview.vpk','not_a_map.vpk'])await fs.writeFile(path.join(dir,name),'');
 const inv=await m.installedMaps(root);assert.equal(inv.known,true);assert.deepEqual(inv.ids,['de_custom','de_dust2','de_train']);
 await assert.doesNotReject(m.validateMap(root,'de_custom'));
 await assert.rejects(m.validateMap(root,'de_nuke'),/не найдена/);
 await assert.rejects(m.validateMap(root,'de_test;quit'));
});

test('discover downloaded Dust II Night in Steam Workshop and use its numeric launch id',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'night-map-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const game=path.join(root,'steamapps','common','Counter-Strike Global Offensive','game','csgo');
 const dir=path.join(root,'steamapps','workshop','content','730','3447707473');
 await fs.mkdir(path.join(game,'maps'),{recursive:true});await fs.writeFile(path.join(game,'maps','de_dust2.vpk'),'');
 await assert.rejects(m.validateMap(game,m.nightId,root),/не найдена/);
 await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,'de_dust2_night.vpk'),'test');
 const inv=await m.installedMaps(game,root);assert.ok(inv.ids.includes(m.nightId));assert.ok(inv.ids.includes('de_dust2'));
 assert.equal(inv.workshopMaps[m.nightId].name,'DUST II NIGHT');
 const result=await m.validateMap(game,m.nightId,root);assert.deepEqual(result.launchArgs,['+map_workshop','3447707473']);
 assert.deepEqual((await m.validateMap(game,'de_dust2',root)).launchArgs,['+map','de_dust2']);
});
