const test=require('node:test');
const assert=require('node:assert/strict');
const {modArgs,steamArgs}=require('../launch-args.cjs');

test('local session enters Zombie Siege with one launch path',()=>{
 const args=modArgs('de_dust2',[0,0]);
 assert.deepEqual(args.slice(-2),['+exec_async','fenix_kokk_siege']);
 assert.ok(args.includes('-insecure'));
 assert.deepEqual(args.slice(args.indexOf('+map'),args.indexOf('+map')+2),['+map','de_dust2']);
});

test('ordinary Steam restores conventional buy and ping cfg',()=>{
 assert.deepEqual(steamArgs(),['-applaunch','730','+exec_async','fenix_kokk_wheels_reset']);
});

test('launch arguments reject injected map names',()=>{
 assert.throws(()=>modArgs('de_dust2;quit',[0,0]),/Некорректная карта/);
});

const {catalog,modeFor}=require('../map-catalog.cjs');
test('every catalog map launches training and siege with Steam string arguments',()=>{
 for(const map of catalog.keys()){
  for(const siege of [false,true]){
   const mode=modeFor(map);
   const args=modArgs(map,mode,siege);
   assert.ok(args.every(arg=>typeof arg==='string'));
   assert.equal(args[args.indexOf('+game_type')+1],mode[0]);
   assert.equal(args[args.indexOf('+game_mode')+1],mode[1]);
   assert.equal(args.at(-1),siege?'fenix_kokk_siege':'fenix_kokk');
  }
 }
});
test('malformed modes fail validation',()=>{
 for(const mode of [[],[true,0],['0','1;quit'],Array(2)]){
  assert.throws(()=>modArgs('de_dust2',mode),/Некорректный режим/);
 }
});
