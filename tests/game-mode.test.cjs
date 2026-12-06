const test=require('node:test');
const assert=require('node:assert/strict');
const {toggleMetaMod}=require('../game-mode.cjs');
const base='GameInfo\r\n{\r\n FileSystem\r\n {\r\n  SearchPaths\r\n  {\r\n   Game csgo\r\n  }\r\n }\r\n}\r\n';
test('installation leaves ordinary Steam mode clean',()=>{
 const clean=toggleMetaMod(base,false);
 assert.match(clean,/KOKK_DISABLED Game csgo\/addons\/metamod/);
 assert.doesNotMatch(clean,/^\s*Game\s+csgo\/addons\/metamod/m);
 assert.equal(toggleMetaMod(clean,false),clean);
});
test('local session enables MetaMod and cleanup disables it again',()=>{
 const clean=toggleMetaMod(base,false),local=toggleMetaMod(clean,true);
 assert.match(local,/^\s*Game\s+csgo\/addons\/metamod \/\/ KOKK/m);
 assert.equal(toggleMetaMod(local,true),local);
 assert.equal(toggleMetaMod(local,false),clean);
});
test('existing active MetaMod is safely disabled',()=>{
 const active=base.replace('   Game csgo','   Game csgo/addons/metamod\r\n   Game csgo');
 assert.match(toggleMetaMod(active,false),/KOKK_DISABLED Game csgo\/addons\/metamod/);
});
