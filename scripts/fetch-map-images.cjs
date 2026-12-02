const fs=require('node:fs/promises');
const crypto=require('node:crypto');
const maps=[["de_dust2","1a3e73fc9c882898706b9ca211c53ed050867260","jpg"],["de_mirage","72858c502a0cf80172d6fc76ff05948a9ee1e62d","webp"],["de_inferno","6aff1d34973e1a4c8147b7c9ae4b09236e3ed238","png"],["de_nuke","dd6f7d64b347d4ee01823b1973269ac8e31e189d","jpg"],["de_ancient","77b0ca5af4db80621e302a60d255261c971932ff","webp"],["de_anubis","f9964a7770cb36d69d7d5b10ac2d03e761ff04f5","jpg"],["de_overpass","8f563f120adb80a99a8eee2d7af7edfc902dfac1","webp"],["cs_office","e94a7e0daf8a05700971497bab239208a4f47528","png"],["cs_italy","01e8a39630e93c699f67b3ed190caebe7cb8e3bc","png"]];
const base='https://raw.githubusercontent.com/ghostcap-gaming/cs2-map-images/2b24f0bef2977698a168a1b52c8e2f50fcbf32e3/cs2/';
function imageFormat(b){
 if(b.length>=8&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'png';
 if(b.length>=3&&b.subarray(0,3).toString('hex')==='ffd8ff')return 'jpg';
 if(b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'webp';
 return null;
}
function verifyImage(id,b,sha,ext){
 if(!b.length||b.length>3*1024*1024||imageFormat(b)!==ext)throw Error('Invalid image format: '+id+' (expected '+ext+', got '+imageFormat(b)+')');
 const actual=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 if(actual!==sha)throw Error('Image SHA mismatch: '+id);
}
async function download(){
 await fs.mkdir('maps',{recursive:true});
 for(const [id,sha,ext] of maps){
  const r=await fetch(base+id+'.png',{signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error(id+': '+r.status);
  const b=Buffer.from(await r.arrayBuffer());
  verifyImage(id,b,sha,ext);
  await fs.writeFile('maps/'+id+'.'+ext,b);
  console.log(id+'.'+ext+' verified ('+b.length+' bytes)');
 }
}
module.exports={imageFormat,verifyImage,maps};
if(require.main===module)download().catch(e=>{console.error(e);process.exitCode=1;});
