'use strict';
const {setTimeout:wait}=require('node:timers/promises');
async function ensureSteam({running,launch,active,progress,delay=wait}){
 if(!await running()){
  progress('Открываю Steam…');
  await launch();
  await delay(2000);
 }
 for(let step=0;step<90;step++){
  if(await running()){
   const ready=await active();
   if(ready===true||(ready===null&&step>=12))return;
  }
  if(step===0)progress('Жду входа в Steam. Если открылась авторизация, войди в аккаунт.');
  await delay(1000);
 }
 throw Error('Steam не подтвердил вход. Войди в Steam и снова выбери режим.');
}
module.exports={ensureSteam};
