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
test('Radmin requires the VPN adapter or a confirmed Windows description',()=>{
 const ip=address=>({address,internal:false,family:'IPv4'});
 const list={Ethernet:[ip('192.168.3.2'),ip('26.99.0.4')],'Radmin VPN':[ip('26.10.11.12'),{...ip('26.9.9.9'),internal:true}]};
 assert.deepEqual(s.adapters(list),{local:['192.168.3.2'],vpn:['26.10.11.12']});
 assert.deepEqual(s.adapters(list,['26.99.0.4','26.0.0.1']).vpn,['26.10.11.12','26.99.0.4']);
 assert.deepEqual(s.adapters({Ethernet:[ip('26.5.6.7')]}).vpn,[]);
});
test('Radmin opt-in is tied to one interface and a session, without a plaintext password',()=>{
 const value=s.radminMarker(pass,'26.12.34.56');
 assert.match(value,/^private-radmin-v1 \d+ [a-f0-9]{64} 26\.12\.34\.56$/);
 assert.ok(!value.includes(pass));
 for(const bad of ['10.0.0.1','26.123','26.1.1.1;exit','26.0.0.256','127.0.0.1'])assert.throws(()=>s.radminMarker(pass,bad));
});
