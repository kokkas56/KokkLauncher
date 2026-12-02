const $=id=>document.getElementById(id);
let busy=false;
function render(s){$('folder').textContent=s.game||'CS2 не найдена';$('version').textContent='Установлено: '+(s.installed||'нет');$('release').textContent=s.latest?'Доступно: '+s.latest+'\n'+(s.notes||''):'Нет опубликованной сборки';$('install').disabled=busy||!s.game||!s.latest;$('play').disabled=busy||!s.game||!s.installed;}
async function run(fn){if(busy)return;busy=true;for(const b of document.querySelectorAll('button'))b.disabled=true;try{const result=await fn();if(result&&result.message)$('log').textContent=result.message;}catch(e){$('log').textContent=e.message;}finally{busy=false;for(const b of document.querySelectorAll('button'))b.disabled=false;try{render(await window.kokk.status());}catch(e){$('log').textContent=e.message;}}}
for(const id of ['choose','check','install','importPack','rollback','play','appUpdate'])$(id).onclick=()=>run(()=>window.kokk[id]());
window.kokk.onProgress(m=>$('log').textContent=m);
run(()=>window.kokk.check());
