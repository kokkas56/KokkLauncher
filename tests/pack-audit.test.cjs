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
