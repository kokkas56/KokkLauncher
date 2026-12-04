const $=id=>document.getElementById(id);
let busy=false,selectedMap='de_dust2',inventory={known:false,ids:[]},firstMapScan=true;
function cards(){return [...document.querySelectorAll('[data-map]')];}
function updateMap(){
 const selected=cards().find(b=>b.dataset.map===selectedMap);
 $('selectedName').textContent=selected?.querySelector('span')?.textContent||selectedMap;
 $('mapHint').textContent=selected?.dataset.available==='no'?'Карта не найдена в локальных файлах CS2. Установи её или выбери другую.':selectedMap==='workshop_3447707473'?'Steam Workshop · ночная Dust II':selectedMap.startsWith('ar_')?'Гонка вооружений: совместимость всех функций Kokk/FENIX ещё проверяется.':inventory.known?'':'Наличие карт проверяется игрой.';
 const q=$('mapSearch').value.trim().toLowerCase(),kind=$('mapFilter').value;
 let count=0;
 for(const b of cards()){
  b.setAttribute('aria-pressed',String(b.dataset.map===selectedMap));
  const match=(!q||(b.dataset.map+' '+b.textContent).toLowerCase().includes(q))&&(kind==='all'||b.dataset.map.startsWith(kind+'_')||(kind==='de'&&b.dataset.map==='workshop_3447707473'))&&(!$('installedOnly').checked||b.dataset.available==='yes');
  b.hidden=!match;if(match)count++;
 }
 $('mapCount').textContent='Показано: '+count+' из '+cards().length+(inventory.known?' · установлено: '+inventory.ids.length:'');
 $('play').disabled=busy||!lastStatus.game||!lastStatus.installed||selected?.dataset.available==='no';
}
let lastStatus={};
function renderMaps(s){
 lastStatus=s;inventory=s.mapInventory||{known:false,ids:[]};
 for(const id of inventory.ids){if(cards().some(b=>b.dataset.map===id))continue;const b=document.createElement('button');b.type='button';b.className='map-card';b.dataset.map=id;const span=document.createElement('span');span.textContent=inventory.workshopMaps?.[id]?.name||id.slice(3).replaceAll('_',' ');b.append(span);$('mapCards').append(b);}
 for(const b of cards())b.dataset.available=inventory.ids.includes(b.dataset.map)?'yes':inventory.known?'no':'unknown';
 $('installedOnly').disabled=!inventory.known;
 if(firstMapScan){$('installedOnly').checked=inventory.known;firstMapScan=false;}
 if(inventory.known&&!inventory.ids.includes(selectedMap)&&inventory.ids.length)selectedMap=inventory.ids[0];
 updateMap();
}
$('mapCards').addEventListener('click',e=>{const b=e.target.closest('[data-map]');if(!b||busy)return;selectedMap=b.dataset.map;updateMap();});
for(const id of ['mapSearch','mapFilter','installedOnly'])$(id).addEventListener('input',updateMap);
const tabs={home:'Тренировка',settings:'Сборка и настройки',developer:'Разработчик'};
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{for(const [id,name] of Object.entries(tabs)){$(id).hidden=id!==b.dataset.tab;}for(const nav of document.querySelectorAll('[data-tab]'))nav.classList.toggle('active',nav===b);$('heading').textContent=tabs[b.dataset.tab];$('subtitle').hidden=b.dataset.tab!=='home';});
function render(s){$('gameStatus').textContent=s.game?'Найдено ✓':'Не найдено';$('folder').textContent=s.game||'CS2 не найдена';$('version').textContent=s.installed||'Не установлена';$('release').textContent=s.latest?'Доступно: '+s.latest+'\n'+(s.notes||''):'Нет опубликованной сборки';$('appVersion').textContent='Лаунчер '+(s.appVersion||'');$('install').disabled=busy||!s.game||!s.latest;$('play').disabled=busy||!s.game||!s.installed;$('importPack').disabled=busy||!s.game;$('rollback').disabled=busy||!s.installed;$('publish').disabled=busy||!$('reviewed').checked;renderMaps(s);}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll('button'))b.disabled=true;try{const result=await fn();if(result&&result.message)$('log').textContent=result.message;}catch(e){$('log').textContent=e.message;}finally{busy=false;for(const b of document.querySelectorAll('button'))b.disabled=false;try{render(await window.kokk.status());}catch(e){$('log').textContent=e.message;}}}
for(const id of ['choose','check','install','importPack','rollback','appUpdate'])$(id).onclick=()=>run(()=>window.kokk[id]());
$('play').onclick=()=>run(()=>window.kokk.play(selectedMap));
$('draft').onclick=()=>run(()=>window.kokk.draft($('releaseVersion').value,$('releaseNotes').value));
$('publish').onclick=()=>run(()=>window.kokk.publish($('releaseVersion').value,$('reviewed').checked));
$('reviewed').onchange=()=>{$('publish').disabled=busy||!$('reviewed').checked;};
window.kokk.onProgress(m=>{$('log').textContent=m;if(m.startsWith('ИИ:'))$('aiStatus').textContent=m;});
run(()=>window.kokk.check());