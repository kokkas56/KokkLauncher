'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {EventEmitter}=require('node:events');
const {parseRequest,startCatalog}=require('../siege-catalog.cjs');
const id='1'.repeat(32);
test('catalog permits only known session format and bounds',()=>{
 assert.deepEqual(parseRequest(id+' -1 12'),{id,cash:'-1',left:'12'});
 for(const v of ['bad -1 12',id+' -2 0',id+' 0 13',id+' 1 4;exit',id+' 0 -1'])assert.equal(parseRequest(v),null);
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
