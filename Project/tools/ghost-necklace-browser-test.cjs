const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),version=process.env.NECKLACE_VERSION||'ghost-necklace-installed-20261103',report=path.join(root,'reports',version);
const catalog=require(process.env.NECKLACE_CATALOG||'../assets/resources/data/backpack-catalog.json'),item=catalog.items.find(i=>i.id===(process.env.NECKLACE_ID||'necklace-ghost-necklace-8x-20261103'));
assert.ok(item&&item.kind==='necklace');fs.mkdirSync(report,{recursive:true});
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function point(p,name){return p.evaluate(name=>{
 const g=window.__project.game;
 function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const v=find(c);if(v)return v;}}
 const n=find(g.hud);if(!n)throw Error('Missing active UI '+name);
 const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
 return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
async function geometry(p,target){return p.evaluate(({target,id})=>{
 const u=window.__project.ui;
 const c=target==='detail'?u.detailNodes[0].getChildByName('DetailItem'):target==='worn'?u.worn.find(w=>w.slot==='necklace').cell.root:u.grid.cells.find(c=>c.root.active&&c.item?.id===id).root;
 const n=c.getChildByName('EquipmentIcon'),t=n.getComponent('cc.UITransform'),s=n.getComponent('cc.Sprite');
 return{width:t.width,height:t.height,x:n.position.x,y:n.position.y,angle:n.angle,trim:s.trim,texture:[s.spriteFrame.originalSize.width,s.spriteFrame.originalSize.height]};
},{target,id:item.id});}
function check(v,size){for(const [a,b] of [[v.width,item.width*size/400],[v.height,item.height*size/400],[v.x,0],[v.y,-2],[v.angle,0]])assert.ok(Math.abs(a-b)<1e-5,`${a} != ${b}`);assert.equal(v.trim,false);assert.deepEqual(v.texture,[item.width,item.height]);}
(async()=>{
 const results=[];
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
   const touch=width<720,context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch}),p=await context.newPage(),errors=[];
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   const click=async name=>{const xy=await point(p,name);if(touch)await p.touchscreen.tap(xy.x,xy.y);else await p.mouse.click(xy.x,xy.y);await frame(p);};
   const ready=()=>p.waitForFunction(()=>window.__project.ui.phase==='ready'&&!!window.__project.ui.state.page);
   await p.goto((process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/')+'?test=1&rev='+version);await p.waitForFunction(()=>window.__demoReady);
   assert.equal(await p.evaluate(()=>window.__project.store.get('necklace')??null),null);
   const base=await p.evaluate(()=>[...window.__project.game.battle.attackRange]);
   await click('BottomNav-equipment');await ready();
   await click('Worn-necklace');assert.equal(await p.evaluate(()=>window.__project.ui.category),'necklace');
   const tabs=await p.evaluate(()=>window.__project.ui.tabs.map(t=>{const a=t.getComponent('cc.UITransform').getBoundingBoxToWorld();return{name:t.name,x:a.x,right:a.x+a.width,width:a.width};}));
   assert.equal(tabs.length,5);for(let i=1;i<tabs.length;i++)assert.ok(tabs[i].x>tabs[i-1].right,'Category hit targets must not overlap');
   const grid=await geometry(p,'grid');check(grid,112);
   await p.screenshot({path:path.join(report,`${channel}-${width}-necklace-inventory.png`)});
   await click('InventoryItem-'+item.id);assert.equal(await p.evaluate(()=>window.__project.ui.state.detail.itemId),item.id);
   const detail=await geometry(p,'detail');check(detail,210);
   assert.equal(await p.evaluate(()=>window.__project.ui.detailNodes[0].getChildByName('DetailType').getComponent('cc.Label').string),['项链',item.tier].filter(Boolean).join(' · '));
   assert.equal(await p.evaluate(()=>window.__project.ui.detailNodes[0].getChildByName('DetailAttack').getComponent('cc.Label').string),item.attack?`攻击 ${item.attack[0]}–${item.attack[1]}`:'攻击 待确认');
   await p.screenshot({path:path.join(report,`${channel}-${width}-necklace-detail.png`)});
   await click('EquipAction-necklace');assert.equal(await p.evaluate(()=>window.__project.store.get('necklace').id),item.id);
   assert.deepEqual(await p.evaluate(()=>window.__project.game.battle.attackRange),[base[0]+(item.attack?.[0]??0),base[1]+(item.attack?.[1]??0)]);
   const worn=await geometry(p,'worn');check(worn,124);
   await p.screenshot({path:path.join(report,`${channel}-${width}-necklace-worn.png`)});
   await click('Worn-necklace');assert.equal(await p.evaluate(()=>window.__project.ui.detailNodes[0].getChildByName('EquipAction-necklace').getChildByName('Text').getComponent('cc.Label').string),'卸下');
   await click('EquipAction-necklace');assert.equal(await p.evaluate(()=>window.__project.store.get('necklace')??null),null);
   assert.deepEqual(await p.evaluate(()=>window.__project.game.battle.attackRange),base);
   await click('InventoryItem-'+item.id);await click('EquipAction-necklace');await p.keyboard.press('Escape');
   await p.reload();await p.waitForFunction(()=>window.__demoReady);assert.equal(await p.evaluate(()=>window.__project.store.get('necklace').id),item.id);
   await p.evaluate(()=>window.__project.openDebug());assert.equal(await p.getByLabel('项链',{exact:true}).inputValue(),item.id);
   await p.getByLabel('项链',{exact:true}).selectOption('');assert.equal(await p.evaluate(()=>window.__project.store.get('necklace')??null),null);
   await p.getByLabel('项链',{exact:true}).selectOption(item.id);await p.keyboard.press('Escape');
   await p.reload();await p.waitForFunction(()=>window.__demoReady);assert.equal(await p.evaluate(()=>window.__project.store.get('necklace').id),item.id);
   await p.getByRole('button',{name:'掉落预览',exact:true}).click();
   await p.getByRole('button',{name:'选择装备',exact:true}).click();
   await p.getByLabel('掉落装备',{exact:true}).selectOption(item.id);
   await p.getByRole('button',{name:'预览掉落',exact:true}).click();await frame(p);
   const drop=await p.evaluate(()=>{const g=window.__project.game,d=g.equipmentDrops.active[0],t=d.icon.getComponent('cc.UITransform');return{id:d.item.id,width:t.width,height:t.height,hasEffect:!!d.column,hold:d.hold,preview:d.preview};});
   assert.equal(drop.id,item.id);assert.ok(Math.abs(drop.width-item.width*.38)<1e-5&&Math.abs(drop.height-item.height*.38)<1e-5);assert.equal(drop.hasEffect,['名器','王者','天龙'].includes(item.tier));
   await p.screenshot({path:path.join(report,`${channel}-${width}-necklace-drop.png`)});
   await p.getByRole('button',{name:'返回战斗',exact:true}).click();
   await p.addScriptTag({path:path.join(__dirname,'equipment-drop-runtime-test.js')});
   const lifecycle=await p.evaluate(()=>window.runEquipmentDropChecks());assert.equal(lifecycle.items.length,catalog.items.length);assert.equal(lifecycle.actualDeaths.length,2);
   assert.ok(lifecycle.items.find(i=>i.id===item.id));
   assert.deepEqual(errors,[]);results.push({channel,width,height,touch,tabs,grid,detail,worn,drop,lifecycle,errors});
   fs.writeFileSync(path.join(report,'browser-validation.json'),JSON.stringify(results,null,2));
   await context.close();console.log('PASS',channel,width,height,item.name,'native input/equip/remove/persistence/drop; all',catalog.items.length,'drop layouts/lifecycle; zero errors');
  }}finally{await browser.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
