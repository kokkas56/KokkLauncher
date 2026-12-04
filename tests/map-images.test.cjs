const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs');
const {imageFormat,verifyImage,maps,extraMaps}=require('../scripts/fetch-map-images.cjs');
test('detect formats by content rather than upstream filename',()=>{
 assert.equal(imageFormat(Buffer.from('89504e470d0a1a0a','hex')),'png');
 assert.equal(imageFormat(Buffer.from('ffd8ffe000104a464946','hex')),'jpg');
 assert.equal(imageFormat(Buffer.from('524946460400000057454250','hex')),'webp');
 assert.equal(imageFormat(Buffer.from('<html>')) ,null);
});
test('reject a wrong hash or image format',()=>{
 const b=Buffer.from('ffd8ffe000104a464946','hex');
 const sha=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 assert.doesNotThrow(()=>verifyImage('test',b,sha,'jpg'));
 assert.throws(()=>verifyImage('test',b,'0'.repeat(40),'jpg'),/SHA mismatch/);
 assert.throws(()=>verifyImage('test',b,sha,'png'),/Invalid image format/);
});
test('all catalog map cards reference packaged image formats',()=>{
 const html=fs.readFileSync('index.html','utf8');
 const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
 assert.equal(maps.length+extraMaps.length,30);
 for(const [id,sha,ext] of [...maps,...extraMaps]){
  assert.match(sha,/^[a-f0-9]{40}$/);
  assert.ok(html.includes('maps/'+id+'.'+ext));
  assert.ok(pkg.build.files.includes('maps/*.'+ext));
 }
});

test('night card has packaged Workshop cover and credits',()=>{const html=fs.readFileSync('index.html','utf8');const {nightPreviewURL}=require('../scripts/fetch-map-images.cjs');assert.ok(html.includes('maps/de_dust2_night.jpg'));assert.match(html,/MR\.MATTHEW × DaT/);assert.match(nightPreviewURL,/^https:\/\/images\.steamusercontent\.com\/ugc\//);});
