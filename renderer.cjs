const $=id=>document.getElementById(id);
let busy=false,selectedMap='de_dust2';
for(const b of document.querySelectorAll('[data-map]'))b.onclick=()=>{if(busy)return;selectedMap=b.dataset.map;for(const item of document.querySelectorAll('[data-map]'))item.setAttribute('aria-pressed',String(item===b));};
const tabs={home:'Тренировка',settings:'Сборка и настройки',developer:'Разработчик'};
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{for(const [id,name] of Object.entries(tabs)){$(id).hidden=id!==b.dataset.tab;}for(const nav of document.querySelectorAll('[data-tab]'))nav.classList.toggle('active',nav===b);$('heading').textContent=tabs[b.dataset.tab];$('subtitle').hidden=b.dataset.tab!=='home';});
function render(s){$('gameStatus').textContent=s.game?'Найдено ✓':'Не найдено';$('folder').textContent=s.game||'CS2 не найдена';$('version').textContent=s.installed||'Не установлена';$('release').textContent=s.latest?'Доступно: '+s.latest+'\n'+(s.notes||''):'Нет опубликованной сборки';$('appVersion').textContent='Лаунчер '+(s.appVersion||'');$('install').disabled=busy||!s.game||!s.latest;$('play').disabled=busy||!s.game||!s.installed;$('importPack').disabled=busy||!s.game;$('rollback').disabled=busy||!s.installed;$('publish').disabled=busy||!$('reviewed').checked;}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll('button'))b.disabled=true;try{const result=await fn();if(result&&result.message)$('log').textContent=result.message;}catch(e){$('log').textContent=e.message;}finally{busy=false;for(const b of document.querySelectorAll('button'))b.disabled=false;try{render(await window.kokk.status());}catch(e){$('log').textContent=e.message;}}}
for(const id of ['choose','check','install','importPack','rollback','appUpdate'])$(id).onclick=()=>run(()=>window.kokk[id]());
$('play').onclick=()=>run(()=>window.kokk.play(selectedMap));
$('draft').onclick=()=>run(()=>window.kokk.draft($('releaseVersion').value,$('releaseNotes').value));
$('publish').onclick=()=>run(()=>window.kokk.publish($('releaseVersion').value,$('reviewed').checked));
$('reviewed').onchange=()=>{$('publish').disabled=busy||!$('reviewed').checked;};
window.kokk.onProgress(m=>{$('log').textContent=m;if(m.startsWith('ИИ:'))$('aiStatus').textContent=m;});
run(()=>window.kokk.check());