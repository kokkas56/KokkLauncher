'use strict';
// Only keys cross the IPC boundary. The commands themselves are fixed here.
const defaults=Object.freeze({buy:'B',build:'C',orders:'V',shop:'N',revive:'U',ghost:'J'});
const commands=Object.freeze({buy:'buymenu',build:'css_kokk_construct',orders:'css_kokk_rolewheel',shop:'css_kokk_shop',revive:'css_kokk_revive',ghost:'css_kokk_ghost'});
const allowed=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',...Array.from({length:12},(_,i)=>'F'+(i+1)),'MOUSE3','MOUSE4','MOUSE5','HOME','END','INS','DEL','PGUP','PGDN'].filter(k=>!['W','A','S','D','E','R','F6'].includes(k));
function validate(value){
 if(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===5&&!Object.hasOwn(value,'ghost')){
  const taken=Object.values(value);
  value={...value,ghost:taken.includes('J')||!taken.some(Boolean)?'':'J'};
 }
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==6)throw Error('Проверь раскладку Осады');
 const result={},used=new Set();
 for(const id of Object.keys(defaults)){
  const key=value[id];
  if(!Object.hasOwn(value,id)||!(allowed.includes(key)||key===''))throw Error('Недопустимая клавиша');
  if(key&&used.has(key))throw Error('Клавиши не должны повторяться');
  used.add(key);result[id]=key;
 }
 return result;
}
function read(value){try{return validate(value)}catch{return {...defaults}}}
function cfg(value){
 const keys=validate(value);
 return Object.entries(keys).filter(([,key])=>key).map(([id,key])=>'bind '+key.toLowerCase()+' '+commands[id]+'\r\n').join('');
}
function describe(saved){return {current:read(saved),defaults,allowed}}
module.exports={defaults,validate,read,cfg,describe};
