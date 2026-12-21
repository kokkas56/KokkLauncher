'use strict';
const path=require('node:path');
const {spawn,execFile}=require('node:child_process');
const {promisify}=require('node:util');
const exec=promisify(execFile);

// The server is a direct child, never the player's Steam client.
function launchHost(setup,launch=spawn){
 const child=launch(setup.exe,setup.args,{
  cwd:path.dirname(setup.exe),windowsHide:true,stdio:['ignore','pipe','pipe']
 });
 for(const stream of [child.stdout,child.stderr]){
  if(!stream)continue;
  const scan=setup.diag?.reader('output');
  stream.on('error',()=>setup.diag?.code('stream_error'));
  stream.on('data',chunk=>{if(scan)scan(chunk)});
 }
 return child;
}
const stages=[
 ['engine2.dll','engine_loaded'],['server.dll','server_loaded'],
 ['metamod.2.cs2.dll','metamod_loaded'],['counterstrikesharp.dll','css_loaded'],
 ['hostfxr.dll','hostfxr_loaded'],['coreclr.dll','dotnet_loaded']
];
function moduleStages(csv,pid){
 const row=csv.split(/\r?\n/).find(s=>s.toLowerCase().startsWith('"cs2.exe","'+pid+'","'));
 if(!row)return [];
 const names=new Set(row.slice(0,-1).split('","')[2].toLowerCase().split(/,\s*/));
 return stages.filter(([name])=>names.has(name)).map(([,label])=>label);
}
async function inspectHost(child,diag,run=exec){
 if(!Number.isSafeInteger(child.pid)||child.pid<1||child.exitCode!=null||child.killed||!diag)return;
 const pid=child.pid;
 try{
  const {stdout}=await run('tasklist.exe',['/FI','PID eq '+pid,'/M','/FO','CSV','/NH'],{windowsHide:true,timeout:2500,maxBuffer:256*1024});
  if(child.exitCode!=null||child.killed)return;
  const found=moduleStages(stdout,pid);
  if(!found.length)diag.code('modules_unknown');
  for(const name of found)diag.code(name);
 }catch{diag.code('modules_unknown')}
}
module.exports={launchHost,inspectHost,moduleStages};
