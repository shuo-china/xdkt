const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..'),report=path.join(root,'reports/pickup-feed-equipment-names-20261103');fs.mkdirSync(report,{recursive:true});
const build=path.join(report,'build-snapshot');fs.cpSync(path.join(root,'build/web-desktop'),build,{recursive:true});
const types={'.html':'text/html','.js':'application/javascript','.json':'application/json','.png':'image/png','.wasm':'application/wasm','.css':'text/css','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),file=path.resolve(build,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
 if(!file.startsWith(build+path.sep)){res.writeHead(403);res.end();return;}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(err?'Not found':data);});});
const results=[];
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const testUrl='http://127.0.0.1:'+server.address().port;
 try{
 for(const channel of ['chrome','msedge']){
  const browser=await chromium.launch({channel,headless:true});
  try{for(const [width,height] of [[1280,900],[390,844],[320,568]]){
   const context=await browser.newContext({viewport:{width,height},hasTouch:width<720,isMobile:width<720});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
   page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
   await page.goto(testUrl+'/?test=1');await page.waitForFunction(()=>window.__demoReady);
   const lifecycle=await page.evaluate(async()=>{
    const p=window.__project,g=p.game,fx=g.equipmentDrops,f=fx.feed,items=p.store.items;
    const check=(ok,msg)=>{if(!ok)throw Error(msg)},frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    g.enabled=false;p.closeDebug();fx.clear();
    const state=()=>JSON.stringify({storage:{...localStorage},hud:g.topHud.values,equipment:p.equipment.slots});
    const before=state(),point={x:0,y:0};
    check(f.root.children.length===5,'row pool');check(!g.hud.getChildByName('LootPickupToast'),'old central toast retained');
    const item=items[0],drop=fx.spawn(item.id,point);fx.update(.5);check(!drop.tag.active,'ground name retained');check(!f.model.visible.length,'displayed before collection');fx.update(1.2);fx.update(.5);
    check(fx.pickups.length===1&&f.model.visible.length===1,'collected equipment missing');
    check(f.model.visible[0].reward.kind==='equipment'&&f.model.visible[0].reward.amount===1,'wrong pickup reward');
    check(f.rows.find(r=>r.root.active).icon.spriteFrame===fx.icons[item.id],'wrong icon');
    check(f.rows.find(r=>r.root.active).label.string===item.name,'equipment name missing');
    const age=f.model.time;fx.update(.2,true);check(f.model.time===age,'pause advanced notification');
    await g.popups.open('equipment');fx.update(.1,true,true);check(!f.root.active,'popup did not hide feed');g.popups.close();fx.update(0,true,false);check(f.root.active,'feed failed to restore');
    fx.preview(item.id,false);fx.update(2.3,true);check(fx.pickups.length===1&&f.model.visible.length===1,'drop preview credited reward');
    f.preview(item.id);f.update(.5,true);check(f.previewModel.visible.length===4,'preview omitted sample reward');
    check(f.model.time===age,'preview advanced real feed');check(state()===before,'presentation changed balances, equipment or save');
    f.closePreview();check(f.model.time===age&&f.model.visible.length===1,'closing preview lost real queue');
    fx.clear();
    check(f.notifyRewards('award-1',[{kind:'experience',amount:3800},{kind:'gold',amount:4000}]),'public reward interface failed');
    check(!f.notifyRewards('award-1',[{kind:'gold',amount:4000}]),'duplicate award');f.update(.5,false);
    check(f.rows[0].label.string==='+4,000'&&f.rows[1].label.string==='+3,800','quantity format');
    for(let i=0;i<100;i++)f.notifyRewards('burst-'+i,[{kind:'equipment',itemId:item.id,amount:1}]);
    f.update(.6,false);check(f.model.visible.length===5&&f.model.pending.length<=64&&f.root.children.length===5,'unbounded rows or pending');
    check(f.rows.every((r,i)=>Math.abs(r.root.scale.x-[.9,.85,.8,.75,.7][i])<1e-6),'original shrinking order');
    check(f.rows.every((r,i)=>!i||r.root.position.y>f.rows[i-1].root.position.y),'newest must be below');
    f.update(20,false);check(f.model.visible.length===0&&f.rows.every(r=>!r.root.active),'expired rows retained');
    const colors={'入门':[197,151,103],'成长':[120,239,91],'进阶':[107,180,255],'名器':[217,126,255],'王者':[255,219,103],'天龙':[255,219,103]};
    let icons=0,groundHidden=0;
    for(const item of items){f.clear();f.notifyRewards('icon',[{kind:'equipment',itemId:item.id,amount:1}]);f.update(.2,false);const r=f.rows[0],sz=r.icon.node.getComponent('cc.UITransform');
     check(r.icon.spriteFrame===fx.icons[item.id],'icon identity '+item.name);check(Math.abs(sz.width/item.width-sz.height/item.height)<1e-7,'icon distortion '+item.name);icons++;
     check(r.label.string===item.name&&!r.label.enableWrapText,'equipment name '+item.name);
     const expected=colors[item.tier]||colors['入门'],color=r.label.color,bg=r.root.getChildByName('PickupBackground').getComponent('cc.Graphics').fillColor;
     check(JSON.stringify([color.r,color.g,color.b])===JSON.stringify(expected),'name quality '+item.name);
     check(JSON.stringify([bg.r,bg.g,bg.b])===JSON.stringify(expected),'card quality '+item.name);
     const width=r.root.getComponent('cc.UITransform').width;check(width>=244&&width<=g.hud.getComponent('cc.UITransform').width-12,'name card width '+item.name);
     const d=fx.spawn(item.id,point);fx.update(.5);check(!d.tag.active,'ground name '+item.name);fx.update(1.2);check(!d.tag.active,'collect name '+item.name);fx.update(.5);groundHidden++;fx.clear();
    }
    // Reuse the same row after a colored name: resource quantity, neutral wash and width restore.
    f.notifyRewards('reuse-name',[{kind:'equipment',itemId:items.find(i=>i.tier==='名器').id,amount:1}]);f.update(.2,false);
    f.notifyRewards('reuse-gold',[{kind:'gold',amount:4000}]);f.update(.2,false);
    check(f.rows[0].label.string==='+4,000'&&f.rows[0].root.getComponent('cc.UITransform').width===244,'resource reset');
    const neutral=f.rows[0].root.getChildByName('PickupBackground').getComponent('cc.Graphics').fillColor;check(neutral.r===10&&neutral.g===17&&neutral.b===9,'resource wash reset');
    g.restart();check(!f.model.visible.length&&!f.model.pending.length&&!f.previewing,'restart did not clear');
    const b=g.battle,target=b.units.find(u=>u.kind!=='hero'),deaths=[];b.hero.hp=b.hero.maxHp=100000;b.attackRange=[1000,1000];
    for(let i=0;i<2400&&deaths.length<2;i++){
     const live=b.units[target.id];if(live.hp>0){live.hp=1;b.hero.target=live.id;b.hero.x=live.x-1;b.hero.y=live.y;}else{b.hero.x=live.origin.x-4;b.hero.y=live.origin.y;}
     b.step();if(b.events.some(e=>e.type==='death'&&e.unit===target.id))deaths.push(b.time);g.consumeEvents();fx.update(.05,false);
    }
    for(let i=0;i<46;i++)fx.update(.05,false);check(deaths.length>=2&&fx.pickups.length>=2,'real kill and respawn '+JSON.stringify({deaths,pickups:fx.pickups.length}));check(f.model.visible.length>0,'real pickup did not notify');
    check(f.model.visible.every(e=>e.reward.kind==='equipment'),'invented currency reward');
    g.battle.attackRange=[...p.equipment.range()];g.restart();g.enabled=true;
    return {icons,groundHidden,qualityColors:true,resourceReset:true,realDeaths:deaths,pool:5,balancesUnchanged:true,pause:true,popup:true,previewIsolation:true,expiration:true,deduplication:true};
   });
   // Exercise the user-facing native preview entry, replay, selection and return.
   await page.getByRole('button',{name:'调试',exact:true}).click();await page.getByRole('button',{name:'拾取提示预览',exact:true}).click();
   await page.waitForFunction(()=>window.__project.game.equipmentDrops.feed.previewing);
   await page.getByRole('button',{name:'定格查看',exact:true}).click();
   assert.equal(await page.evaluate(()=>window.__project.game.equipmentDrops.feed.previewPaused),true);
   await page.getByRole('button',{name:'播放动画',exact:true}).click();
   await page.getByRole('button',{name:'重播提示',exact:true}).click();
   const bounds=await page.evaluate(async()=>{
    const g=window.__project.game,f=g.equipmentDrops.feed;g.enabled=false;f.replayPreview();f.update(.55,true);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const rows=f.rows.filter(r=>r.root.active).map(r=>{const b=r.root.getComponent('cc.UITransform').getBoundingBoxToWorld();return {x:b.x,y:b.y,w:b.width,h:b.height,text:r.label.string,scale:r.root.scale.x};});
    const hud=g.hud.getComponent('cc.UITransform').getBoundingBoxToWorld();
    if(rows.some(b=>b.x<hud.x||b.x+b.w>hud.x+hud.width||b.y<hud.y||b.y+b.h>hud.y+hud.height))throw Error('feed outside visible HUD');
    return rows;
   });
   await page.screenshot({path:path.join(report,`${channel}-${width}-preview.png`),scale:'css'});
   await page.getByRole('button',{name:'选择装备',exact:true}).click();assert.equal(await page.evaluate(()=>window.__project.game.equipmentDrops.feed.previewing),false);
   await page.getByRole('button',{name:'拾取提示预览',exact:true}).click();await page.getByRole('button',{name:'返回战斗',exact:true}).click();
   assert.equal(await page.evaluate(()=>window.__project.game.equipmentDrops.feed.previewing),false);
   await page.getByRole('button',{name:'调试',exact:true}).click();
   await page.getByRole('button',{name:'原版拾取提示预览',exact:true}).click();
   const original=await page.evaluate(()=>{const g=window.__project.game,o=g.equipmentDrops.originalPreview;
    g.equipmentDrops.update(0,true);if(!o.root.active||g.equipmentDrops.feed.root.active)throw Error('reference isolation');
    o.time=.025;o.draw();const y=o.rows[0].slot.position.y,alpha=o.rows[0].opacity.opacity;
    if(Math.abs(y-(-495+75+30))>.001||Math.abs(alpha-127.5)>.001)throw Error('original cubic curve');
    o.open();return {font:o.rows[0].label.font.name,rows:o.rows.length};});
   assert.equal(original.rows,3);await page.getByRole('button',{name:'播放动画',exact:true}).click();
   await page.getByRole('button',{name:'定格查看',exact:true}).click();
   await page.screenshot({path:path.join(report,`${channel}-${width}-original-reference.png`),scale:'css'});
   await page.getByRole('button',{name:'返回战斗',exact:true}).click();
   // Five-slot burst capture in the actual GPU view.
   await page.evaluate(()=>{const f=window.__project.game.equipmentDrops.feed;f.clear();const ids=window.__project.store.items;
    f.notifyRewards('five',[{kind:'equipment',itemId:ids.find(i=>i.name==='屠龙').id,amount:1},{kind:'experience',amount:3800},{kind:'gold',amount:4000},{kind:'equipment',itemId:ids.find(i=>i.kind==='outfit').id,amount:1},{kind:'equipment',itemId:ids.find(i=>i.kind==='ring').id,amount:1}]);f.update(.65,false);});
   await page.screenshot({path:path.join(report,`${channel}-${width}-five.png`),scale:'css'});
   // Five quality colors together, using the real feed renderer and unchanged passive row pool.
   await page.evaluate(()=>{const p=window.__project,g=p.game,f=g.equipmentDrops.feed;g.enabled=false;f.clear();
    const tiers=['入门','成长','进阶','名器','天龙'];f.notifyRewards('quality-preview',tiers.map(tier=>({kind:'equipment',itemId:p.store.items.find(i=>i.tier===tier).id,amount:1})));f.update(.65,false);
   });await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   await page.screenshot({path:path.join(report,`${channel}-${width}-quality-names.png`),scale:'css'});
   // Verify scene input beneath the passive feed, including actual touchscreen event delivery.
   await page.evaluate(()=>{const g=window.__project.game;g.enabled=true;g.restart();g.equipmentDrops.feed.preview(window.__project.store.items[0].id);});
   const canvas=await page.locator('#GameCanvas').boundingBox(),x=canvas.x+canvas.width*.1,y=canvas.y+canvas.height*.46;
   if(width<720){const cdp=await context.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    assert.equal(await page.evaluate(()=>window.__project.game.pointer),true);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
   else{await page.mouse.move(x,y);await page.mouse.down();assert.equal(await page.evaluate(()=>window.__project.game.pointer),true);await page.mouse.up();}
   await page.evaluate(()=>{window.__project.game.equipmentDrops.feed.closePreview();window.__project.game.restart();});
   assert.deepEqual(errors,[]);results.push({channel,width,height,...lifecycle,bounds,inputPassThrough:true,errors});
   await context.close();console.log('PASS',channel,width,'pickup lifecycle, '+lifecycle.icons+' names/icons/colors, real kill/respawn, preview controls, input, screenshots');
  }}finally{await browser.close();}
 }
 fs.writeFileSync(path.join(report,'validation.json'),JSON.stringify(results,null,2));
 }finally{server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
