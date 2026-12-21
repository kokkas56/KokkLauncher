'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');
const {parseRequest,startCatalog}=require('../siege-catalog.cjs');
const id='1'.repeat(32);
test('catalog permits only known session format and bounds',()=>{
 assert.equal(parseRequest(id+' -1 40').left,'40');
 assert.deepEqual(parseRequest(id+' -1 12'),{id,cash:'-1',left:'12'});
 for(const v of ['bad -1 12',id+' -2 0',id+' 0 41',id+' 1 4;exit',id+' 0 -1'])assert.equal(parseRequest(v),null);
});
test('catalog authorizes only its current main frame, consumes a single choice and closes with session',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-shop-'));
 const ui=path.join(dir,'kokk_catalog_ui.txt'),choice=path.join(dir,'kokk_catalog_choice.txt');
 let handler,windows=[];
 class Window extends EventEmitter{
  constructor(options){super();this.options=options;windows.push(this)}
  webContents=Object.assign(new EventEmitter(),{mainFrame:{},setWindowOpenHandler(){}});
  setAlwaysOnTop(){}show(){this.visible=true}focus(){}isDestroyed(){return !!this.dead}destroy(){this.dead=true}
  async loadFile(file,{query}){assert.equal(path.basename(file),'catalog.html');this.query=query}
 }
 const ctl=startCatalog({dir},{ipcMain:{handle:(_,f)=>handler=f,removeHandler:()=>handler=null},BrowserWindow:Window,
  screen:{getCursorScreenPoint(){},getDisplayNearestPoint:()=>({workArea:{x:0,y:0,width:1280,height:720}})}},assert.fail);
 t.after(async()=>{await ctl.stop();await fs.rm(dir,{recursive:true,force:true})});
 await fs.writeFile(ui,id+' -1 12');await ctl.tick();
 const w=windows[0],sender=w.webContents,e={sender,senderFrame:sender.mainFrame};
 assert.ok(w.visible&&w.options.webPreferences.sandbox);
 assert.equal(await handler({...e,senderFrame:{}},id,'wood'),false);
 assert.equal(await handler(e,id,'wood;quit'),false);
 assert.equal(await handler(e,'0'.repeat(32),'metal'),false);
 assert.equal(await handler(e,id,'wood'),true);
 assert.equal(await fs.readFile(choice,'utf8'),id+' wood');assert.ok(w.dead);
 await ctl.tick();assert.equal(windows.length,1);
 const id2='2'.repeat(32);
 await fs.writeFile(ui,id2+' 100 1');await ctl.tick();
 assert.equal(await handler(e,id2,'stakes'),false);
 assert.equal(windows.length,2);
 await fs.unlink(ui);await ctl.tick();assert.ok(windows[1].dead);
 await ctl.stop();assert.equal(handler,null);
});
test('blueprints use installed meshes or built-in emplacements',async()=>{
 const root=path.join(__dirname,'..'),script=await fs.readFile(path.join(root,'catalog.cjs'),'utf8');
 const models=require('../fort-models.cjs').models;
 const cards=[...script.matchAll(/^ \['([a-z]+)','[^']+',(\d+),/gm)].filter(m=>+m[2]);
 assert.equal(cards.length,17);assert.equal(new Set(cards.map(m=>m[1])).size,17);
 for(const [,kind] of cards){
  if(['turret','mortar'].includes(kind)){assert.ok(script.includes("type==='"+kind+"'"));continue}
  assert.ok(models.includes(kind==='closed'?'leaf':kind));
  assert.ok((await fs.stat(path.join(root,'fort-kit',kind+'.png'))).size>5000);
 }
 assert.equal(+cards.find(m=>m[1]==='wood')[2],1000);
 assert.equal(+cards.find(m=>m[1]==='metal')[2],3000);
 assert.match(script,/\['mine','Мина',1,600,/);
});
test('Fenix guests on LAN and Radmin get their own temporary catalogue binding',()=>{
 const {setupVisit}=require('../guest-catalog.cjs'),{visit}=require('../siege-server.cjs'),keys=require('../siege-keys.cjs');
 const pw='f'.repeat(32);
 for(const addr of ['26.44.5.6:27016','192.168.10.2:27016','10.5.2.3:27016','172.31.0.4:27016']){
  const cfg=visit(addr,pw,keys.defaults),a=setupVisit(addr,pw,'C',cfg),b=setupVisit(addr,pw,'C',cfg);
  assert.notEqual(a.secret,b.secret);assert.equal(a.host,addr.split(':')[0]);
  assert.match(a.cfg,/alias kokk_visit_build "css_kokk_construct [0-9a-f]{32}"\r\nbind c kokk_visit_build/);
  assert.ok(a.cfg.includes('bind j css_kokk_ghost')&&a.cfg.endsWith('connect '+addr+'\r\n'));
  assert.ok(!a.cfg.split('password')[0].includes(pw));
 }
 for(const addr of ['26.0.0.2:27015','203.0.113.1:27016','172.32.0.4:27016','127.0.0.1:27016']){
  const cfg=visit(addr,pw,keys.defaults);assert.deepEqual(setupVisit(addr,pw,'C',cfg),{cfg});
 }
});
test('all blueprints use doubled training prices',async()=>{
 const src=await fs.readFile(path.join(__dirname,'..','catalog.cjs'),'utf8');
 const costs=Object.fromEntries([...src.matchAll(/^ \['([a-z]+)','[^']+',\d+,(\d+),/gm)].map(m=>[m[1],+m[2]]));
 assert.deepEqual(costs,{wood:500,metal:1200,narrow:280,low:280,embrasure:900,door:400,closed:650,deck:400,stairs:600,ladder:200,stakes:400,sandbags:300,ammo:800,light:300,mine:600,turret:2000,mortar:2400,dismantle:0});
});
