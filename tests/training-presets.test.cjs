const test=require('node:test');
const assert=require('node:assert/strict');
const t=require('../training-presets.cjs');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const tail='showconsole\necho FENIX ONE TEAMS LOADED - type fenix_begin to start the match\n\n// Kokk integration - original FENIX definitions above.\nfenix_begin\nexec kokk_smart_bots\n';
const settings=t.presets.army.settings;
function fixture(p=settings){return [...new Set(t.commands(p).filter(x=>x.startsWith('fenix_')))].map(a=>'alias '+a+' "echo ok"').join('\n')+'\nalias fenix_menu "showconsole;echo menu"\nbind F6 fenix_menu\n'+tail;}
test('all six built-ins validate, default difficulty 5 before adding bots',()=>{assert.equal(Object.keys(t.presets).length,6);for(const {settings:p} of Object.values(t.presets)){const c=t.commands(p);assert.equal(c.filter(x=>x==='fenix_add_ct').length,p.ct);assert.equal(c.filter(x=>x==='fenix_add_t').length,p.t);assert.ok(c.indexOf('bot_difficulty 5')>c.indexOf('bot_kick'));assert.ok(c.indexOf('bot_difficulty 5')<c.findIndex(x=>x.startsWith('fenix_add_')));}});
test('side swap changes counts, respawn, economy; rejects injections',()=>{const p={...settings,respawn:'t',economy:'1_ct'};assert.deepEqual(t.reverse(t.reverse(p)),t.validate(p));assert.equal(t.reverse(p).respawn,'ct');assert.equal(t.reverse(p).economy,'1_t');assert.throws(()=>t.validate({...p,ct:24,t:24}));assert.throws(()=>t.validate({...p,economy:'default;quit'}));assert.throws(()=>t.validate({...p,difficulty:'5'}));});
test('native respawn settings and silence, preserve F6 aliases',()=>{const p=t.presets.chaos.settings;const s=t.render(fixture(p).replace(/\n/g,'\r\n'),p);assert.match(s,/alias fenix_menu "showconsole;echo menu"/);assert.doesNotMatch(s,/^showconsole$/m);assert.doesNotMatch(s,/^fenix_begin$/m);assert.match(s,/mp_respawn_on_death_ct 1\nmp_respawn_on_death_t 1\nmp_ignore_round_win_conditions 1/);assert.match(s,/^hideconsole$/m);assert.throws(()=>t.render('unrecognized',p));assert.throws(()=>t.render(fixture(p).replace('alias fenix_apply','alias wrong'),p));});
test('prepare writes only generated cfg, refuses unrelated custom cfg',async()=>{const root=await fs.mkdtemp(path.join(os.tmpdir(),'kokk-train-'));try{const dir=path.join(root,'cfg');await fs.mkdir(dir);const src=path.join(dir,'fenix_kokk.cfg');const old=fixture();await fs.writeFile(src,old);assert.equal(await t.prepare(root,settings),'kokk_launcher_session');assert.equal(await fs.readFile(src,'utf8'),old);await t.prepare(root,settings);await fs.writeFile(path.join(dir,'kokk_launcher_session.cfg'),'user config');await assert.rejects(t.prepare(root,settings),/занят/);}finally{await fs.rm(root,{recursive:true,force:true});}});

test('planned humans reserve space in calculation only; weapon aliases and side swap are safe',()=>{
 const p={...settings,ct:2,t:12,expectedCt:3,expectedT:0,weapons:'bots_pist'};
 assert.equal(t.reverse(p).expectedT,3);assert.equal(t.reverse(p).weapons,'no_pist_default');
 assert.ok(t.commands(p).includes('fenix_pist_bots_pist'));assert.equal(t.commands(p).filter(x=>x==='fenix_add_ct').length,2);
 assert.throws(()=>t.validate({...p,ct:14,t:14,expectedCt:5,expectedT:0}),/32/);
 assert.throws(()=>t.validate({...p,weapons:'all;quit'}));
});
test('presets keep four hostages while preserving the ten-hostage F6 variant',()=>{
 for(const mode of ['safe','dmg']){
  const p={...settings,hostages:'4_'+mode};
  const text=t.render(fixture(p).replace('fenix_hstg_4_','fenix_hstg_10_'),p);
  assert.match(text,/alias fenix_hstg_10_/);
  assert.ok(text.includes('mp_hostages_max 4\nmp_hostages_takedamage '+Number(mode==='dmg')));
 }
});
