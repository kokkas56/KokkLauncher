'use strict';
const cards=[
 ['wood','Деревянная стена',350,250],
 ['metal','Стальная стена',1000,600],
 ['stakes','Колья',200,200],
 ['sandbags','Мешки с песком',500,150],
 ['embrasure','Бойница',600,450],
 ['ammo','Ящик патронов',200,400],
 ['light','Сигнальный маяк',100,150],
 ['dismantle','Разобрать',0,0]
];
const query=new URLSearchParams(location.search);
const cash=Number(query.get('cash')),left=Number(query.get('left')),practice=cash===-1;
const $=s=>document.querySelector(s);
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
 if(type==='wood'||type==='metal'||type==='embrasure'){
  c.transform(1,.083,0,1,0,-9);
  if(type==='wood'){
   for(let i=0;i<7;i++){
    const y=24+i*12;plate(52,y,110,11.8,9,i%2?wood:['#c5894f','#e9b579','#764935']);
    for(let j=0;j<3;j++){const x=54+(i*29+j*41)%73;line('#75442599',.8,x,y+2+j*3,x+12+(i+j)%12,y+2.6+j*3)}
   }
   for(const x of [55,148]){plate(x,24,10,86,3,wood);for(const y of [29,65,105])bolt(x+5,y)}
   for(const [x,u] of [[68,144],[144,68]]){line('#56341e',10,x,104,u,30);line('#d8a066',8,x,103,u,29);bolt(x,103);bolt(u,29)}
  }else{
   if(type==='metal'){
    for(let i=0;i<12;i++)plate(51+9*i,25,9,83,4,i%2?steel:['#627481','#acbdc5','#415160']);
   }else{
    plate(49,60,114,48,13,iron);plate(49,21,114,18,13,steel);
    for(const x of [49,132])plate(x,39,31,21,13,iron);
    for(let j=0;j<3;j++)plate(48,63+j*15,115,13,3,steel);
   }
   for(const x of [52,150]){plate(x,23,10,87,4,iron);for(const y of [28,62,104])bolt(x+5,y)}
   for(const y of [26,98]){plate(53,y,106,7,3,steel);for(const x of [57,103,154])bolt(x,y+3)}
  }
 }else if(type==='stakes'){
  plate(43,95,119,10,25,wood);
  for(let i=0;i<7;i++){
   const x=51+i*17,y=91+i%2*9;
   poly('#b8804a',[x,y],[x-8,y-48],[x-4,y-70],[x+5,y-48],[x+10,y]);
   poly('#ffe1ac',[x-8,y-48],[x-4,y-70],[x+5,y-48],[x-1,y-43]);
   line('#734a2c',2,x+3,y-45,x+7,y-1);
  }
  plate(41,98,124,10,4,wood);
 }else if(type==='sandbags'){
  for(let i=0;i<4;i++)for(let j=0;j<(i%2?3:2);j++){
   const x=(i%2?44:65)+j*43,y=44+i*16;c.save();c.translate(x,y);c.rotate(.06*((i+j)%3-1));
   c.beginPath();c.roundRect(0,0,46,22,9);c.fillStyle=(j+i)%2?'#b99f70':'#c3ab80';c.fill();c.strokeStyle='#544d3d';c.stroke();
   line('#e0c897',2,6,4,38,4);line('#8a754f',2,4,16,40,16);
   for(const u of [6,37])line('#65563b',1,u,10,u+3,18);c.restore();
  }
 }else if(type==='ammo'){
  c.transform(1,.095,0,1,0,-10);plate(48,53,92,55,33,olive);
  plate(46,45,97,13,33,olive);plate(82,31,33,6,6,iron);
  for(let x of [54,123]){plate(x,46,9,62,3,iron);plate(x-1,54,11,11,2,steel)}
  for(let x of [80,91,102]){plate(x,75,6,16,1,gold);poly('#e7c479',[x,75],[x+3,68],[x+6,75])}
 }else if(type==='light'){
  for(let x of [71,108,149]){line('#18212c',8,110,63,x,109);line('#95a6b0',3,110,63,x,108)}
  plate(105,38,9,36,3,gold);plate(81,24,53,31,9,iron);plate(85,28,44,22,1,gold);
  c.shadowBlur=22;c.shadowColor='#ffc150';plate(88,31,38,16,0,['#fff1c0','#ffe9b0','#fac16b']);
 }else{
  c.translate(110,64);c.rotate(.7);plate(-6,-34,13,88,4,wood);plate(-35,-43,67,24,7,steel);plate(-32,-42,10,24,3,iron);plate(21,-42,10,24,3,iron);plate(-7,21,15,34,3,iron);
 }
}
for(const [i,[kind,label,hp,price]] of cards.entries()){
 const b=document.createElement('button');b.className='card';b.disabled=!!hp&&(left<=0||!practice&&cash<price);
 b.innerHTML='<span class="num">'+(i+1)+'</span><canvas aria-hidden="true"></canvas><div class="info">'+label+'<div class="meta">'+(hp?hp+' HP':'Свою постройку в прицеле')+'<em>'+(!practice&&hp?'$'+price:'')+'</em></div></div>';
 draw(b.querySelector('canvas'),kind);b.onclick=()=>pick(kind);$('main').append(b);
}
$('#close').onclick=()=>pick('cancel');
window.addEventListener('keydown',e=>{if(!e.repeat){if(e.key==='Escape')pick('cancel');if(/^[1-8]$/.test(e.key))$('main').children[Number(e.key)-1].click()}});
window.addEventListener('contextmenu',e=>{e.preventDefault();pick('cancel')});
