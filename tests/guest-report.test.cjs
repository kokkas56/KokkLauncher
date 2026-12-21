const test=require('node:test'),assert=require('node:assert/strict'),os=require('node:os'),fs=require('node:fs/promises'),path=require('node:path');
const {guestReport,reason,routeType}=require('../guest-report.cjs');
const {diagnostic}=require('../siege-diagnostics.cjs');
const {prepare}=require('../siege-server.cjs');
async function fixture(t){
 const game=await fs.mkdtemp(path.join(os.tmpdir(),'guest-'));
 t.after(()=>fs.rm(game,{recursive:true,force:true}));
 return game;
}
test('guest report requires a fresh session marker and only returns known reasons',async t=>{
 const game=await fixture(t),log=path.join(game,'console.log');
 const report=await guestReport(game,'127.0.0.1:27016',true,{},'test');
 await fs.writeFile(log,'echo KOKK_JOIN_previous\nNETWORK_DISCONNECT_REJECT_SERVERFULL\n');
 assert.match((await report.collect()).text,/no_marker/);
 await fs.appendFile(log,report.prefix+'password verysecret; connect 192.168.11.123:27016\n');
 assert.match((await report.collect()).text,/no_reason/);
 await fs.appendFile(log,'[Client] Disconnecting from server: NETWORK_DISCONNECT_REJECT_LANRESTRICT\r\n');
 const r=await report.collect();
 assert.match(r.text,/lan_reject/);
 assert.doesNotMatch(r.text,/server_full|192\.168|127\.0|27016|verysecret|KOKK_JOIN|NETWORK_DISCONNECT/);
 await fs.appendFile(log,'Disconnect reason: 134\n');assert.match((await report.collect()).text,/password_error/);
 const silent=await guestReport(game,'127.0.0.1',false,{},'test');
 assert.equal(silent.prefix,'');assert.match((await silent.collect()).text,/no_console/);
});
test('route labels distinguish a second VPN, Radmin, LAN and an own address',()=>{
 const ip=address=>({address,family:'IPv4',internal:false});
 const data={'Radmin VPN':[ip('26.12.12.1')],other:[ip('10.0.2.3')]};
 assert.equal(routeType('26.99.0.1','26.12.12.1',data),'radmin_route');
 assert.equal(routeType('26.99.0.1','10.0.2.3',data),'route_not_radmin');
 assert.equal(routeType('10.0.2.2','10.0.2.3',data),'lan_same_24');
 assert.equal(routeType('10.0.2.3','10.0.2.3',data),'own_address');
 assert.equal(routeType('10.0.2.2',null,data),'route_unknown');
 assert.equal(reason('Disconnect reason: 133'),'lan_reject');
 assert.equal(reason('network_disconnect_reject_nolobby'),'lobby_reject');
 assert.equal(reason('NETWORK_DISCONNECT_LOOPDEACTIVATE'),undefined);
});
test('peer rejection stays visible after successful host entry, clears on peer join',async t=>{
 const game=await fixture(t);
 const d=await diagnostic({game,network:'lan',role:'fenix',version:'test',log:path.join(game,'x')});
 d.line('time tick: lan=True cheats=True nativeAI=True humans=0');
 d.line('time tick: lan=False cheats=True nativeAI=True humans=1');
 d.line('time HOST40 phase=fenix map=de_mirage private=1 players=1 local=1 nav=1 gate=1 director=0');
 d.line('time FENIX411 drop peer 133 0');
 assert.match(d.report(),/Гость не вошёл/);assert.match(d.report(),/sv_lan_0/);
 assert.doesNotMatch(d.report(),/sv_lan_1/);assert.equal(d.confirmed(),true);
 d.line('time FENIX411 peer_full');assert.doesNotMatch(d.message(),/Гость не вошёл/);
 d.line('time FENIX411 drop peer 134 0');assert.match(d.message(),/пароль/);
 d.line('time FENIX411 map_end');assert.doesNotMatch(d.report(),/Гость не вошёл|host_peer_full/);
});
test('explicit LAN option cannot select external addresses, other modes or mixed policies',async()=>{
 for(const [mode,addr,vpn] of [['internet','10.0.0.1',''],['lan','1.2.3.4',''],['lan','10.0.0.1','26.1.1.1'],['lan','10.0.0.1;quit','']])
  await assert.rejects(prepare(null,null,mode,null,null,null,null,{map:'de_dust2'},vpn,addr),/локальной сети/);
});
