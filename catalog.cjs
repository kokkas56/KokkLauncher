'use strict';
const cards=[
 ['wood','Деревянная стена',1000,500,'Цельная секция · наведи на край для стыка'],
 ['metal','Стальная стена',3000,1200,'Защита от прострела'],
 ['narrow','Узкая стена',550,280,'Половина ширины · для узких промежутков'],
 ['low','Низкая стена',550,280,'Половина высоты · укрытие для стрельбы'],
 ['embrasure','Бойница',1800,900,'Огонь через окно'],
 ['door','Дверной проём',850,400,'Открытый проход'],
 ['closed','Стена с дверью',1100,650,'Нажми E рядом, чтобы открыть или закрыть'],
 ['deck','Перекрытие',850,400,'Наведи на стену для второго этажа или на край настила для продолжения'],
 ['stairs','Ступени',900,600,'Восемь ступеней · стрелка показывает подъём'],
 ['ladder','Лестница',400,200,'W / S · стоп без клавиш · пробел оттолкнуться'],
 ['stakes','Колья',400,400,'Наносят урон на остриях'],
 ['sandbags','Мешки с песком',800,300,'Низкое укрытие'],
 ['ammo','Ящик патронов',350,800,'E · до 30 патронов за раз, всего 120'],
 ['light','Сигнальный маяк',250,300,'Направление света показано стрелкой'],
 ['mine','Мина',1,600,'Взводится за 1,5 с · подрыв от врага рядом или выстрела'],
 ['turret','Турель',450,2000,'Сектор 90° · очередь из четырёх пуль · точнее вблизи'],
 ['mortar','Миномёт',380,2400,'Сектор 120° · автоогонь по дальним целям · нужна свободная дуга'],
 ['dismantle','Разобрать',0,0,'Без опоры верхние секции обрушатся']
];
const query=new URLSearchParams(location.search);
const cash=Number(query.get('cash')),left=Number(query.get('left')),practice=cash===-1;
const $=s=>document.querySelector(s);
const variant=query.get('models');
if(variant==='shared')$('#fine').textContent='Shift+R / Ctrl+R';
if(query.has('fenix'))$('header small').textContent='FENIX  /  '+query.get('fenix').toUpperCase();
$('#message').textContent=({custom:'Модели построек',missing:'Стандартные · нет компилятора',shared:'Стандартные · сеть',failed:'Стандартные · ошибка сборки'})[variant]||'';
$('#free').textContent='Свободно мест · '+left;
$('#cash').textContent=practice?'Практика':'$'+cash;
let busy=false;
async function pick(kind){
 if(busy)return;busy=true;
 try{if(await window.catalog.pick(query.get('id'),kind))return}catch{}
 busy=false;$('#message').textContent='Повтори выбор';
}
function draw(canvas,type){
 canvas.width=440;canvas.height=260;
 const c=canvas.getContext('2d');c.scale(2,2);
 c.lineJoin='round';c.lineCap='round';
 function poly(fill,...points){
  c.beginPath();for(const [x,y] of points)c.lineTo(x,y);c.closePath();
  c.fillStyle=fill;c.fill();c.strokeStyle='#10171caa';c.lineWidth=.85;c.stroke();
 }
 function line(color,w,x,y,u,v){c.beginPath();c.strokeStyle=color;c.lineWidth=w;c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
 function oval(x,y,rx,ry,col){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=col;c.fill()}
 function plate(x,y,w,h,d,[face,top,side]){
  poly(face,[x,y],[x+w,y],[x+w,y+h],[x,y+h]);
  poly(side,[x+w,y],[x+w+d,y-d*.64],[x+w+d,y+h-d*.64],[x+w,y+h]);
  poly(top,[x,y],[x+d,y-d*.64],[x+w+d,y-d*.64],[x+w,y]);
 }
 const wood=['#b17643','#e6af70','#654530'],steel=['#8395a0','#d3dce0','#455465'],iron=['#47535b','#8c9ca3','#242e35'],olive=['#71784b','#acaf79','#43492d'],gold=['#dda944','#ffdb71','#955423'];
 function bolt(x,y){oval(x,y,1.9,1.9,'#243038');oval(x-.4,y-.6,1.2,1.1,'#c7c9bd')}
 oval(112,111,73,9,'#11191e80');
 if(type==='turret'||type==='mortar'){
  plate(48,85,101,21,24,iron);plate(54,73,90,12,22,olive);
  for(const x of [55,88,121,142])bolt(x,95);
  if(type==='turret'){
   plate(88,56,30,17,14,steel);plate(64,29,71,29,18,olive);
   plate(69,34,26,18,4,iron);plate(75,38,10,7,3,gold);
   plate(110,40,67,9,7,iron);plate(167,37,16,15,7,steel);
   for(let x=112;x<136;x+=6)line('#111a20',2,x,34,x,39);
  }else{
   line('#24333a',8,135,78,123,40);line('#d0dbe0',2,134,78,122,40);
   c.save();c.translate(88,73);c.rotate(.56);
   plate(-11,-68,22,76,6,iron);plate(-14,-72,28,12,6,steel);plate(-13,-28,26,9,6,gold);c.restore();
  }
 }else if(type!=='dismantle'){
  const img=new Image();
  img.onload=()=>{c.clearRect(0,0,220,130);oval(110,115,type==='stakes'?84:56,7,'#11191e80');c.drawImage(img,0,0,220,130)};
  img.src='fort-kit/'+type+'.png';
 }else{
  c.translate(110,64);c.rotate(.7);plate(-6,-34,13,88,4,wood);plate(-35,-43,67,24,7,steel);plate(-32,-42,10,24,3,iron);plate(21,-42,10,24,3,iron);plate(-7,21,15,34,3,iron);
 }
}
const numKeys='1234567890';
const hint=$('#tip'),neutral='Край стены — стык · верх — второй ряд';
hint.textContent=neutral;
for(const [i,[kind,label,hp,price,help]] of cards.entries()){
 const b=document.createElement('button');b.className='card';b.disabled=!!hp&&(left<=0||!practice&&cash<price);
 b.title=help;b.onmouseenter=b.onfocus=()=>hint.textContent=help;
 b.onmouseleave=b.onblur=()=>hint.textContent=neutral;
 b.innerHTML=(i<10?'<span class="num">'+numKeys[i]+'</span>':'')+'<canvas aria-hidden="true"></canvas><div class="info">'+label+'<div class="meta">'+(hp?kind==='mine'?'Реагирует на врага':hp+' HP':'Свою постройку в прицеле')+'<em>'+(!practice&&hp?'$'+price:'')+'</em></div></div>';
 draw(b.querySelector('canvas'),kind);b.onclick=()=>pick(kind);$('main').append(b);
}
$('#close').onclick=()=>pick('cancel');
window.addEventListener('keydown',e=>{if(!e.repeat){if(e.key==='Escape')pick('cancel');if(/^[0-9]$/.test(e.key))$('main').children[numKeys.indexOf(e.key)].click()}});
window.addEventListener('contextmenu',e=>{e.preventDefault();pick('cancel')});
