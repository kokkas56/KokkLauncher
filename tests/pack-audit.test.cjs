const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {audit}=require('../pack.cjs');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
test('audit detects changed and missing files without modifying them',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-audit-'));
 try{
  await fs.mkdir(path.join(root,'cfg'));
  await fs.writeFile(path.join(root,'gameinfo.gi'),'SearchPaths {\n Game csgo/addons/metamod\n}\n');
  await fs.writeFile(path.join(root,'cfg','fenix_good.cfg'),'original');
  await fs.writeFile(path.join(root,'cfg','fenix_changed.cfg'),'custom');
  const r=await audit(root,['good','changed','missing'].map(n=>({rel:'cfg/fenix_'+n+'.cfg',sha:sha('original')})));
  assert.equal(r.ok,2);assert.equal(r.total,4);
  assert.deepEqual(r.issues.map(x=>x.kind),['changed','missing']);
  assert.equal(await fs.readFile(path.join(root,'cfg','fenix_changed.cfg'),'utf8'),'custom');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('audit rejects paths outside managed scope and duplicate records',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-audit-'));
 try{
  await assert.rejects(audit(root,[{rel:'../other',sha:sha('x')}]));
  await assert.rejects(audit(root,[{rel:'cfg/fenix_x.cfg',sha:sha('x')},{rel:'CFG/FENIX_X.CFG',sha:sha('x')}]));
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('update removes only unchanged obsolete files and rollback restores them',async()=>{
 const {install,restore}=require('../pack.cjs');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-retire-'));
 const game=path.join(root,'game'),stage=path.join(root,'stage'),backup=path.join(root,'backup');
 try{
  await fs.mkdir(path.join(game,'cfg'),{recursive:true});await fs.mkdir(path.join(stage,'cfg'),{recursive:true});
  await fs.writeFile(path.join(game,'gameinfo.gi'),'SearchPaths {\n Game csgo/addons/metamod\n}\n');
  for(const [n,v] of [['obsolete','old'],['edited','mine'],['foreign','other']])await fs.writeFile(path.join(game,'cfg','fenix_'+n+'.cfg'),v);
  const fresh={rel:'cfg/fenix_new.cfg',sha:sha('new')};await fs.writeFile(path.join(stage,fresh.rel),'new');
  const previous=['obsolete','edited'].map(n=>({rel:'cfg/fenix_'+n+'.cfg',sha:sha('old')}));
  const result=await install(game,stage,[fresh],backup,{tag:'pack-2.0.0'},()=>{},previous);
  await assert.rejects(fs.stat(path.join(game,'cfg/fenix_obsolete.cfg')),{code:'ENOENT'});
  assert.deepEqual(result.preserved,['cfg/fenix_edited.cfg']);
  assert.equal(await fs.readFile(path.join(game,'cfg/fenix_edited.cfg'),'utf8'),'mine');
  assert.equal(await fs.readFile(path.join(game,'cfg/fenix_foreign.cfg'),'utf8'),'other');
  await restore(game,backup,result);
  assert.equal(await fs.readFile(path.join(game,'cfg/fenix_obsolete.cfg'),'utf8'),'old');
  await assert.rejects(fs.stat(path.join(game,fresh.rel)),{code:'ENOENT'});
 }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('Steam-safe install stays inactive, session toggle restores original bytes',async t=>{
 const {install,metamodStatus}=require('../pack.cjs');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-steam-reset-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const game=path.join(root,'game'),stage=path.join(root,'stage'),backup=path.join(root,'backup');
 await fs.mkdir(path.join(game,'cfg'),{recursive:true});
 await fs.mkdir(path.join(stage,'cfg'),{recursive:true});
 const original='SearchPaths {\r\n Game csgo\r\n}\r\n';
 await fs.writeFile(path.join(game,'gameinfo.gi'),original);
 const r={rel:'cfg/fenix_kokk.cfg',sha:sha('data')};
 await fs.writeFile(path.join(game,r.rel),'data');await fs.writeFile(path.join(stage,r.rel),'data');
 assert.equal(await metamodStatus(game),'inactive');
 assert.deepEqual((await audit(game,[r])).issues,[]);
 await install(game,stage,[r],backup,{tag:'test'},()=>{});
 assert.equal(await metamodStatus(game),'inactive');
 const {setMetaMod}=require('../pack.cjs');
 await setMetaMod(game,true);
 assert.equal(await metamodStatus(game),'ok');
 await setMetaMod(game,false);
 assert.equal(await fs.readFile(path.join(game,'gameinfo.gi'),'utf8'),original);
 assert.equal((await audit(game,[r])).issues.length,0);
 assert.match(await fs.readFile(path.join(game,'gameinfo.gi'),'utf8'),/Game csgo\r\n/);
 await fs.writeFile(path.join(game,'gameinfo.gi'),'SearchPaths {\n // Game csgo/addons/metamod\n}\n');
 assert.equal(await metamodStatus(game),'inactive');
});
test('corrupt backup is rejected before changing any game files',async t=>{
 const {install,restore}=require('../pack.cjs');
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-corrupt-'));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const game=path.join(root,'game'),stage=path.join(root,'stage'),backup=path.join(root,'backup');
 await fs.mkdir(path.join(game,'cfg'),{recursive:true});await fs.mkdir(path.join(stage,'cfg'),{recursive:true});
 await fs.writeFile(path.join(game,'gameinfo.gi'),'SearchPaths {\n Game csgo/addons/metamod\n}\n');
 const records=['a','b'].map(n=>({rel:'cfg/fenix_'+n+'.cfg',sha:sha('new-'+n)}));
 for(const [i,r] of records.entries()){await fs.writeFile(path.join(game,r.rel),'old-'+i);await fs.writeFile(path.join(stage,r.rel),'new-'+['a','b'][i]);}
 const state=await install(game,stage,records,backup,{tag:'test'},()=>{});
 assert.equal(state.files[0].beforeSha,sha('old-0'));
 await fs.writeFile(path.join(backup,records[0].rel),'corrupt');
 await assert.rejects(restore(game,backup,state),/Повреждена резервная копия/);
 assert.equal(await fs.readFile(path.join(game,records[0].rel),'utf8'),'new-a');
 assert.equal(await fs.readFile(path.join(game,records[1].rel),'utf8'),'new-b');
});
