const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const m=require('../map-catalog.cjs');
test('catalog contains 31 maps with proper mode and safe ids',()=>{
 assert.equal(m.catalog.size,31);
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

test('find subscribed workshop maps and use explicit item id, ignore unrelated VPK fragments',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'map-workshop-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const game=path.join(root,'steamapps','common','CS2','game','csgo');await fs.mkdir(path.join(game,'maps'),{recursive:true});await fs.writeFile(path.join(game,'maps','de_dust2.vpk'),'');
 const item=path.join(root,'steamapps','workshop','content','730','3246527710');await fs.mkdir(item,{recursive:true});await fs.writeFile(path.join(item,'3246527710.vpk'),'');
 const unknown=path.join(root,'steamapps','workshop','content','730','123456789');await fs.mkdir(unknown,{recursive:true});await fs.writeFile(path.join(unknown,'de_custom.vpk'),'');
 const inv=await m.installedMaps(game);assert.equal(inv.workshop.de_grail,'3246527710');assert.equal(inv.workshop.de_custom,'123456789');
 assert.equal((await m.validateMap(game,'de_grail')).workshopId,'3246527710');assert.equal((await m.validateMap(game,'de_dust2')).workshopId,null);
 assert.equal(m.workshopURL('de_grail'),'https://steamcommunity.com/sharedfiles/filedetails/?id=3246527710');assert.match(m.workshopURL('de_dust2'),/appid=730/);assert.throws(()=>m.workshopURL('de_test;quit'));
});
test('measured map capacity is capped by launcher slots, stale data is rejected',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'map-cap-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const dir=path.join(root,'addons','counterstrikesharp','plugins','KokkBridge','kokk_map_capacity');
 await fs.mkdir(dir,{recursive:true});await fs.mkdir(path.join(root,'maps'));await fs.writeFile(path.join(root,'maps','de_dust2.vpk'),'');
 const at=new Date(Date.now()+1000).toISOString(),f=path.join(dir,'de_dust2.json');await fs.writeFile(f,JSON.stringify({map:'de_dust2',ct:15,t:20,at}));
 assert.deepEqual(await m.mapCapacity(root,'de_dust2'),{ct:15,t:20,total:32,at});
 await fs.writeFile(f,JSON.stringify({map:'de_dust2',ct:15,t:20,at:'2020-01-01T00:00:00Z'}));assert.equal(await m.mapCapacity(root,'de_dust2'),null);
});

test('Dust II Night uses the exact Workshop ID even with generic filename and daylight map',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'night-workshop-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const game=path.join(root,'steamapps','common','CS2','game','csgo');await fs.mkdir(path.join(game,'maps'),{recursive:true});await fs.writeFile(path.join(game,'maps','de_dust2.vpk'),'');
 assert.equal((await m.validateMap(game,'de_dust2_night')).workshopId,'3447707473');assert.equal((await m.installedMaps(game)).workshop.de_dust2_night,undefined);
 const dir=path.join(root,'steamapps','workshop','content','730','3447707473');await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,'3447707473.vpk'),'map');
 const other=path.join(root,'steamapps','workshop','content','730','123456789');await fs.mkdir(other,{recursive:true});await fs.writeFile(path.join(other,'de_dust2_night.vpk'),'other');
 const inv=await m.installedMaps(game);assert.equal(inv.workshop.de_dust2_night,'3447707473');assert.ok(inv.ids.includes('de_dust2'));
 assert.equal((await m.validateMap(game,'de_dust2_night')).workshopId,'3447707473');assert.equal((await m.validateMap(game,'de_dust2')).workshopId,null);assert.equal(m.mapName('de_dust2_night'),'DUST II NIGHT');assert.equal(m.mapInfo('de_dust2_night').night,true);
});

test('night package detection supports nested and split VPK storage, not merely an empty directory',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'night-nested-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const game=path.join(root,'steamapps','common','CS2','game','csgo');await fs.mkdir(path.join(game,'maps'),{recursive:true});
 const dir=path.join(root,'steamapps','workshop','content','730','3447707473','content','maps');await fs.mkdir(dir,{recursive:true});
 assert.equal((await m.installedMaps(game)).workshop.de_dust2_night,undefined);
 await fs.writeFile(path.join(dir,'dust2_dir.vpk'),'map');assert.equal((await m.installedMaps(game)).workshop.de_dust2_night,'3447707473');
});

test('siege category contains exactly two maps and does not change ordinary map modes',()=>{assert.deepEqual([...m.catalog.keys()].filter(id=>m.matchesFilter(id,'siege')),['de_dust2','de_dust2_night']);assert.equal(m.matchesFilter('de_dust2','de'),true);assert.equal(m.matchesFilter('de_dust2_night','de'),true);});
test('Workshop launch uses client map command with safe internal name, server command for shared sessions',()=>{assert.deepEqual(m.launchArgs('de_dust2_night','3447707473','dust2night'),['+map_workshop','3447707473','dust2night']);assert.deepEqual(m.launchArgs('de_grail','3246527710'),['+map_workshop','3246527710']);assert.deepEqual(m.launchArgs('de_grail','3246527710',null,true),['+host_workshop_map','3246527710']);assert.deepEqual(m.launchArgs('de_dust2'),['+map','de_dust2']);assert.throws(()=>m.launchArgs('de_grail','3246527710','map;quit'));});
test('read safe workshop map name from metadata in installed item',async t=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'workshop-name-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));const game=path.join(root,'steamapps','common','CS2','game','csgo');const dir=path.join(root,'steamapps','workshop','content','730','3447707473');await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,'publish_data.txt'),'"map_name" "maps/dust2night.vmap"');assert.equal((await m.validateMap(game,'de_dust2_night')).internalName,'dust2night');assert.equal(m.workshopMapName('"map_name" "foo;quit"'),null);});
test('Night resolves map from a numeric VPK, skips preloads, broken or ambiguous trees',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'night-vpk-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const game=path.join(root,'steamapps','common','CS2','game','csgo'),id='3447707473';
 const dir=path.join(root,'steamapps','workshop','content','730',id),file=path.join(dir,id+'.vpk');
 await fs.mkdir(dir,{recursive:true});
 const get=()=>m.resolveWorkshopName(game,'',id);
 for(const version of [1,2]){
  const h=Buffer.alloc(version===1?12:28),entry=Buffer.alloc(20);
  h.writeUInt32LE(0x55aa1234);h.writeUInt32LE(version,4);
  entry.writeUInt16LE(65535,16);entry.writeUInt16LE(2,4);
  async function pack(...names){
   const tree=Buffer.concat([Buffer.from('vmap_c\0maps\0'),...names.flatMap(n=>[Buffer.from(n+'\0'),entry]),Buffer.alloc(3)]);
   h.writeUInt32LE(tree.length,8);await fs.writeFile(file,Buffer.concat([h,tree]));
  }
  await pack('de_Dust2_N');assert.equal(await get(),'de_dust2_n');
  await pack('night','second');assert.equal(await get(),null);
  await pack('de_dust2');assert.equal(await get(),null);
  await pack('bad;quit');assert.equal(await get(),null);
  h.writeUInt32LE(0xffffffff,8);await fs.writeFile(file,h);assert.equal(await get(),null);
 }
});
