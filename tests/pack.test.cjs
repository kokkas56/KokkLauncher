const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const AdmZip=require('adm-zip');
const pack=require('../pack.cjs');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const names=['addons/counterstrikesharp/plugins/KokkBridge/KokkBridge.dll','addons/BotController/bin/win64/BotController.dll','cfg/fenix_kokk.cfg'];
async function fixture(t,damage=false){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const stage=path.join(root,'stage'),game=path.join(root,'game'),backup=path.join(root,'backup'),zipfile=path.join(root,'pack.zip');
 await fs.mkdir(stage);await fs.mkdir(game);
 const z=new AdmZip();const records=names.map((p,i)=>{const data=Buffer.from('fixture-'+i);z.addFile('payload/'+p,data);return {path:p.replace(/\//g,'\\'),size:data.length,sha256:damage&&i===0?'0'.repeat(64):hash(data)}});
 z.addFile('manifest.json',Buffer.from('\uFEFF'+JSON.stringify(records)));z.writeZip(zipfile);
 return {stage,game,backup,zipfile};
}
test('only managed path families are allowed',()=>{
 assert.equal(pack.safePath('cfg\\fenix_kokk.cfg'),'cfg/fenix_kokk.cfg');
 for(const p of ['../gameinfo.gi','cfg/../x','C:/Windows/a','cfg/fenix_foo.cfg:ads','cfg/fenix_foo.cfg.','addons/unknown.dll','addons/metamod/CON.txt','addons/metamod/a//b'])assert.throws(()=>pack.safePath(p));
});
test('valid export installs and rolls back without changing unrelated files',async t=>{
 const f=await fixture(t);
 const original=Buffer.from('SearchPaths\r\n{\r\n Game csgo\r\n}\r\n');
 await fs.writeFile(path.join(f.game,'gameinfo.gi'),original);
 await fs.mkdir(path.join(f.game,'cfg'));await fs.writeFile(path.join(f.game,names[2]),'previous config');
 await fs.writeFile(path.join(f.game,'cfg','unrelated.cfg'),'keep');
 const records=await pack.unpack(f.zipfile,f.stage);
 const state=await pack.install(f.game,f.stage,records,f.backup,{tag:'pack-test'},()=>{});
 assert.equal(await fs.readFile(path.join(f.game,names[2]),'utf8'),'fixture-2');
 assert.match(await fs.readFile(path.join(f.game,'gameinfo.gi'),'utf8'),/csgo\/addons\/metamod/);
 await pack.restore(f.game,f.backup,state);
 assert.equal(await fs.readFile(path.join(f.game,names[2]),'utf8'),'previous config');
 assert.equal(await fs.readFile(path.join(f.game,'cfg','unrelated.cfg'),'utf8'),'keep');
 assert.deepEqual(await fs.readFile(path.join(f.game,'gameinfo.gi')),original);
 await assert.rejects(fs.access(path.join(f.game,names[0])));
});
test('wrong file hash is rejected before installing',async t=>{
 const f=await fixture(t,true);
 await assert.rejects(pack.unpack(f.zipfile,f.stage),/Повреждён/);
});
test('rollback refuses to overwrite externally changed files',async t=>{
 const f=await fixture(t);await fs.writeFile(path.join(f.game,'gameinfo.gi'),'SearchPaths\n{\n Game csgo\n}\n');
 const state=await pack.install(f.game,f.stage,await pack.unpack(f.zipfile,f.stage),f.backup,{tag:'test'},()=>{});
 await fs.writeFile(path.join(f.game,names[2]),'changed by user');
 await assert.rejects(pack.restore(f.game,f.backup,state),/Файл изменён/);
 assert.equal(await fs.readFile(path.join(f.game,names[2]),'utf8'),'changed by user');
});
