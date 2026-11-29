const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {ready,settled}=require('./scene-modal-browser.cjs');
const R=path.resolve(__dirname,'../reports/membership-redesign-20261115'),base=process.env.MEMBERSHIP_QA_URL||'http://127.0.0.1:9400';
fs.mkdirSync(R,{recursive:true});
const allStorage=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
async function inspect(p){return p.evaluate(()=>{
    const g=__project.game,m=__project.ui.membershipUpgrade,canvas=document.getElementById('GameCanvas'),r=canvas.getBoundingClientRect(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
    const bounds=n=>{const b=n.getComponent('cc.UITransform').getBoundingBoxToWorld(),lo=cam.worldToScreen({x:b.x,y:b.y,z:0}),hi=cam.worldToScreen({x:b.x+b.width,y:b.y+b.height,z:0});return{x:r.x+lo.x/canvas.width*r.width,y:r.y+(1-hi.y/canvas.height)*r.height,w:(hi.x-lo.x)/canvas.width*r.width,h:(hi.y-lo.y)/canvas.height*r.height}};
    const find=(n,name)=>n.name===name?n:n.children.map(c=>find(c,name)).find(Boolean),labels={};
    for(const l of m.panel.getComponentsInChildren('cc.Label'))if(l.node.activeInHierarchy){const b=bounds(l.node),ui=l.node.getComponent('cc.UITransform');labels[l.node.name]={text:l.string,fontCss:l.fontSize*b.w/ui.width,actualFontCss:l.actualFontSize*b.w/ui.width,bounds:b};}
    const frame=name=>{const n=find(m.panel,name),s=n.getComponent('cc.Sprite'),f=s.spriteFrame;return{rect:[f.rect.x,f.rect.y,f.rect.width,f.rect.height],size:[n.getComponent('cc.UITransform').width,n.getComponent('cc.UITransform').height],texture:f.texture._uuid};};
    return{snapshot:m.snapshot(),panel:bounds(m.panel),close:bounds(m.modal.template.close),button:bounds(m.action),labels,gold:frame('MembershipGoldFrame'),yuanbao:frame('MembershipYuanbaoFrame'),goldIcon:frame('MembershipGoldIcon'),yuanbaoIcon:frame('MembershipYuanbaoIcon'),paused:g.paused};
});}
async function click(p,name){
    const point=await p.evaluate(name=>{const game=__project.game,root=game.hud,walk=n=>!n.activeInHierarchy?null:n.name===name?n:n.children.map(walk).find(Boolean),n=walk(root);if(!n)throw Error('Missing '+name);
        const cam=game.canvas.getComponent('cc.Canvas').cameraComponent,el=document.getElementById('GameCanvas'),r=el.getBoundingClientRect(),s=cam.worldToScreen(n.worldPosition);return{x:r.x+s.x/el.width*r.width,y:r.y+(1-s.y/el.height)*r.height};},name);
    await p.mouse.click(point.x,point.y);await settled(p);
}
async function open(p,entry='npc'){
    if(entry==='npc')await p.evaluate(()=>__project.game.npcDialogue.open('east'));
    else{await p.evaluate(()=>__project.game.openNavigationPage('shop'));await p.waitForFunction(()=>__project.ui.phase==='ready');await click(p,'MembershipEntry');}
    await p.waitForFunction(()=>__project.ui.phase==='ready'&&__project.ui.membershipUpgrade?.active);await settled(p);
}
async function seed(p,vip,yuanbao,gold=100000){
    await p.evaluate(({vip,yuanbao,gold})=>{const s=JSON.parse(localStorage.getItem('project.economy.v1'));Object.assign(s,{vip,yuanbao,gold});localStorage.setItem('project.economy.v1',JSON.stringify(s));},{vip,yuanbao,gold});
    await p.reload();await ready(p);await settled(p);
}
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true}),results=[];
    try{
        for(const[width,height,name]of[[390,844,'390'],[320,568,'320-short'],[320,844,'320-tall'],[1280,900,'desktop']]){
            const c=await browser.newContext({viewport:{width,height}}),p=await c.newPage(),errors=[],warnings=[];
            p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
            p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
            await p.goto(base+'/?map=mengzhong&rev=membership-redesign-20261115');await ready(p);await settled(p);
            const initial=await allStorage(p);await open(p);const visual=await inspect(p);
            assert.equal(visual.snapshot.revision,'membership-redesign-20261115');assert(visual.paused);
            for(const b of[visual.panel,visual.close,visual.button])assert(b.x>=-1&&b.y>=-1&&b.x+b.w<=width+1&&b.y+b.h<=height+1,'visible controls');
            assert(visual.close.w>=43.99&&visual.close.h>=43.99);assert(visual.button.h>=43.99);
            assert.equal(visual.labels.MembershipResourcesHeading.text,'消耗资源');
            const wallet=await p.evaluate(()=>__project.game.economy.wallet);
            assert.equal(visual.labels.MembershipGoldValue.text,'0/'+wallet.gold);assert.equal(visual.labels.MembershipYuanbaoValue.text,'100/'+wallet.yuanbao);
            for(let i=0;i<4;i++)assert(visual.labels['MembershipAttribute-'+i].fontCss>=13.99,'readable comparison labels');
            assert.deepEqual(visual.gold.size,[92,92]);assert.deepEqual(visual.yuanbao.size,[92,92]);
            await p.screenshot({path:path.join(R,'after-'+name+'.png')});
            await click(p,'ModalClose');assert(!await p.evaluate(()=>__project.ui.membershipUpgrade.active));
            await p.evaluate(()=>__project.ui.close());await p.waitForFunction(()=>!__project.game.paused);assert.deepEqual(await allStorage(p),initial);
            await open(p,'navigation');await settled(p);assert(await p.evaluate(()=>__project.ui.membershipUpgrade.modal.enabled));
            await p.keyboard.press('Escape');assert(!await p.evaluate(()=>__project.ui.membershipUpgrade.active));assert.equal(await p.evaluate(()=>__project.ui.state.page),'shop');await p.keyboard.press('Escape');
            await p.evaluate(()=>{const m=__project.game.worldMap;m.open();m.select('centipede-cave');});await settled(p);
            const travel=await p.evaluate(()=>{const d=__project.game.worldMap.destination,walk=(n,name)=>n.name===name?n:n.children.map(c=>walk(c,name)).find(Boolean),frame=name=>{const n=walk(d.root,name),f=n.getComponent('cc.Sprite').spriteFrame;return{rect:[f.rect.x,f.rect.y,f.rect.width,f.rect.height],size:[n.getComponent('cc.UITransform').width,n.getComponent('cc.UITransform').height],texture:f.texture._uuid}};return{gold:frame('TravelGoldFrame'),yuanbao:frame('TravelYuanbaoFrame'),goldIcon:frame('TravelGoldIcon'),yuanbaoIcon:frame('TravelYuanbaoIcon')};});
            for(const key of['gold','yuanbao','goldIcon','yuanbaoIcon'])assert.deepEqual(visual[key],travel[key],'identical travel '+key);
            await p.keyboard.press('Escape');await p.keyboard.press('Escape');assert.deepEqual(await allStorage(p),initial);
            // Real transaction in a fresh browser context, followed by reload persistence.
            await seed(p,2,10000);await open(p);const before=await p.evaluate(()=>({wallet:__project.game.economy.wallet,next:__project.game.economy.nextMembership}));
            await click(p,'MembershipUpgradeAction');const after=await inspect(p);assert.equal(after.snapshot.level,3);assert.equal(after.snapshot.yuanbao,10000-before.next.yuanbao);
            assert.equal(after.labels['MembershipCurrent-2'].text,'+6%');assert.equal(after.labels['MembershipNext-2'].text,'+8%');assert(after.snapshot.noticeVisible);
            assert.equal(await p.evaluate(()=>__project.game.economy.wallet.gold),before.wallet.gold-before.next.gold);
            await p.screenshot({path:path.join(R,'upgraded-'+name+'.png')});const persisted=await allStorage(p);
            await p.reload();await ready(p);await settled(p);assert.deepEqual(await allStorage(p),persisted);assert.equal(await p.evaluate(()=>__project.game.economy.vip),3);
            await seed(p,3,0);await open(p);const poor=await allStorage(p);await click(p,'MembershipUpgradeAction');assert.deepEqual(await allStorage(p),poor);assert.equal((await inspect(p)).snapshot.notice,'钻石不足');
            await p.screenshot({path:path.join(R,'insufficient-'+name+'.png')});
            await seed(p,10,90000);await open(p);const capped=await allStorage(p);await click(p,'MembershipUpgradeAction');assert.deepEqual(await allStorage(p),capped);assert.equal((await inspect(p)).snapshot.level,10);
            await p.screenshot({path:path.join(R,'max-'+name+'.png')});
            await p.setViewportSize({width:width===320?390:320,height:568});await settled(p);const resized=await inspect(p);fs.writeFileSync(path.join(R,'resized-'+name+'.json'),JSON.stringify(resized,null,2));assert(resized.button.h>=43.99,JSON.stringify(resized.button));assert(resized.close.h>=43.99);
            await click(p,'ModalClose');await p.evaluate(()=>__project.ui.close());assert.deepEqual(await allStorage(p),capped);
            assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);results.push({width,height,visual,resourceArtMatchesTravel:true,upgradeAndReload:true,insufficientAtomic:true,maxAtomic:true,navigationAndNpc:true,resizeAndBack:true,errors,warnings});
            console.log('PASS '+name);await c.close();
        }
        fs.writeFileSync(path.join(R,'browser.json'),JSON.stringify({status:'pass',base,isolatedBrowser:true,userStorageAccessed:false,results},null,2));
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
