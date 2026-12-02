const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const s=require('../private-session.cjs');
const practice=require('../practice.cjs');
const pass='0123456789abcdef0123456789abcdef';
test('session marker binds to password hash and expires',()=>{
 const m=s.internetMarker(pass,100);assert.equal(m,'private-internet-v1 43300 '+crypto.createHash('sha256').update(pass).digest('hex'));assert.ok(!m.includes(pass));
 assert.match(s.password(),/^[0-9a-f]{32}$/);assert.throws(()=>s.internetMarker('bad',100));
});
test('invite allows only a numeric address and fixed-format password',()=>{
 assert.equal(s.invite('203.0.113.1',pass),'password '+pass+'; connect 203.0.113.1:27015');
 for(const bad of ['203.0.113.1;quit','host.example','0.0.0.0','255.255.255.255','203.0.113.1:27015'])assert.throws(()=>s.invite(bad,pass));
 assert.throws(()=>s.invite('203.0.113.1','x;quit'));
});
test('online activation never accepts LAN or unprotected sessions',()=>{
 const start='2026-12-02T12:00:00.000Z map started: de_dust2';
 const tick='2026-12-02T12:00:01.000Z tick: lan=False cheats=True nativeAI=True humans=2 nonlocal=1 controlling=0 gate=True nav=True privateLan=False privateInternet=True';
 assert.equal(practice.ready([start,tick],'de_dust2','internet'),true);
 for(const edit of [['privateInternet=True','privateInternet=False'],['gate=True','gate=False'],['lan=False','lan=True'],['controlling=0','controlling=1'],['privateLan=False','privateLan=True']])assert.equal(practice.ready([start,tick.replace(...edit)],'de_dust2','internet'),false);
 assert.equal(practice.ready([start,tick],'de_dust2','lan'),false);
 assert.equal(practice.ready([start,tick],'de_dust2','solo'),false);
});
