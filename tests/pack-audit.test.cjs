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
  await fs.writeFile(path.join(root,'cfg','fenix_good.cfg'),'original');
  await fs.writeFile(path.join(root,'cfg','fenix_changed.cfg'),'custom');
  const r=await audit(root,['good','changed','missing'].map(n=>({rel:'cfg/fenix_'+n+'.cfg',sha:sha('original')})));
  assert.equal(r.ok,1);assert.equal(r.total,3);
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
