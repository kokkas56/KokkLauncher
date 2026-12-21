'use strict';
// Recover the exact assets from the last published launcher. Never run the installer.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const pack=require('../pack.cjs');
const {maps,extraMaps,verifyImage}=require('./fetch-map-images.cjs');
const release={url:'https://github.com/kokkas56/KokkLauncher/releases/download/v0.4.0/KokkLauncher-Setup.exe',size:197796153,sha:'2d7353d42872bc4699d7aa697dafd898acdfd14112491daadf7e14ce50810df0'};
async function build(){
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-res-'));
 try{
  const exe=process.argv[2]||path.join(temp,'base.exe');
  if(!process.argv[2])await pack.download(release,exe,console.log);
  if(await pack.fileHash(exe)!==release.sha)throw Error('Incorrect v0.4.0 bootstrap hash');
  const bytes=await fs.readFile(exe);
  // NSIS v0.4.0 has a single embedded 7z payload followed by an updater blockmap.
  const archive=path.join(temp,'assets.7z');
  await fs.writeFile(archive,bytes.subarray(145889,145889+197292056));
  const bin=require('7zip-bin').path7za;
  if(process.platform!=='win32')await fs.chmod(bin,0o755);
  execFileSync(bin,['x',archive,'-o'+temp,'resources/siege.zip','resources/app.asar'],{stdio:'inherit'});
  const src=path.join(temp,'resources'),zip=path.join(src,'siege.zip');
  if(await pack.fileHash(zip)!==require('../siege-server.cjs').packHash)throw Error('Siege archive mismatch');
  await fs.mkdir('generated',{recursive:true});
  await fs.copyFile(zip,'generated/siege.zip');
  await require('./check-siege-runtime.cjs').checkRuntime(path.resolve('generated'));
  await fs.mkdir('maps',{recursive:true});
  const asar=await import('@electron/asar');
  for(const [id,sha,ext] of [...maps,...extraMaps,['de_dust2_night',null,'jpg']]){
   const file='maps/'+id+'.'+ext;
   const data=asar.extractFile(path.join(src,'app.asar'),file);
   if(sha)verifyImage(id,data,sha,ext);
   await fs.writeFile(file,data);
  }
  await require('../siege-server.cjs').verify('generated');
  console.log('Verified bundled maps, legacy pack and Siege server plugin');
 }finally{await fs.rm(temp,{recursive:true,force:true})}
}
build().catch(e=>{console.error(e);process.exitCode=1});
