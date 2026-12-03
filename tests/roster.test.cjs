const test=require('node:test'),assert=require('node:assert/strict');
const t=require('../training-presets.cjs'),r=require('../roster.cjs');
const id='0123456789abcdef0123456789abcdef';
const p=r.request({...t.defaults,ct:3,t:5,difficulty:5},id);
test('roster request encodes bot counts not planned humans',()=>{assert.equal(p.text,'roster-v1 '+id+' 3 5 5 1');assert.throws(()=>r.request({...t.defaults,t:40},id));assert.throws(()=>r.request(t.defaults,'bad'));});
test('roster acknowledgement is correlated and must match real counts',()=>{assert.deepEqual(r.reply(['2026-12-03T00:00:00Z KOKK ROSTER APPLIED: id='+id+' ct=3 t=5 difficulty=5'],p),{ok:true,accepted:false,message:'CT 3 · T 5 · сложность 5'});assert.equal(r.reply(['x KOKK ROSTER APPLIED: id='+id+' ct=5 t=10 difficulty=5'],p).ok,false);assert.equal(r.reply(['x KOKK ROSTER APPLIED: id='+'f'.repeat(32)+' ct=3 t=5 difficulty=5'],p).pending,true);assert.equal(r.reply(['x KOKK ROSTER ACCEPTED: id='+id+' ct=3 t=5','x KOKK ROSTER DENIED: id='+id+' timeout'],p).ok,false);assert.equal(r.reply(['x local request: '+p.text,'x unknown request; use status'],p).ok,false);});
