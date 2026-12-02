const test=require('node:test');
const assert=require('node:assert/strict');
const {mapInfo,modeFor,catalog}=require('../map-catalog.cjs');
test('standard map recommendation is not a verified limit',()=>{
 const info=mapInfo('de_ancient');assert.equal(info.name,'Ancient');assert.deepEqual(info.teams,[5,5]);assert.equal(info.verifiedLimit,null);
});
test('known night maps have their own bundled preview',()=>{
 for(const id of ['ar_shoots_night','de_ancient_night']){assert.equal(catalog.has(id),true);assert.equal(mapInfo(id).night,true);assert.equal(mapInfo(id).preview,null);}
 assert.equal(mapInfo('de_shoots_night').preview,'ar_shoots_night');assert.equal(mapInfo('de_shoots_night').teams,null);
});
test('Wingman maps recommend two players per side, not verified limits',()=>{
 for(const id of ['de_poseidon','de_debris','de_eldorado']){assert.deepEqual(mapInfo(id).teams,[2,2]);assert.equal(mapInfo(id).mode,'wingman');assert.deepEqual(modeFor(id),['0','2']);assert.equal(mapInfo(id).verifiedLimit,null);}
 assert.equal(mapInfo('de_cbble').name,'Cobblestone');assert.equal(mapInfo('de_unknown').teams,null);
});
