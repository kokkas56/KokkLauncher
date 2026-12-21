'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const defaults=Object.freeze({ct:4,t:5,expectedCt:1,expectedT:0,weapons:'all',difficulty:5,respawn:'none',economy:'default',vamp:'030',grenades:'1',kit:'0',hostages:'1',minutes:3,rounds:30,ff:true,takeover:true});
const preset=(ct,t,respawn='none',more={})=>Object.freeze({...defaults,ct,t,respawn,...more});
const presets=Object.freeze({
 classic: {name:'Классика (1 CT + 4 бота против 5)',settings:preset(4,5)},
 army:{name:'Отряд против армии (игроки CT)',settings:preset(2,12,'none',{expectedCt:3})},
 assault:{name:'Бесконечный штурм (игроки CT)',settings:preset(2,14,'t',{minutes:10,expectedCt:3})},
 uneven:{name:'Один сильный CT против 2–3 игроков T',settings:preset(3,8,'none',{expectedCt:1,expectedT:3})},
 defense:{name:'Оборона до последнего (игроки CT)',settings:preset(0,16,'t',{minutes:5,expectedCt:3})},
 chaos:{name:'Мясорубка (обе стороны)',settings:preset(8,8,'both',{minutes:10,expectedCt:2,expectedT:2})}
});
function integer(v,min,max){return Number.isInteger(v)&&v>=min&&v<=max;}
function validate(p){
 if(!p||typeof p!=='object'||Array.isArray(p))throw Error('Некорректный шаблон');
 p={...defaults,...p};
 const allowed={weapons:['all','bots_pist','no_pist_default','no_pist_all','bots_no_pist','humans_only','none'],respawn:['none','t','ct','both'],economy:['default','1_ct','1_t','2_ct','2_t','3_ct','3_t','4_ct','4_t'],vamp:['off','010','015','020','030','050'],grenades:['1','2','3','4','5'],kit:['0','1','2','3','4','5','6','7','8','9'],hostages:['1','4_safe','4_dmg']};
 const out={};
 for(const [k,a] of Object.entries(allowed)){if(!a.includes(p[k]))throw Error('Недопустимый параметр '+k);out[k]=p[k];}
 for(const [k,min,max] of [['ct',0,24],['t',0,24],['expectedCt',0,16],['expectedT',0,16],['difficulty',0,5],['minutes',1,60],['rounds',1,99]]){if(!integer(p[k],min,max))throw Error('Недопустимое число: '+k);out[k]=p[k];}
 if(out.ct+out.t>28)throw Error('Максимум 28 ботов, четыре места оставлены людям.');
 if(out.ct+out.t+out.expectedCt+out.expectedT>32)throw Error('Всего не более 32 участников. Уменьши состав команд.');
 for(const k of ['ff','takeover']){if(typeof p[k]!=='boolean')throw Error('Недопустимый параметр '+k);out[k]=p[k];}
 return out;
}
function reverse(p){p=validate(p);return {...p,ct:p.t,t:p.ct,expectedCt:p.expectedT,expectedT:p.expectedCt,weapons:p.weapons==='bots_pist'?'no_pist_default':p.weapons==='no_pist_default'?'bots_pist':p.weapons,respawn:p.respawn==='ct'?'t':p.respawn==='t'?'ct':p.respawn,economy:p.economy.replace(/_(ct|t)$/,(_,s)=>s==='ct'?'_t':'_ct')};}
function commands(p){
 p=validate(p);
 const list=['fenix_apply','fenix_eco_preset_'+p.economy,'fenix_pist_'+p.weapons,'fenix_vamp_'+p.vamp,'fenix_nades_'+p.grenades,'fenix_kit_m'+p.kit,'fenix_hstg_'+p.hostages,'sv_auto_adjust_bot_difficulty 0','mp_autoteambalance 0','mp_limitteams 0','bot_quota_mode normal','bot_quota 0','bot_kick','bot_difficulty '+p.difficulty,'custom_bot_difficulty '+p.difficulty,'bot_eco_limit 0','bot_join_after_player 0'];
 // Keep the original FENIX team-add commands (explicit side + no autobalance).
 for(let i=0;i<p.ct;i++)list.push('fenix_add_ct');
 for(let i=0;i<p.t;i++)list.push('fenix_add_t');
 list.push('bot_join_team any','mp_respawn_on_death_ct '+Number(p.respawn==='ct'||p.respawn==='both'),'mp_respawn_on_death_t '+Number(p.respawn==='t'||p.respawn==='both'),'mp_ignore_round_win_conditions '+Number(p.respawn==='both'),'mp_randomspawn 0','mp_roundtime '+p.minutes,'mp_roundtime_defuse '+p.minutes,'mp_roundtime_hostage '+p.minutes,'mp_maxrounds '+p.rounds,'mp_friendlyfire '+Number(p.ff),'bot_controllable '+Number(p.takeover),'mp_warmup_end','mp_restartgame 1','exec kokk_smart_bots','hideconsole','echo [KOKK] launcher preset applied');
 return list;
}
function render(original,p){
 // Exact supported FENIX startup tail only. Preserve all original aliases/F6.
 const text=original.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
 const tail=/^showconsole[ \t]*\n(?:echo FENIX ONE TEAMS LOADED[^\n]*\n)[ \t\n]*\/\/ Kokk integration - original FENIX definitions above\.[ \t]*\nfenix_begin[ \t]*\nexec kokk_smart_bots[ \t]*\n?\s*$/m;
 const match=text.match(tail);
 if(!match||match.index+match[0].length!==text.length)throw Error('Неподдерживаемая версия fenix_kokk.cfg. Нужен FENIX с исходным стартовым блоком Kokk.');
 const list=commands(p);
 // Some F6 editions have ten-hostage aliases. Keep their live menu but
 // apply the exact four-hostage setting requested by the launcher.
 for(const mode of ['safe','dmg']){
  const name='fenix_hstg_4_'+mode,at=list.indexOf(name);
  if(at>=0&&!text.includes('alias '+name+' ')&&text.includes('alias fenix_hstg_10_'+mode+' '))
   list.splice(at,1,'mp_hostages_max 4','mp_hostages_takedamage '+Number(mode==='dmg'));
 }
 const aliases=list.filter(x=>x.startsWith('fenix_'));
 for(const a of aliases)if(!new RegExp('^alias[ \\t]+'+a+'[ \\t]','m').test(text))throw Error('В сборке нет команды '+a);
 return text.slice(0,match.index)+'// KokkLauncher: generated for this launch only.\n'+list.join('\n')+'\n';
}
async function prepare(game,p){
 const cfg=path.join(game,'cfg');const st=await fs.lstat(cfg);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Некорректная папка cfg');
 const source=path.join(cfg,'fenix_kokk.cfg'),info=await fs.lstat(source);if(!info.isFile()||info.isSymbolicLink()||info.size>2*1024*1024)throw Error('Некорректный FENIX cfg');
 const raw=await fs.readFile(source);const text=raw.toString('utf8');if(!Buffer.from(text,'utf8').equals(raw))throw Error('FENIX cfg не UTF-8');
 const output=render(text,p);const dest=path.join(cfg,'kokk_launcher_session.cfg');
 try{const old=await fs.lstat(dest);if(!old.isFile()||old.isSymbolicLink())throw Error('Некорректный файл шаблона');const first=await fs.readFile(dest,'utf8');if(!first.includes('// KokkLauncher: generated for this launch only.'))throw Error('Файл kokk_launcher_session.cfg занят пользовательским конфигом');}catch(e){if(e.code!=='ENOENT')throw e;}
 const tmp=dest+'.'+crypto.randomUUID()+'.tmp';
 try{await fs.writeFile(tmp,output,{flag:'wx'});await fs.rename(tmp,dest);}finally{await fs.rm(tmp,{force:true}).catch(()=>{});}
 return 'kokk_launcher_session';
}
module.exports={defaults,presets,validate,reverse,commands,render,prepare};
