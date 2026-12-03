const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const js=fs.readFileSync(path.join(__dirname,'..','renderer.cjs'),'utf8');
test('training settings collapsed by default with quick preset visible',()=>{
 const start=html.indexOf('<details id="trainingDetails">'),end=html.indexOf('</details>',start);
 assert.ok(start>0&&end>start);
 assert.ok(html.indexOf('id="trainingPreset"')<start);
 assert.ok(html.indexOf('id="trainingSummary"')<start);
 assert.ok(html.indexOf('id="trainCt"')>start&&html.indexOf('id="trainCt"')<end);
 assert.ok(html.indexOf('id="play"')>end);
 for(const id of ['trainingEnabled','trainingPreset','trainingSummary','trainCt','trainT','trainingSwap','trainingSave','trainingDelete','play'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(js,/trainingEnabled'\)\.onchange=\(\)=>\{trainingHint\(\);saveTrainingLocal\(\);\}/);
});
