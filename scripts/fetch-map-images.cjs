const fs=require('node:fs/promises');
const crypto=require('node:crypto');
const maps=[["de_dust2","1a3e73fc9c882898706b9ca211c53ed050867260","jpg"],["de_mirage","72858c502a0cf80172d6fc76ff05948a9ee1e62d","webp"],["de_inferno","6aff1d34973e1a4c8147b7c9ae4b09236e3ed238","png"],["de_nuke","dd6f7d64b347d4ee01823b1973269ac8e31e189d","jpg"],["de_ancient","77b0ca5af4db80621e302a60d255261c971932ff","webp"],["de_anubis","f9964a7770cb36d69d7d5b10ac2d03e761ff04f5","jpg"],["de_overpass","8f563f120adb80a99a8eee2d7af7edfc902dfac1","webp"],["cs_office","e94a7e0daf8a05700971497bab239208a4f47528","png"],["cs_italy","01e8a39630e93c699f67b3ed190caebe7cb8e3bc","png"],["de_train","9d0bd52d971f4743b438b340f8768eabb83599c4","png"],["de_vertigo","e1f7415f01daf167869b7ebbad5caaf3497c4d6a","png"],["de_cache","08c276729b8c5c36c5e1de67975e9316dd6c466b","png"],["de_poseidon","95a5f203fd35efccc39fde3c32408b12558428fb","png"],["ar_baggage","94621ba79bfe4ae2b2712034223e888db339f720","png"],["ar_pool_day","550fa0d15504a38dd30604411b1022cde910200e","png"],["ar_shoots","fbf3fa4bbf6013753e71642f394de8fd2333c823","png"],["cs_agency","d8ea900e29edfd54cb74b06605f15b257037b743","png"],["cs_alpine","ff7f728a58458e82c5755bd8158c40066849414d","png"],["de_basalt","0657341d1bbbbbdf7d2701f08cd27b48c4773d6e","png"],["de_edin","ea2bebb41a80e66d029754ed2289382c94456d37","png"],["de_grail","ff5266709213b0612e25506027357b80b431e261","png"],["de_jura","40f1d8ecdd8c44188aeb1e69f57ac4878f074b87","png"],["de_dogtown","1b1d78d54b9e7e2bf0ec31159083fdcc545eef00","png"],["de_mills","d9f49fa49e846668fbd9b13d05e7f0c97e864d99","png"],["de_thera","dee4fce8ad1397a294a3719013321b1e0510b852","jpg"]];
const extraMaps=[["ar_shoots_night","3c393f25260feb2bca0fb4ba3b3ef1eed78d301c","png"],["de_ancient_night","cf5cb3b401cb6608ccf8cd1a39e34ddda4007689","png"],["de_cbble","1c28287a87542f884cd3be13e22c6961d75fc634","png"],["de_debris","71c14261fc99542f7258e03251358ff9cdda4567","png"],["de_eldorado","a43fdc55f84752e1b153d2cb4cd621b29793525d","png"]];
const extraBase='https://raw.githubusercontent.com/MurkyYT/cs2-map-icons/f187cf861fe87e08e4292349904ddebac905fa9a/images/thumbs/';
const base='https://raw.githubusercontent.com/ghostcap-gaming/cs2-map-images/2b24f0bef2977698a168a1b52c8e2f50fcbf32e3/cs2/';
function imageFormat(b){
 if(b.length>=8&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return 'png';
 if(b.length>=3&&b.subarray(0,3).toString('hex')==='ffd8ff')return 'jpg';
 if(b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'webp';
 return null;
}
function verifyImage(id,b,sha,ext){
 if(!b.length||b.length>6*1024*1024||imageFormat(b)!==ext)throw Error('Invalid image format: '+id+' (expected '+ext+', got '+imageFormat(b)+')');
 const actual=crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
 if(actual!==sha)throw Error('Image SHA mismatch: '+id);
}
const nightPreviewURL='https://images.steamusercontent.com/ugc/13571171535274906700/7ED97CD26BC62262D698CA207A12A4B2A53162AC/?ima=fit&imcolor=%23000000&imh=151&impolicy=Letterbox&imw=268&letterbox=true';
async function downloadNightPreview(){
 // Optional official Workshop cover. Never fail a launcher build if Steam CDN is temporarily unavailable.
 try{
  const r=await fetch(nightPreviewURL,{signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  const bytes=Buffer.from(await r.arrayBuffer());
  if(bytes.length<1000||bytes.length>2*1024*1024||imageFormat(bytes)!=='jpg')throw Error('Invalid Workshop cover');
  await fs.writeFile('maps/de_dust2_night.jpg',bytes);
  console.log('de_dust2_night.jpg: official Workshop cover, '+bytes.length+' bytes');
 }catch(e){console.warn('Dust II Night cover unavailable, launcher will show a labeled daylight reference: '+e.message);await fs.rm('maps/de_dust2_night.jpg',{force:true});}
}
async function download(){
 await fs.mkdir('maps',{recursive:true});
 for(const [id,sha,ext] of [...maps,...extraMaps]){
  const url=extraMaps.some(x=>x[0]===id)?extraBase+id+'_png.png':base+id+'.png';
  const r=await fetch(url,{signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error(id+': '+r.status);
  const b=Buffer.from(await r.arrayBuffer());
  verifyImage(id,b,sha,ext);
  await fs.writeFile('maps/'+id+'.'+ext,b);
  console.log(id+'.'+ext+' verified ('+b.length+' bytes)');
 }
 await downloadNightPreview();
}
module.exports={imageFormat,verifyImage,maps,extraMaps,nightPreviewURL};
if(require.main===module)download().catch(e=>{console.error(e);process.exitCode=1;});
