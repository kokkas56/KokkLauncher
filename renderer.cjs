const $=id=>document.getElementById(id);
let busy=false,selectedMap='de_dust2',inventory={known:false,ids:[]},firstMapScan=true;
function siegeSelected(){return $('mapFilter').value==='siege';}
function siegeMap(id){return id==='de_dust2'||id==='de_dust2_night';}
function cards(){return [...document.querySelectorAll('[data-map]')];}
function mapTeamLabel(info){if(!info?.teams)return 'Размер не проверен';const [lo,hi]=info.teams;return lo===hi?'Рек. '+lo+'×'+lo+' · '+(lo*2)+' игр.':'Рек. '+(lo*2)+'–'+(hi*2)+' игроков';}
function decorateMap(b,info){
 if(!info)return;
 b.querySelector('span').textContent=info.name;
 b.dataset.night=info.night?'yes':'no';
 let meta=b.querySelector('.map-meta');if(!meta){meta=document.createElement('small');meta.className='map-meta';b.append(meta);}
 meta.textContent=mapTeamLabel(info);let cap=b.querySelector('.map-capacity');if(!cap){cap=document.createElement('small');cap.className='map-capacity';b.append(cap);}cap.textContent=info.capacity?'До '+info.capacity.total+' по спавнам · CT '+info.capacity.ct+' / T '+info.capacity.t:'Макс. карты: не измерен';let availability=b.querySelector('.map-availability');if(!availability){availability=document.createElement('small');availability.className='map-availability';b.append(availability);}availability.textContent=b.dataset.available==='no'?'Не найден VPK · Workshop':b.dataset.source==='workshop'?(b.dataset.available==='yes'?'Steam Workshop · найдена':'Steam Workshop · загрузка через Steam'):b.dataset.available==='yes'?'Установлена':'Не проверено';
 if(!b.querySelector('img')&&info.preview){const source=cards().find(c=>c.dataset.map===info.preview)?.querySelector('img');if(source){const img=source.cloneNode();img.classList.add('map-preview-reference');b.prepend(img);}}
 let tag=b.querySelector('.map-preview-label');if(!tag){tag=document.createElement('small');tag.className='map-preview-label';b.append(tag);}
 tag.textContent=b.querySelector('.map-preview-reference')?(b.dataset.map==='de_dust2_night'?'Дневное фото · ориентир':'Превью варианта'):b.querySelector('img')?'':'Нет превью';tag.hidden=!tag.textContent;
}
function installNightPreviewFallback(){
 const card=cards().find(b=>b.dataset.map==='de_dust2_night'),img=card?.querySelector('img');
 if(!img)return;
 const fallback=()=>{if(img.classList.contains('map-preview-reference')){img.remove();decorateMap(card,lastStatus.mapInfo?.de_dust2_night);return;}img.classList.add('map-preview-reference');img.src='maps/de_dust2.jpg';const tag=card.querySelector('.map-preview-label');if(tag){tag.hidden=false;tag.textContent='Дневное фото · ориентир';}};
 img.addEventListener('error',fallback);
 if(img.complete&&!img.naturalWidth)fallback();
}
function networkChoices(s){
 const select=$('fenixAdapter'),previous=select.value;
 const vpns=s.radmin||[];
 const active=s.siegeSession?.active;
 select.replaceChildren();
 for(const ip of new Set([...(s.activeVpn?[s.activeVpn]:[]),...vpns]))select.add(new Option('Radmin VPN · '+ip,ip));
 if(s.lanAddresses?.length||!select.length)select.add(new Option('Обычная локальная сеть',''));
 for(const ip of new Set([...(s.activeLan?[s.activeLan]:[]),...(s.lanAddresses||[])]))
  select.add(new Option('LAN · '+ip,ip));
 if(active)select.value=s.activeVpn||s.activeLan||'';
 else if([...select.options].some(o=>o.value===previous)&&(previous||select.dataset.manual))select.value=previous;
 select.disabled=!!active||busy;
}
function startFenix(network,selection){
 const adapter=$('fenixAdapter');
 if(network==='lan'&&adapter.options.length&&(adapter.value||adapter.dataset.manual))
  return window.kokk.quickSiege('fenix',network,selection,adapter.value);
 return window.kokk.quickSiege('fenix',network,selection);
}
function fenixControls(){
 const q=lastStatus.siegeSession||{},card=cards().find(b=>b.dataset.map===selectedMap);
 $('fenixMatch').hidden=siegeSelected();
 $('fenixPlay').disabled=busy||!lastStatus.game||!!q.active||!!changedKeys()||!!keyCapture||!card||card.hidden||card.dataset.available==='no'||siegeSelected();
 $('fenixTitle').textContent='FENIX + стройка · '+(lastStatus.mapInfo?.[selectedMap]?.name||selectedMap);
 const key=lastStatus.siegeKeys?.current?.build;
 const mode=q.active?lastStatus.sessionMode:$('sessionMode').value;
 const shared=['lan','internet'].includes(mode)&&(!q.active||q.fenix);
 $('fenixAdapterBox').hidden=mode!=='lan'||!shared||!(lastStatus.radmin?.length||lastStatus.activeVpn||lastStatus.lanAddresses?.length||lastStatus.activeLan);
 $('fenixTools').hidden=!shared&&!q.fenix&&!q.lastFenix;
 $('fenixRetry').hidden=!q.fenix||!q.active;
 $('fenixRetry').disabled=busy||!q.solo&&!q.ready;
 $('fenixRetry').textContent=q.joined?'Скопировать перезапуск FENIX':'Команда для консоли';
 const ready=!!(shared&&q.active&&q.fenix&&q.joined&&lastStatus.lanReady);
 $('fenixInvite').hidden=!shared;
 $('fenixInvite').disabled=busy||!ready;
 $('inviteState').hidden=!shared;
 $('inviteState').classList.toggle('ready',ready);
 $('inviteState').textContent=ready?(lastStatus.activeVpn?'Нажми, чтобы скопировать приглашение Radmin VPN':mode==='lan'?'Нажми, чтобы скопировать приглашение':'Укажи адрес для приглашения'):q.active?'Ждём твоего входа на карту…':'После входа на карту вернись сюда через Alt+Tab';
 $('fenixReport').hidden=!q.report;
 $('fenixPreset').disabled=!!q.active||busy;
 $('sessionMode').disabled=!!q.fenix||busy;
 $('fenixHint').textContent=q.active&&q.fenix?(quickError||q.message):($('fenixPreset').checked?'Шаблон FENIX':'Твой fenix_kokk.cfg или встроенный FENIX')+' · F6 меню · '+(key?key+' / ':'')+'!build покупки до конца раунда · '+(lastStatus.siegeKeys?.current?.ghost?lastStatus.siegeKeys.current.ghost+' / ':'')+'!ghost полёт на 10 с.'+($('sessionMode').value==='solo'?'':' Порт 27016.'+($('sessionMode').value==='lan'?' Отдельный сервер · выбор моделей при запуске.':''));
}
function updateMap(){
 const siege=siegeSelected();
 if(siege&&!siegeMap(selectedMap))selectedMap='de_dust2';
 $('fenixSettings').hidden=siege;
 const selected=cards().find(b=>b.dataset.map===selectedMap);
 $('selectedName').textContent=selected?.querySelector('span')?.textContent||selectedMap;
 const infoSelected=lastStatus.mapInfo?.[selectedMap];const cap=infoSelected?.capacity;
 $('mapHint').textContent=(selected?.dataset.available==='no'?'Карта не найдена в обычной папке CS2 или Workshop. Открой мастерскую, подпишись и обнови список. ':selected?.dataset.source==='workshop'?(selected.dataset.available==='yes'?'Карта Workshop найдена. ':'Наличие VPK не подтверждено; Steam загрузит карту по ID. '):selectedMap.startsWith('ar_')?'Гонка вооружений: совместимость Kokk/FENIX ещё проверяется. ':'')+(cap?'Найдено спавнов CT '+cap.ct+' / T '+cap.t+'. Оценка до '+cap.total+' участников; не гарантия режима.':'Лимит слотов сервера: 32. Фактическое число спавнов карты ещё не измерено.');
 $('mapWorkshop').disabled=busy||!selected;
 const q=$('mapSearch').value.trim().toLowerCase(),kind=$('mapFilter').value;
 const team=$('mapTeamFilter').value,time=$('mapTimeFilter').value;
 let count=0;
 for(const b of cards()){
  b.setAttribute('aria-pressed',String(b.dataset.map===selectedMap));
  const info=lastStatus.mapInfo?.[b.dataset.map];const teams=info?.teams;const teamMatch=siege||team==='all'||(team==='unknown'?!teams:Boolean(teams&&Number(team)>=teams[0]&&Number(team)<=teams[1]));const timeMatch=time==='all'||(time==='night'?info?.night:!info?.night);
  const match=teamMatch&&timeMatch&&(!q||(b.dataset.map+' '+b.textContent).toLowerCase().includes(q))&&(kind==='all'||(kind==='siege'?siegeMap(b.dataset.map):(info?.mode||b.dataset.map.split('_')[0])===kind))&&(!$('installedOnly').checked||b.dataset.available==='yes');
  b.hidden=!match;if(match)count++;
 }
 $('mapCount').textContent='Показано: '+count+' из '+cards().length+(inventory.known?' · установлено: '+inventory.ids.length:'');
 const visible=cards().filter(b=>!b.hidden);if(visible.length&&!visible.some(b=>b.dataset.map===selectedMap)){selectedMap=visible[0].dataset.map;return updateMap();}
 fenixControls();
 $('play').disabled=busy||!lastStatus.game||!lastStatus.installed||!selected||selected.hidden||selected.dataset.available==='no'||(!siege&&profileDirty);if(siege)$('mapHint').textContent='Зомби-осада · автоматическое лобби · V — команды · N — магазин · MOUSE3 — метка';if(trainingInit)trainingHint();
}
let lastStatus={};
function renderLan(s){
 const select=$('lanAddress'),old=select.value;select.replaceChildren();for(const address of s.activeVpn?[s.activeVpn]:s.activeLan?[s.activeLan]:s.lanAddresses||[]){const o=document.createElement('option');o.value=address;o.textContent=s.activeVpn?'Radmin VPN · '+address:address;select.append(o);}if([...select.options].some(o=>o.value===old))select.value=old;
 const chosen=$('sessionMode').value,active=s.lanReady?s.sessionMode:chosen,online=active==='internet';
 $('lanInvite').hidden=chosen==='solo'&&!s.lanReady;
 $('lanAddressBox').hidden=online;$('internetAddressBox').hidden=!online;
 $('copyLanInvite').disabled=busy||!s.lanReady||!(online?$('internetAddress').value.trim():select.value);
 $('lanState').textContent=s.lanReady?'Вход хоста подтверждён. Сетевую доступность проверь с другом.':'Команда доступна после подтверждения ИИ и режима сессии.';
 $('play').textContent=chosen==='solo'?'▶　 ИГРАТЬ ЛОКАЛЬНО':chosen==='lan'?'▶　 СОЗДАТЬ LAN-ТРЕНИРОВКУ':'▶　 СОЗДАТЬ ПРИВАТНУЮ ИНТЕРНЕТ-СЕССИЮ';
}

