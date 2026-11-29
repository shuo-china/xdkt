const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const report=path.resolve(__dirname,'../reports/recovery-stones-installed-20261104');fs.mkdirSync(report,{recursive:true});
const stones=require('../assets/resources/data/recovery-stones.json').items,inventory=require('../assets/resources/data/backpack-catalog.json').items;
const url=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function point(p,name){return p.evaluate(name=>{
 const g=window.__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}}
 const n=find(g.hud);if(!n)throw Error('Missing active node '+name);
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
async function snapshot(p){return p.evaluate(()=>{
 const s=window.__project,u=s.ui;function all(n){return n.activeInHierarchy?[n,...n.children.flatMap(all)]:[];}
 const nodes=all(u.detailRoot),worn=u.worn.find(w=>w.slot==='bloodstone').cell;
 function geometry(root,size){const n=root.getChildByName('EquipmentIcon'),t=n.getComponent('cc.UITransform'),sp=n.getComponent('cc.Sprite');return{size,width:t.width,height:t.height,x:n.position.x,y:n.position.y,rotation:n.angle,trim:sp.trim,frame:!!sp.spriteFrame};}
 return{state:u.snapshot(),worn:geometry(worn.root,124),detail:geometry(nodes.find(n=>n.name==='DetailItem'),210),
  name:nodes.find(n=>n.name==='DetailName').getComponent('cc.Label').string,
  type:nodes.find(n=>n.name==='DetailType').getComponent('cc.Label').string,
  binding:nodes.find(n=>n.name==='DetailBinding').getComponent('cc.Label').string,
  actions:nodes.filter(n=>n.name.startsWith('EquipAction-')).map(n=>n.name),
  attackNode:nodes.some(n=>n.name==='DetailAttack'),tabs:u.tabs.map(n=>n.name),
  inventoryCount:s.store.items.length,dropCount:s.game.equipmentDrops.items.length,attack:s.game.battle.attackRange};
});}
function validate(v,item){
 for(const g of [v.worn,v.detail]){
  assert.ok(g.frame);assert.equal(g.trim,false);assert.equal(g.rotation,0);assert.equal(g.x,0);assert.equal(g.y,-2);
  assert.ok(Math.abs(g.width-item.width*g.size/400)<1e-5);assert.ok(Math.abs(g.height-item.height*g.size/400)<1e-5);
  assert.ok(Math.abs(g.width/2)<g.size/2&&Math.abs(g.height/2)+2<g.size/2);
 }
 assert.equal(v.name,item.name);assert.equal(v.type,`回血石 · 第 ${item.rank} 阶`);assert.equal(v.binding,'固定佩戴 · 不可卸下');
 assert.deepEqual(v.actions,[]);assert.equal(v.attackNode,false);
 assert.deepEqual(v.tabs,['weapon','outfit','bracelet','ring','necklace'].map(k=>'Category-'+k));
 assert.equal(v.inventoryCount,inventory.length);assert.equal(v.dropCount,inventory.length);
 assert.equal(v.state.worn.find(s=>s.slot==='bloodstone').item,item.id);
}
(async()=>{
 const rows=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
   const touch=width<720,context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch}),p=await context.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   await p.goto(url+'?test=1&rev=recovery-stones-installed-20261104');await p.waitForFunction(()=>window.__demoReady);
   const click=async name=>{const xy=await point(p,name);if(touch)await p.touchscreen.tap(xy.x,xy.y);else await p.mouse.click(xy.x,xy.y);await frame(p);};
   const ready=()=>p.waitForFunction(()=>window.__project.ui.phase==='ready');
   assert.equal(await p.evaluate(()=>window.__project.store.get('bloodstone').rank),1);
   const attack=await p.evaluate(()=>window.__project.game.battle.attackRange),samples=[];
   for(const item of stones){
    await p.getByRole('button',{name:'调试',exact:true}).click();
    assert.equal(await p.getByLabel('回血石外观',{exact:true}).locator('option').count(),8);
    await p.getByLabel('回血石外观',{exact:true}).selectOption(item.id);
    assert.equal(await p.evaluate(()=>window.__project.store.get('bloodstone').id),item.id);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('project.equipment')).bloodstone),item.id);
    await p.keyboard.press('Escape');await click('BottomNav-equipment');await ready();
    if(item.rank===1||item.rank===8)await p.screenshot({path:path.join(report,`${channel}-${width}-tier-${item.rank}-equipment.png`)});
    await click('Worn-bloodstone');const v=await snapshot(p);validate(v,item);assert.deepEqual(v.attack,attack);samples.push(v);
    if(item.rank===1||item.rank===8)await p.screenshot({path:path.join(report,`${channel}-${width}-tier-${item.rank}-detail.png`)});
    await click('FixedEquipmentBack');assert.equal(await p.evaluate(()=>window.__project.ui.state.depth),1);
    assert.equal(await p.evaluate(()=>window.__project.store.get('bloodstone').id),item.id);
    await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>window.__project.game.paused),false);
   }
   // Public equip and drop entry points reject the fixed item, including direct requests.
   const protectedPaths=await p.evaluate(()=>{
    const s=window.__project,id=s.store.get('bloodstone').id,result=[];
    for(const [slot,value] of [['bloodstone',null],['bloodstone',id],['ringLeft',id]]){
     try{s.store.equip(slot,value);result.push(false);}catch{result.push(true);}
    }
    result.push(s.game.equipmentDrops.spawn(id,{x:0,y:0})===null);
    return result;
   });assert.deepEqual(protectedPaths,[true,true,true,true]);
   await p.reload();await p.waitForFunction(()=>window.__demoReady);assert.equal(await p.evaluate(()=>window.__project.store.get('bloodstone').id),stones[7].id);
   await click('BottomNav-equipment');await ready();await click('Worn-bloodstone');validate(await snapshot(p),stones[7]);await p.keyboard.press('Escape');await p.keyboard.press('Escape');
   // Ordinary necklace wear/remove and its category still work beside the fixed stone.
   const necklace=inventory.find(i=>i.kind==='necklace');
   await p.getByRole('button',{name:'调试',exact:true}).click();await p.getByLabel('项链',{exact:true}).selectOption(necklace.id);await p.keyboard.press('Escape');
   await click('BottomNav-equipment');await ready();await click('Worn-necklace');await click('EquipAction-necklace');
   assert.equal(await p.evaluate(()=>window.__project.store.get('necklace')||null),null);assert.equal(await p.evaluate(()=>window.__project.store.get('bloodstone').id),stones[7].id);
   await p.keyboard.press('Escape');
   const combat=await p.evaluate(()=>{
    const s=window.__project,g=s.game,b=g.battle;
    s.store.setRecoveryStone(s.store.recoveryStones[0].id);
    g.restart();s.store.sync();g.equipmentDrops.clear();
    const foe=b.units.find(u=>u.kind!=='hero');
    // Use the current battle after restart; death events follow the normal renderer path.
    const current=g.battle,target=current.units.find(u=>u.kind!=='hero');
    current.events=[];current.events.push({type:'death',unit:target.id,time:current.time});g.consumeEvents();
    const dropped=g.equipmentDrops.active.map(d=>d.item.kind);
    return{stone:s.store.get('bloodstone').id,dropped,dropItems:g.equipmentDrops.items.length};
   });assert.equal(combat.stone,stones[0].id);assert.ok(combat.dropped.length>0);assert.ok(combat.dropped.every(k=>k!=='bloodstone'));
   assert.deepEqual(errors,[]);rows.push({channel,width,height,touch,samples,protectedPaths,combat,errors});
   fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify(rows,null,2));
   console.log('PASS',channel,width,height,'all 8 tiers, fixed slot/detail, save/restore, five categories, geometry, normal necklace and no drops');await context.close();
  }}finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
