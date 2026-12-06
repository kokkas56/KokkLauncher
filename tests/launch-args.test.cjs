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
