const crypto=require('node:crypto');
const net=require('node:net');
function mode(v){if(v===undefined||v===false||v==='solo')return 'solo';if(v===true||v==='lan')return 'lan';if(v==='internet')return 'internet';throw Error('Некорректный режим тренировки');}
function password(){return crypto.randomBytes(16).toString('hex');}
function internetMarker(pass,now=Math.floor(Date.now()/1000)){
 if(typeof pass!=='string'||!/^[0-9a-f]{32}$/.test(pass)||!Number.isSafeInteger(now)||now<0)throw Error('Некорректный пароль сессии');
 return 'private-internet-v1 '+(now+12*60*60)+' '+crypto.createHash('sha256').update(pass).digest('hex');
}
function endpoint(address,port=27015){
 if(typeof address!=='string'||!Number.isInteger(port)||port<1024||port>65535)throw Error('Некорректный адрес или порт');
 const ip=address.trim();
 // Numeric IPv4 only in this preview. No shell or console injection.
 if(net.isIP(ip)!==4||ip==='0.0.0.0'||ip==='255.255.255.255'||Number(ip.split('.')[0])>=224)throw Error('Укажи IPv4-адрес сервера без порта');
 return ip+':'+port;
}
function invite(address,pass,port=27015){
 if(typeof pass!=='string'||!/^[a-f0-9]{32}$/.test(pass))throw Error('Некорректный пароль сессии');
 return 'password '+pass+'; connect '+endpoint(address,port);
}
function readyMode(line,value){
 const m=mode(value);
 const lan=/\blan=True\b/.test(line),local=/\bhumans=1\b/.test(line)&&/\bnonlocal=0\b/.test(line);
 const privateLan=/\bprivateLan=True\b/.test(line),internet=/\bprivateInternet=True\b/.test(line),humans=/\bhumans=[1-9][0-9]*\b/.test(line);
 if(m==='internet')return /\blan=False\b/.test(line)&&!privateLan&&internet&&humans;
 if(m==='lan')return lan&&privateLan&&!internet&&humans;
 return lan&&local&&!privateLan&&!internet;
}
module.exports={mode,password,internetMarker,endpoint,invite,readyMode};

// A 26.x address by itself is not evidence that the Radmin adapter is active.
function isRadminIP(ip){return net.isIP(ip)===4&&ip.startsWith('26.')}
function adapters(interfaces,verified=[]){
 const local=new Set(),vpn=new Set();
 for(const [name,entries] of Object.entries(interfaces))for(const item of entries||[]){
  if(!item||item.internal||item.family!=='IPv4'||net.isIP(item.address)!==4)continue;
  const ip=item.address;
  if(isRadminIP(ip)&&(/\bRadmin[ -]*VPN\b/i.test(name)||verified.includes(ip)))vpn.add(ip);
  if(/^10\.|^192\.168\.|^172\.(1[6-9]|2[0-9]|3[01])\./.test(ip))local.add(ip);
 }
 return {local:[...local].sort(),vpn:[...vpn].sort()};
}
function radminMarker(password,ip){
 if(!isRadminIP(ip))throw Error('Проверь адрес Radmin VPN');
 return internetMarker(password).replace('private-internet-v1','private-radmin-v1')+' '+ip;
}
module.exports.adapters=adapters;
module.exports.isRadminIP=isRadminIP;
module.exports.radminMarker=radminMarker;
