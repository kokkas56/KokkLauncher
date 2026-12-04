const test=require('node:test');
const assert=require('node:assert/strict');
const s=require('../siege-launch.cjs');
const id='0123456789abcdef0123456789abcdef',p=s.request(id),prefix='2026-12-04T00:00:00Z ';
test('siege uses fixed Dust II and legal roster',()=>{assert.equal(s.MAP,'de_dust2');assert.equal(s.settings.t,24);assert.equal(s.settings.ct,2);assert.equal(s.settings.expectedCt,4);assert.equal(s.settings.expectedT,0);assert.equal(s.settings.vamp,'off');assert.equal(s.settings.takeover,false);assert.equal(s.settings.ff,false);assert.equal(p.text,'siege-v1 '+id);assert.throws(()=>s.request('bad;exec'));});
test('siege only confirms matching live map',()=>{assert.deepEqual(s.reply([prefix+'KOKK SIEGE ACCEPTED: id='+id],p),{pending:true,accepted:true});assert.equal(s.reply([prefix+'KOKK SIEGE APPLIED: id='+id+' map=de_mirage'],p).pending,true);assert.equal(s.reply([prefix+'KOKK SIEGE APPLIED: id='+id+' map=de_dust2'],p).ok,true);assert.equal(s.reply([prefix+'KOKK SIEGE APPLIED: id='+'f'.repeat(32)+' map=de_dust2'],p).pending,true);});
test('siege reports rejection and old plugin',()=>{assert.equal(s.reply([prefix+'KOKK SIEGE DENIED: id='+id+' expected 24 zombie bots'],p).ok,false);assert.equal(s.reply([prefix+'local request: '+p.text,prefix+'unknown request; use status'],p).ok,false);});

test('requires corrected plugin and uses latest observed load',()=>{assert.equal(s.supported([]),false);assert.equal(s.supported([prefix+'load entered; version=2.2.1-zombie-siege-launcher;']),false);assert.equal(s.supported([prefix+'load entered; version=2.2.2-zombie-siege-startup;']),true);assert.equal(s.supported([prefix+'load entered; version=2.2.2-zombie-siege-startup;',prefix+'load entered; version=2.1.6-throw-replan;']),false);});
