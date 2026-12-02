const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const m=require('../map-catalog.cjs');
test('catalog contains 30 maps with proper mode and safe ids',()=>{
 assert.equal(m.catalog.size,30);
 assert.deepEqual(m.modeFor('ar_pool_day'),['1','0']);
 assert.deepEqual(m.modeFor('cs_office'),['0','1']);
 assert.deepEqual(m.modeFor('de_debris'),['0','2']);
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
