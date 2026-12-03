const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const w=require('../wheel-launch.cjs');
test('wheel launch defaults to KOKK; does not issue absent CFG or arbitrary commands',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-wheel-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 await fs.mkdir(path.join(root,'cfg'));
 assert.deepEqual((await w.args(root)).args,[]);
 await fs.writeFile(path.join(root,'cfg','fenix_kokk_wheels.cfg'),'// test');
 await fs.writeFile(path.join(root,'cfg','fenix_kokk_wheels_reset.cfg'),'// test');
 assert.deepEqual((await w.args(root)).args,['+exec','fenix_kokk_wheels']);
 assert.deepEqual((await w.args(root,'standard')).args,['+exec','fenix_kokk_wheels_reset']);
 assert.deepEqual((await w.args(root,'unchanged')).args,[]);
 await assert.rejects(w.args(root,'quit;exec evil'));
});
