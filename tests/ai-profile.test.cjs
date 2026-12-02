const test=require('node:test');
const assert=require('node:assert/strict');
const p=require('../ai-profile.cjs');
const id='0123456789abcdef0123456789abcdef';
test('active profile encodes fixed fields in plugin order',()=>{
 assert.equal(p.request(p.presets.active,id).text,'profile-v1 '+id+' 1 3 1 1 5 hold 1 1 1 3');
});
test('reject invalid values and arbitrary console commands',()=>{
 for(const patch of [{pace:4},{names:1},{retaliation:1},{retaliation:9},{ping:'hold; quit'},{intensity:-1},{chat:null}])assert.throws(()=>p.validate({...p.presets.active,...patch}));
 assert.throws(()=>p.request(p.presets.active,'abc'));
 assert.equal(p.validate({...p.presets.quiet,extra:'ignored'}).extra,undefined);
});
test('only the matching profile acknowledgement confirms activation',()=>{
 const old='2026-12-02 KOKK ALL ON: movement=True, economy=True';
 const prefix='2026-12-02 KOKK PROFILE ';
 const good=prefix+'APPLIED: id='+id+' providers=True chat=True';
 assert.equal(p.reply([old],id),null);
 assert.equal(p.reply([good.replace(id,'0'.repeat(32))],id),null);
 assert.equal(p.reply([old,good],id).ok,true);
 assert.equal(p.reply([good.replace('providers=True','providers=False')],id).ok,false);
 assert.equal(p.reply([prefix+'DENIED: id='+id+' invalid profile'],id).applied,false);
});
