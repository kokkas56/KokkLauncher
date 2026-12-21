'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),dgram=require('node:dgram'),crypto=require('node:crypto');
const sessions=require('./private-session.cjs');
const messages={
 lan_reject:'Сервер отклонил вход по правилу LAN. Проверьте, что оба ПК в одной частной подсети.',
 lobby_reject:'CS2 отклонила вход из-за лобби или брони места.',
 password_error:'CS2 не приняла пароль. Запроси новое приглашение хоста.',
 server_full:'На сервере нет свободных мест.',
 join_timeout:'Время ожидания подключения истекло.',
 map_mismatch:'Карта отсутствует или отличается от карты хоста.',
 client_mismatch:'CS2 отклонила файлы клиента.',
 steam_required:'Сервер требует подключение к Steam.',
 version_error:'Версии игры у клиента и сервера различаются.',
 no_console:'Запись консоли выключена. Доступна только проверка сети.',
 no_marker:'CS2 не записала отметку запуска. Проверь строку NETWORK_DISCONNECT в консоли.',
 no_reason:'Команда входа выполнена. В журнале нет известной причины отказа.'
};
const numeric={133:'lan_reject',134:'password_error',135:'server_full',129:'lobby_reject',136:'lobby_reject',49:'password_error',72:'join_timeout',66:'steam_required'};
const patterns=[
 ['lan_reject',/NETWORK_DISCONNECT_REJECT_LANRESTRICT\b|GameUI_ServerRejectLANRestrict\b|LAN servers are restricted to local clients|только по локальной сети/i],
 ['lobby_reject',/NETWORK_DISCONNECT_(?:REJECT_NOLOBBY|DIRECT_CONNECT_RESERVATION|REJECT_INVALIDRESERVATION)\b/i],
 ['password_error',/NETWORK_DISCONNECT_(?:REJECT_BADPASSWORD|BAD_SERVER_PASSWORD)\b|bad password|incorrect password/i],
 ['server_full',/NETWORK_DISCONNECT_REJECT_SERVERFULL\b|server is full\b/i],
 ['join_timeout',/NETWORK_DISCONNECT_(?:CONNECT_REQUEST_TIMEDOUT|TIMEDOUT|REMOTE_TIMEOUT_CONNECTING)\b/i],
 ['map_mismatch',/NETWORK_DISCONNECT_CLIENT_(?:NO_MAP|DIFFERENT_MAP|UNABLE_TO_CRC_MAP)\b/i],
 ['client_mismatch',/NETWORK_DISCONNECT_(?:PURESERVER_MISMATCH|PURESERVER_CLIENTEXTRA|CLIENT_CONSISTENCY_FAIL)\b/i],
 ['steam_required',/NETWORK_DISCONNECT_SERVER_REQUIRES_STEAM\b/i],
 ['version_error',/NETWORK_DISCONNECT_REJECT_(?:CLIENT_OLD|SERVER_OLD|SERVER_NEW|CLIENT_NEW)\b/i]
];
function reason(line){
 const n=/\bDisconnect reason\s*[:=]\s*(\d{1,3})\b/i.exec(line);
 return (n&&numeric[n[1]])||patterns.find(([,re])=>re.test(line))?.[0];
}
function routeType(host,source,interfaces){
 if(!source)return 'route_unknown';
 if(host===source&&!host.startsWith('127.'))return 'own_address';
 const {local,vpn}=sessions.adapters(interfaces);
 if(sessions.isRadminIP(host)){
  if(!sessions.isRadminIP(source))return 'route_not_radmin';
  return vpn.includes(source)?'radmin_route':'route_26';
 }
 if(local.includes(source)&&host.split('.').slice(0,3).join('.')===source.split('.').slice(0,3).join('.'))return 'lan_same_24';
 return local.includes(source)?'lan_other_24':'other_route';
}
// Ask Windows which source address it would select. No datagrams are sent.
function route(host,port){
 return new Promise(resolve=>{
  const sock=dgram.createSocket('udp4');
  const end=ip=>{clearTimeout(timer);try{sock.close()}catch{}resolve(ip)};
  const timer=setTimeout(()=>end(null),1500);
  sock.once('error',()=>end(null));
  try{sock.connect(port,host,()=>{try{end(sock.address().address)}catch{end(null)}})}catch{end(null)}
 });
}
async function guestReport(game,target,enabled,interfaces,version){
 const [host,p]=target.trim().split(':');
 const network=routeType(host,await route(host,Number(p||27015)),interfaces);
 const marker='KOKK_JOIN_'+crypto.randomBytes(12).toString('hex');
 const started=new Date().toISOString();
 const file=path.join(game,'console.log');
 async function outcome(){
  if(!enabled)return 'no_console';
  let f;
  try{
   if(!(await fs.lstat(file)).isFile())return 'no_marker';
   f=await fs.open(file,'r');
   const {size}=await f.stat(),buf=Buffer.alloc(Math.min(size,4*1024*1024));
   const {bytesRead}=await f.read(buf,0,buf.length,size-buf.length);
   const data=buf.toString('utf8',0,bytesRead),at=data.lastIndexOf(marker);
   if(at===-1)return 'no_marker';
   const lines=data.slice(at+marker.length).split('\n');
   for(let i=lines.length-1;i>=0;i--){
    const found=reason(lines[i].slice(0,4096));
    if(found)return found;
   }
   return 'no_reason';
  }catch{return 'no_marker'}finally{await f?.close().catch(()=>{})}
 }
 return {prefix:enabled?'echo '+marker+'\r\n':'',async collect(){
  const issue=await outcome();
  const hint=network==='own_address'?'В приглашении адрес этого ПК. ':network==='route_not_radmin'?'Windows выбрала маршрут вне сети 26.x. ':'';
  const message=hint+messages[issue];
  return {message,text:['KokkLauncher '+version+' | '+started,'guest / '+network+' / '+issue,message].join('\r\n')};
 }};
}
module.exports={guestReport,reason,routeType,messages};