function renderMaps(s){
 networkChoices(s);
 lastStatus=s;inventory=s.mapInventory||{known:false,ids:[]};
 for(const id of inventory.ids){if(cards().some(b=>b.dataset.map===id))continue;const b=document.createElement('button');b.type='button';b.className='map-card';b.dataset.map=id;const span=document.createElement('span');span.textContent=id.slice(3).replaceAll('_',' ');b.append(span);$('mapCards').append(b);}
 for(const b of cards()){b.dataset.available=(b.dataset.map==='de_dust2_night'?inventory.workshop?.de_dust2_night==='3447707473':inventory.ids.includes(b.dataset.map))?'yes':b.dataset.map==='de_dust2_night'?'unknown':inventory.known?'no':'unknown';b.dataset.source=b.dataset.map==='de_dust2_night'||inventory.workshop?.[b.dataset.map]?'workshop':'local';decorateMap(b,s.mapInfo?.[b.dataset.map]);}
 $('installedOnly').disabled=!inventory.known;
 if(firstMapScan){$('installedOnly').checked=false;if(inventory.known&&!inventory.ids.includes(selectedMap)&&inventory.ids.length)selectedMap=inventory.ids[0];firstMapScan=false;}
 updateMap();
}
$('mapCards').addEventListener('click',e=>{const b=e.target.closest('[data-map]');if(!b||busy)return;selectedMap=b.dataset.map;updateMap();});
for(const id of ['mapSearch','mapFilter','mapTeamFilter','mapTimeFilter','installedOnly'])$(id).addEventListener('input',updateMap);
const tabs={home:'Тренировка',settings:'Сборка и настройки',ai:'Настройки ИИ',stats:'Статистика',developer:'Разработчик'};
const profilePresets={active:{chat:true,pace:3,banter:true,names:true,retaliation:5,ping:'hold',support:true,sectors:true,adaptive:true,intensity:3},balanced:{chat:true,pace:2,banter:true,names:true,retaliation:4,ping:'hold',support:true,sectors:true,adaptive:true,intensity:2},quiet:{chat:false,pace:1,banter:false,names:true,retaliation:0,ping:'follow',support:true,sectors:true,adaptive:true,intensity:1}};
const profileFields={chat:'aiChat',pace:'aiPace',banter:'aiBanter',names:'aiNames',retaliation:'aiRetaliation',ping:'aiPing',support:'aiSupport',sectors:'aiSectors',adaptive:'aiAdaptive',intensity:'aiIntensity'};
let profileInitialized=false,profileDirty=false;
function writeProfile(p){for(const [k,id] of Object.entries(profileFields)){const e=$(id);if(typeof p[k]==='boolean')e.checked=p[k];else e.value=String(p[k]);}}
function readProfile(){return Object.fromEntries(Object.entries(profileFields).map(([k,id])=>{const e=$(id);return [k,e.type==='checkbox'?e.checked:k==='ping'?e.value:Number(e.value)];}));}
function dirtyProfile(){profileDirty=true;$('profileState').textContent='Есть несохранённые изменения. Сохрани перед запуском.';updateMap();}
function initProfile(s){if(profileInitialized)return;writeProfile(s.aiProfile||profilePresets.active);$('profileEnabled').checked=s.profileEnabled===true;profileInitialized=true;$('profileState').textContent='Профиль загружен.';}
$('aiPreset').onchange=()=>{const p=profilePresets[$('aiPreset').value];if(p){writeProfile(p);$('profileEnabled').checked=true;dirtyProfile();}};
for(const id of Object.values(profileFields))$(id).onchange=()=>{$('aiPreset').value='custom';dirtyProfile();};
$('profileEnabled').onchange=dirtyProfile;
$('saveProfile').onclick=()=>run(async()=>{const r=await window.kokk.saveProfile(readProfile(),$('profileEnabled').checked);profileDirty=false;$('profileState').textContent=r.message;return r;});
let telemetryData={rounds:[],perf:[]},statsReading=false;
const stamp=ts=>new Date(ts).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
function option(select,value,label){const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);}
function tableRow(body,values,team){const tr=document.createElement('tr');if(team)tr.dataset.team=String(team);for(const value of values){const td=document.createElement('td');td.textContent=String(value);tr.append(td);}body.append(tr);}
function showRound(){
 const session=$('statsSession').value,round=Number($('statsRound').value);
 const r=telemetryData.rounds.find(x=>x.session===session&&x.round===round);const body=$('statsPlayers');body.replaceChildren();
 if(r)for(const p of [...r.players].sort((a,b)=>a.team-b.team||b.kills-a.kills||a.slot-b.slot))tableRow(body,[(p.bot?'BOT · ':'')+(p.name||'Без имени')+' · '+(p.team===2?'T':'CT'),p.kills,p.deaths,p.teamkills,p.damage],p.team);
}
function showSession(preferredRound){
 const session=$('statsSession').value,rounds=telemetryData.rounds.filter(x=>x.session===session),sel=$('statsRound');sel.replaceChildren();
 for(const r of rounds)option(sel,String(r.round),'Раунд '+r.round+' · '+(r.winner===2?'T':'CT')+' · '+Math.round(r.durationSec)+' сек.');
 sel.disabled=!rounds.length;if([...sel.options].some(o=>o.value===preferredRound))sel.value=preferredRound;
 $('statsScore').textContent=rounds.length?'Записанные раунды: T '+rounds.filter(x=>x.winner===2).length+' : '+rounds.filter(x=>x.winner===3).length+' CT ('+rounds.length+')':'Нет записанных раундов для этой сессии.';
 showRound();
 const perf=telemetryData.perf.filter(x=>x.session===session),body=$('perfRows');body.replaceChildren();const latest=perf.at(-1);
 $('perfState').textContent=latest?'Последний замер '+stamp(latest.ts)+' · среднее '+latest.avgMs.toFixed(3)+' мс · максимум '+latest.maxMs.toFixed(3)+' мс · потеряно строк с запуска: '+latest.droppedLogs:'Нет замеров для этой сессии.';
 for(const p of perf.slice(-12).reverse())tableRow(body,[stamp(p.ts),p.avgMs.toFixed(3),p.maxMs.toFixed(3),p.samples]);
}
async function refreshStats(){
 if(statsReading)return;statsReading=true;$('refreshStats').disabled=true;
 try{
  const old=$('statsSession').value,oldRound=$('statsRound').value;telemetryData=await window.kokk.telemetry();
  const sessions=new Map();for(const r of [...telemetryData.rounds,...telemetryData.perf].sort((a,b)=>b.ts-a.ts))if(!sessions.has(r.session))sessions.set(r.session,r);
  const sel=$('statsSession');sel.replaceChildren();for(const [id,r] of sessions)option(sel,id,r.map+' · '+stamp(r.ts));
  sel.disabled=!sessions.size;if(sessions.has(old))sel.value=old;
  $('statsState').textContent=!telemetryData.available?'Журнал KokkBridge не найден.':!sessions.size?'Нет записей нового формата. Нужен KokkBridge 1.9.6-telemetry-dev и завершённые раунды.':'Данные локального журнала · '+telemetryData.rounds.length+' раундов'+(telemetryData.truncated?' · более старые записи могут отсутствовать.':'.');
  showSession(sel.value===old?oldRound:undefined);
 }catch(e){telemetryData={rounds:[],perf:[]};$('statsSession').replaceChildren();$('statsSession').disabled=true;showSession();$('statsState').textContent='Ошибка чтения: '+e.message;}
 finally{statsReading=false;$('refreshStats').disabled=false;}
}
$('refreshStats').onclick=refreshStats;$('statsSession').onchange=()=>showSession();$('statsRound').onchange=showRound;
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{for(const [id,name] of Object.entries(tabs)){$(id).hidden=id!==b.dataset.tab;}for(const nav of document.querySelectorAll('[data-tab]'))nav.classList.toggle('active',nav===b);$('heading').textContent=tabs[b.dataset.tab];$('subtitle').hidden=b.dataset.tab!=='home';if(b.dataset.tab==='stats')refreshStats();});
const keyNames={buy:'Закупка оружия',build:'Стройка',orders:'Команды',shop:'Улучшения',revive:'Реанимация',ghost:'Призрак'};
let savedKeys=null,draftKeys=null,keyCapture='',keyInfo=null;
function changedKeys(){return savedKeys&&Object.keys(keyNames).some(id=>draftKeys[id]!==savedKeys[id])}
function drawKeys(){
 if(!keyInfo)return;
 fenixControls();
 const locked=busy||lastStatus.siegeSession?.active;
 for(const [id,title] of Object.entries(keyNames)){
  const button=$('key-'+id);
  button.disabled=!!locked;
  button.textContent=id===keyCapture?'…':draftKeys[id]||'—';
  button.classList.toggle('listening',id===keyCapture);
  button.setAttribute('aria-label',title+' · '+button.textContent);
 }
 $('keySummary').textContent=Object.entries(savedKeys).map(([id,k])=>k?k+' '+({buy:'оружие',build:'стройка',orders:'приказы',shop:'улучшения',revive:'реанимация',ghost:'призрак'})[id]:'').filter(Boolean).join('   ·   ')||'Автоназначение выключено';
 $('joinSubmit').disabled=!!locked||!lastStatus.game||!!keyCapture||!!changedKeys();
 $('keySave').disabled=!!locked||!changedKeys()||!!keyCapture;
 $('keyReset').disabled=$('keyLeave').disabled=!!locked;
 $('keyCancel').disabled=!!locked||!changedKeys()&&!keyCapture;
 $('quickFenix').disabled=busy||!lastStatus.game||!!lastStatus.siegeSession?.active||!!keyCapture||!!changedKeys();
 for(const b of document.querySelectorAll('[data-role]'))b.disabled=busy||!lastStatus.game||!!(lastStatus.siegeSession?.active&&(!lastStatus.siegeSession.joined||lastStatus.siegeSession.fenix))||!!keyCapture||!!changedKeys();
}
function editKeys(s){
 if(!s.siegeKeys)return;
 if(!keyInfo){
  keyInfo=s.siegeKeys;savedKeys={...keyInfo.current};draftKeys={...savedKeys};
 }
 drawKeys();
}
function stopCapture(hint=''){
 keyCapture='';
 $('keysHint').textContent=hint||(changedKeys()?'Сохрани изменения перед запуском.':'Выбери действие и нажми клавишу. Esc отменяет выбор, Backspace снимает назначение.');
 drawKeys();
}
function pickKey(key){
 if(!keyInfo||!keyCapture)return;
 if(key!==''&&!keyInfo.allowed.includes(key)){
  $('keysHint').textContent='Клавиша недоступна. Оставь WASD, E, R и F6 для игры. Можно выбрать другую кнопку или Esc.';return;
 }
 const previous=draftKeys[keyCapture];
 const other=key&&Object.keys(keyNames).find(id=>draftKeys[id]===key&&id!==keyCapture);
 if(other)draftKeys[other]=previous;
 draftKeys[keyCapture]=key;
 stopCapture(other?'Клавиши двух действий поменялись местами. Нажми «Сохранить».':'');
}
for(const [id,name] of Object.entries(keyNames))$('key-'+id).onclick=()=>{
 if(keyCapture===id)return stopCapture();
 keyCapture=id;$('keysHint').textContent=name+' · нажми клавишу или боковую кнопку мыши. Esc отменяет выбор.';drawKeys();
};
window.addEventListener('keydown',e=>{
 if(!keyCapture)return;
 e.preventDefault();e.stopPropagation();
 if(e.repeat)return;
 if(e.code==='Escape')return stopCapture();
 if(e.code==='Backspace')return pickKey('');
 if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return pickKey(null);
 const code=e.code.replace(/^(Key|Digit)/,'');
 pickKey(({Insert:'INS',Delete:'DEL',PageUp:'PGUP',PageDown:'PGDN'})[code]||code.toUpperCase());
},true);
window.addEventListener('mousedown',e=>{
 if(keyCapture&&[1,3,4].includes(e.button)){e.preventDefault();e.stopPropagation();pickKey(({1:'MOUSE3',3:'MOUSE4',4:'MOUSE5'})[e.button])}
},true);
window.addEventListener('blur',()=>{if(keyCapture)stopCapture()});
$('keyPanel').ontoggle=()=>{
 if(!$('keyPanel').open&&keyInfo){draftKeys={...savedKeys};stopCapture()}
};
$('keyCancel').onclick=()=>{draftKeys={...savedKeys};stopCapture()};
$('keyReset').onclick=()=>{draftKeys={...keyInfo.defaults};stopCapture()};
$('keyLeave').onclick=()=>{draftKeys=Object.fromEntries(Object.keys(keyNames).map(k=>[k,'']));stopCapture()};
$('keySave').onclick=()=>run(async()=>{
 try{
  savedKeys=await window.kokk.saveSiegeKeys(draftKeys);
  draftKeys={...savedKeys};stopCapture('Сохранено. Клавиши применятся при следующем запуске «Осады».');
 }catch(e){stopCapture(e.message);throw e}
});

