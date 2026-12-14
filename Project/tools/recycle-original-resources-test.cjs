const {chromium}=require('playwright'),fs=require('fs'),assert=require('node:assert/strict');
const {ready,settled,nav}=require('./scene-modal-browser.cjs');
const catalog=require('../assets/resources/data/backpack-catalog.json').items;
const out='reports/recycle-original-resources-20261114';fs.mkdirSync(out,{recursive:true});
(async()=>{const b=await chromium.launch({channel:'chrome',headless:true}),results=[];try{for(const [width,height] of [[390,844],[320,568],[430,932],[1280,900]]){
 const c=await b.newContext({viewport:{width,height},deviceScaleFactor:2}),p=await c.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://127.0.0.1:9400/?test=1&map=mengzhong');await ready(p);
 await p.evaluate(items=>{const key='project.qa.economy.v1',s=JSON.parse(localStorage.getItem(key));for(const item of items)s.instances.push({instanceId:'eq-'+s.nextId++,catalogId:item.id,enhancement:0,protected:false,locked:false,credit:{gold:0,yuanbao:0},invested:{gold:0,yuanbao:0}});localStorage.setItem(key,JSON.stringify(s));},catalog.filter(i=>i.kind==='ring').slice(0,6));
 await p.reload();await ready(p);await nav(p,'equipment');await p.evaluate(()=>__project.ui.showEquipmentRecycle());await p.waitForFunction(()=>__project.ui.recyclePanel?.active);await settled(p);
 const check=await p.evaluate(()=>{const panel=__project.ui.recyclePanel;panel.toggleItem(panel.model.items[0].id);const labels=[];const walk=n=>{const l=n.getComponent('cc.Label');if(l&&n.activeInHierarchy)labels.push({name:n.name,text:l.string});n.children.forEach(walk)};walk(panel.root);return{snap:panel.snapshot(),labels,normalSave:localStorage.getItem('project.economy.v1')};});
 assert.equal(check.snap.revision,'equipment-recycle-shared-resources-20261114');assert.equal(check.snap.notice,'');assert.ok(!check.labels.some(l=>l.text.includes('\u6309\u54c1\u7ea7\u52fe\u9009')));assert.equal(check.labels.find(l=>l.name==='RecycleGoldValue').text,check.snap.expectedGold.toLocaleString('en-US'));assert.equal(check.normalSave,null);
 await p.screenshot({path:`${out}/${width}x${height}.png`});
 const recycle=await p.evaluate(()=>{const ui=__project.ui,e=__project.game.economy,before=e.snapshot,q=ui.recyclePanel.snapshot();ui.recyclePanel.recycle();return{before,after:e.snapshot,q,remaining:ui.recyclePanel.model.count};});assert.equal(recycle.after.gold,recycle.before.gold+recycle.q.expectedGold);assert.equal(recycle.after.yuanbao,recycle.before.yuanbao+recycle.q.expectedYuanbao);assert.equal(recycle.remaining,0);assert.deepEqual(errors,[]);results.push({width,height,errors,selected:check.snap.selectedCount,expectedGold:check.snap.expectedGold,expectedYuanbao:check.snap.expectedYuanbao,isolatedQaSave:true});await c.close();
}fs.writeFileSync(out+'/validation.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

