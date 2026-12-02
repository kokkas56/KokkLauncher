const test=require('node:test');
const assert=require('node:assert/strict');
const {mapInfo}=require('../map-catalog.cjs');
test('standard map recommendation is not a verified limit',()=>{
 const info=mapInfo('de_ancient');assert.equal(info.name,'Ancient');assert.deepEqual(info.teams,[5,5]);assert.equal(info.verifiedLimit,null);
});
test('night variants use a labeled reference source',()=>{
 assert.equal(mapInfo('ar_shoots_night').preview,'ar_shoots');assert.equal(mapInfo('de_ancient_night').preview,'de_ancient');assert.equal(mapInfo('de_ancient_night').night,true);
 assert.equal(mapInfo('de_shoots_night').preview,'ar_shoots');assert.equal(mapInfo('de_shoots_night').teams,null);
});
test('custom maps do not invent a verified capacity or screenshot',()=>{
 for(const id of ['de_cbble','de_debris','de_eldorado','de_unknown']){const m=mapInfo(id);assert.equal(m.teams,null);assert.equal(m.preview,null);assert.equal(m.verifiedLimit,null);}
 assert.equal(mapInfo('de_cbble').name,'Cobblestone');
});