let quickBusy=false,quickError='';
function renderQuick(s){
 const q=s.siegeSession||{};
 for(const b of document.querySelectorAll('[data-role]'))b.disabled=busy||!s.game||(q.active&&!q.joined);
 $('quickMode').disabled=busy||q.active;editKeys(s);
 $('quickCopy').hidden=q.solo?!!q.joined:!q.ready;
 $('quickCopy').textContent=q.fenix&&q.joined?'Перезапуск FENIX':q.solo?'Команда для консоли':'Копировать вход';
 $('quickReport').hidden=!q.report;
 $('quickInvite').hidden=!q.active||!s.lanReady;
 $('quickLog').hidden=!q.log;
 $('quickStop').hidden=!q.active||!!q.solo;
 $('joinReport').hidden=!s.guestReport;
 $('joinReport').disabled=busy||!s.guestReport;
 $('joinSubmit').disabled=busy||!s.game||!!q.active||!!changedKeys()||!!keyCapture;
 $('quickStatus').textContent=quickError||q.message||(!s.game?'Выбери папку CS2 в настройках.':'Стройка — песочница. FENIX + стройка — тренировка в клиенте CS2 с меню на F6.');
 if(q.active)for(const id of ['play','choose','install','supply','ordinary','importPack','repair','rollback','appUpdate'])$(id).disabled=true;
}
function render(s){$('gameStatus').textContent=s.game?'Найдено ✓':'Не найдено';$('folder').textContent=s.game||'CS2 не найдена';$('version').textContent=s.installed||'Не установлена';$('release').textContent=(s.packCheckError?'Ошибка проверки: '+s.packCheckError+'\n':'')+(s.latest?(s.latest===s.installed?'Актуальная версия: ':'Доступно: ')+s.latest+'\n'+(s.notes||''):s.packCheckError?'Статус релиза неизвестен':'Нет опубликованной стабильной сборки');$('appVersion').textContent='Лаунчер '+(s.appVersion||'');$('install').disabled=busy||!s.game||!s.latest;$('play').disabled=busy||!s.game||!s.installed;$('importPack').disabled=busy||!s.game;$('rollback').disabled=busy||!s.installed;$('audit').disabled=busy||!s.installed;$('repair').disabled=busy||!s.installed;$('diagnose').disabled=busy||!s.game;$('publish').disabled=busy||!$('reviewed').checked;initProfile(s);initTraining(s);renderMaps(s);renderLan(s);renderQuick(s);$('trainingDelete').disabled=busy||!$('trainingPreset').value.startsWith('custom:');}
$('quickFenix').onclick=()=>run(async()=>{
 quickError='';quickBusy=true;
 const mode=$('quickMode').value;
 const network=mode==='local'?'solo':mode;
 $('quickStatus').textContent='FENIX · открываю Dust II…';
 try{return await startFenix(network,{map:'de_dust2',settings:$('fenixPreset').checked?readTraining():null})}
 catch(e){quickError=e.message;throw e}
 finally{quickBusy=false}
});
for(const button of document.querySelectorAll('[data-role]'))button.onclick=()=>run(async()=>{
 quickError='';quickBusy=true;
 $('quickStatus').textContent='Готовлю запуск…';
 try{return await window.kokk.quickSiege(button.dataset.role,$('quickMode').value)}
 catch(e){quickError=e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/,'');throw e}
 finally{quickBusy=false}
});
let joinModels=false;
function setJoinModels(enabled){joinModels=enabled;$('joinModels').hidden=!enabled}
$('joinAddress').addEventListener('input',()=>setJoinModels(false));
$('joinAddress').addEventListener('paste',event=>{
 const text=event.clipboardData?.getData('text/plain')?.trim()||'';
 if(!/^password\b/i.test(text)&&!text.includes(';'))return;
 event.preventDefault();
 setJoinModels(false);
 const custom=text.startsWith('echo KOKK_0413; ');
 const match=/^password ([a-f0-9]{32}); connect ((?:\d{1,3}\.){3}\d{1,3}:\d{1,5})$/.exec(custom?text.slice('echo KOKK_0413; '.length):text);
 $('joinPassword').value='';$('joinAddress').value='';
 if(!match){$('quickStatus').textContent='Скопируй приглашение заново через «Вход для друга».';return}
 setJoinModels(custom);
 $('joinAddress').value=match[2];$('joinPassword').value=match[1];
 $('joinSubmit').focus();
});
$('joinSubmit').onclick=()=>run(async()=>{
 quickError='';quickBusy=true;
 $('quickStatus').textContent='Подключаюсь через Steam…';
 try{
  $('joinResult').hidden=true;
  const request=window.kokk.joinServer($('joinAddress').value,$('joinPassword').value,...(joinModels?[$('joinRecord').checked,true]:$('joinRecord').checked?[true]:[]));
  $('joinPassword').value='';
  const result=await request;quickError=result.message;return result;
 }catch(e){quickError=e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/,'');throw e}
 finally{quickBusy=false}
});
$('joinReport').onclick=()=>run(async()=>{
 const r=await window.kokk.guestReport();
 $('joinResult').textContent=r.message;$('joinResult').hidden=false;
 return r;
});
$('quickStop').onclick=()=>run(async()=>{quickError='';$('quickStatus').textContent='Завершаю сервер…';return window.kokk.siegeStop()});
$('quickLog').onclick=()=>run(()=>window.kokk.siegeLog());
$('quickReport').onclick=()=>run(async()=>{const r=await window.kokk.siegeReport();quickError=r.message;return r});
$('quickCopy').onclick=()=>run(async()=>{const r=await window.kokk.siegeConnect();quickError=r.message;return r});
$('quickInvite').onclick=()=>{
 if(lastStatus.sessionMode==='lan'&&lastStatus.lanReady&&$('lanAddress').value){
  return run(async()=>{
   try{
    const reply=await window.kokk.copyLanInvite($('lanAddress').value);
    quickError='Приглашение скопировано. Отправь другу в личные сообщения.';
    return reply;
   }catch(e){quickError=e.message;throw e}
  });
 }
 $('lanInvite').scrollIntoView({block:'center'});$(lastStatus.sessionMode==='internet'?'internetAddress':'lanAddress').focus()};
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll('button'))b.disabled=true;try{const result=await fn();if(result&&result.message)$('log').textContent=result.message;}catch(e){$('log').textContent=e.message;}finally{busy=false;for(const b of document.querySelectorAll('button'))b.disabled=false;try{render(await window.kokk.status());}catch(e){$('log').textContent=e.message;}}}
for(const id of ['choose','check','install','importPack','rollback','audit','repair','diagnose','appUpdate'])$(id).onclick=()=>run(()=>window.kokk[id]());
$('mapWorkshop').onclick=()=>run(()=>window.kokk.openWorkshop(selectedMap));
$('mapRefresh').onclick=()=>run(async()=>({message:'Список карт обновлён.'}));
$('fenixRetry').onclick=$('quickCopy').onclick;
$('fenixInvite').onclick=$('quickInvite').onclick;
$('fenixReport').onclick=$('quickReport').onclick;
$('fenixAdapter').onchange=()=>{$('fenixAdapter').dataset.manual='1'};
window.addEventListener('focus',async()=>{
 if(!busy&&!lastStatus.siegeSession?.active&&lastStatus.game)try{const s=await window.kokk.status();if(!busy&&!lastStatus.siegeSession?.active)render(s)}catch{}
});
$('sessionMode').onchange=()=>{renderLan(lastStatus);fenixControls()};
$('fenixPreset').onchange=fenixControls;
$('fenixPlay').onclick=()=>run(async()=>{
 quickError='';quickBusy=true;
 $('fenixHint').textContent='Готовлю тренировку…';
 try{return await startFenix($('sessionMode').value,{map:selectedMap,settings:$('fenixPreset').checked?readTraining():null})}
 catch(e){quickError=e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/,'');throw e}
 finally{quickBusy=false}
});
$('internetAddress').oninput=()=>renderLan(lastStatus);
const trainFields={ct:'trainCt',t:'trainT',expectedCt:'trainExpectedCt',expectedT:'trainExpectedT',weapons:'trainWeapons',difficulty:'trainDiff',respawn:'trainRespawn',economy:'trainEconomy',vamp:'trainVamp',grenades:'trainGrenades',kit:'trainKit',hostages:'trainHostages',minutes:'trainMinutes',rounds:'trainRounds',ff:'trainFf',takeover:'trainTakeover'};
const trainNumbers=new Set(['ct','t','expectedCt','expectedT','difficulty','minutes','rounds']);
let trainingInit=false,trainingBuiltins={},trainingCustom=[],trainingDefaults={};
function readTraining(){return Object.fromEntries(Object.entries(trainFields).map(([k,id])=>[k,$(id).type==='checkbox'?$(id).checked:trainNumbers.has(k)?Number($(id).value):$(id).value]));}
function writeTraining(p){p={...trainingDefaults,...p};for(const [k,id] of Object.entries(trainFields)){if($(id).type==='checkbox')$(id).checked=p[k]===true;else $(id).value=String(p[k]);}trainingHint();}
function trainingHint(){const p=readTraining(),c=lastStatus.mapInfo?.[selectedMap]?.capacity,ct=p.ct+p.expectedCt,t=p.t+p.expectedT,total=ct+t;const over=c&&(ct>c.ct||t>c.t);const respawn={none:'без возрождения',ct:'возрождение CT',t:'возрождение T',both:'возрождение всех'}[p.respawn]||'возрождение не задано';$('trainingSummary').textContent=$('trainingEnabled').checked?'Боты CT '+p.ct+' / T '+p.t+' · уровень '+p.difficulty+' · '+respawn+' · '+total+'/32 мест'+(total>32||p.ct+p.t>28?' · превышен лимит':over?' · проверь спавны':''):'Шаблон отключён · обычный запуск FENIX';$('trainingHint').textContent='План: CT '+ct+' · T '+t+' · всего '+total+' / 32 · свободных слотов '+Math.max(0,32-total)+'. Ботов '+(p.ct+p.t)+' / 28.'+(total>32||p.ct+p.t>28?' Уменьши состав.':'')+(over?' Внимание: состав превышает число замеренных спавнов на одной из сторон.':'');}
function saveTrainingLocal(){try{localStorage.setItem('kokk.training.v1',JSON.stringify({custom:trainingCustom,settings:readTraining(),enabled:$('trainingEnabled').checked,wheels:$('trainingWheels').value,selected:$('trainingPreset').value}));}catch(e){$('trainingHint').textContent='Не удалось сохранить шаблон локально: '+e.message;}}
function renderTrainingOptions(selected){const sel=$('trainingPreset');sel.replaceChildren();const add=(v,name)=>{const o=document.createElement('option');o.value=v;o.textContent=name;sel.append(o);};for(const [id,p] of Object.entries(trainingBuiltins))add(id,p.name);for(const p of trainingCustom)add('custom:'+p.id,p.name);add('edited','Текущие настройки');sel.value=[...sel.options].some(o=>o.value===selected)?selected:'edited';$('trainingDelete').disabled=!sel.value.startsWith('custom:');}
function initTraining(s){if(trainingInit||!s.trainingPresets)return;trainingInit=true;trainingBuiltins=s.trainingPresets;trainingDefaults=s.trainingDefaults||{};let saved;try{saved=JSON.parse(localStorage.getItem('kokk.training.v1'));}catch{}if(Array.isArray(saved?.custom))trainingCustom=saved.custom.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&x.settings&&typeof x.settings==='object').slice(0,30);renderTrainingOptions(saved?.selected||'army');writeTraining(saved?.settings||trainingBuiltins.army.settings);$('trainingEnabled').checked=saved?.enabled!==false;$('trainingWheels').value=['kokk','unchanged','standard'].includes(saved?.wheels)?saved.wheels:'kokk';trainingHint();}
$('trainingPreset').onchange=()=>{const v=$('trainingPreset').value,p=trainingBuiltins[v]?.settings||trainingCustom.find(x=>'custom:'+x.id===v)?.settings;if(p)writeTraining(p);$('trainingDelete').disabled=!v.startsWith('custom:');saveTrainingLocal();};
for(const id of Object.values(trainFields))$(id).onchange=()=>{renderTrainingOptions('edited');trainingHint();saveTrainingLocal();};
$('trainingEnabled').onchange=()=>{trainingHint();saveTrainingLocal();};
$('trainingWheels').onchange=saveTrainingLocal;
$('trainingSwap').onclick=()=>run(async()=>{const p=await window.kokk.trainingReverse(readTraining());writeTraining(p);renderTrainingOptions('edited');saveTrainingLocal();return {message:'Стороны шаблона поменяны.'};});
$('trainingSave').onclick=()=>run(async()=>{const name=$('trainingName').value.trim();if(!name)throw Error('Введи название шаблона.');if(trainingCustom.length>=30)throw Error('Максимум 30 своих шаблонов.');const p=readTraining();await window.kokk.trainingReverse(p);const id=String(Date.now())+'-'+Math.random().toString(36).slice(2,8);trainingCustom.push({id,name,settings:p});renderTrainingOptions('custom:'+id);saveTrainingLocal();return {message:'Шаблон сохранён.'};});
$('trainingDelete').onclick=()=>run(async()=>{const id=$('trainingPreset').value;if(!id.startsWith('custom:'))return {message:'Выбери свой шаблон.'};trainingCustom=trainingCustom.filter(p=>'custom:'+p.id!==id);renderTrainingOptions('edited');saveTrainingLocal();return {message:'Шаблон удалён.'};});
$('ordinary').onclick=()=>run(()=>window.kokk.ordinary());
$('supply').onclick=()=>run(()=>window.kokk.supply());
$('siegeMode').onclick=()=>{$('mapFilter').value='siege';$('mapSearch').value='';$('mapTeamFilter').value='all';$('mapTimeFilter').value='all';updateMap()};
$('play').onclick=()=>run(()=>window.kokk.play(selectedMap,$('sessionMode').value,!siegeSelected()&&$('trainingEnabled').checked?readTraining():null,$('trainingWheels').value,siegeSelected()));
$('copyLanInvite').onclick=()=>run(()=>window.kokk.copyLanInvite(lastStatus.sessionMode==='internet'?$('internetAddress').value:$('lanAddress').value));
$('inspectRelease').onclick=()=>run(()=>window.kokk.inspectRelease($('releaseVersion').value));
$('draft').onclick=()=>run(()=>window.kokk.draft($('releaseVersion').value,$('releaseNotes').value));
$('publish').onclick=()=>run(()=>window.kokk.publish($('releaseVersion').value,$('reviewed').checked));
$('reviewed').onchange=()=>{$('publish').disabled=busy||!$('reviewed').checked;};
installNightPreviewFallback();
window.kokk.onProgress(m=>{if(quickBusy||lastStatus.siegeSession?.fenix)$('fenixHint').textContent=m;if(quickBusy||lastStatus.siegeSession?.active){quickError='';$('quickStatus').textContent=m;}$('log').textContent=m;if(m.startsWith('ИИ:'))$('aiStatus').textContent=m;});
window.kokk.onPackStatus(async()=>{if(!busy)try{render(await window.kokk.status());}catch(e){$('log').textContent=e.message;}});
run(async()=>({message:'Выбери Steam или тренировку с плагинами.'})).then(()=>window.kokk.check().then(async()=>{if(!busy)render(await window.kokk.status())}).catch(()=>{}));