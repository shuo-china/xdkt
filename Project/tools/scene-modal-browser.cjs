const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const ROOT=path.resolve(__dirname,'..'),REV='scene-modal-template-topheroes-20261113',REPORT=path.join(ROOT,'reports',REV);
const phase=process.argv[2]||'after',base=process.env.MODAL_QA_URL||'http://127.0.0.1:9400';
const expectedWorld=JSON.parse(fs.readFileSync(path.join(ROOT,'assets/resources/data/mengzhong-world-map.json'),'utf8'));
fs.mkdirSync(path.join(REPORT,phase),{recursive:true});
const sizes=[[1280,900],[390,844],[320,844],[320,568]];
let browser;
async function ready(p){await p.waitForFunction(()=>window.__demoReady&&window.__project?.ui);}
async function settled(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await p.waitForTimeout(120);}
async function graph(p){return p.evaluate(()=>{
    const ui=__project.ui,out=[],round=n=>Math.round(n*1e5)/1e5;
    const roots=[ui.root,ui.detailRoot,ui.replacement?.root,ui.bloodstoneUpgrade?.root,ui.membershipUpgrade?.root,ui.enhancementPanel?.root,ui.recyclePanel?.root,ui.backpack?.detailRoot];
    const walk=(n,parent)=>{if(!n?.activeInHierarchy||n.name==='ModalTemplate')return;
        const key=parent+'/'+n.name,t=n.getComponent('cc.UITransform'),s=n.getComponent('cc.Sprite'),l=n.getComponent('cc.Label');
        const row={key,p:[n.position.x,n.position.y].map(round),scale:[n.scale.x,n.scale.y].map(round)};
        if(t)row.size=[t.width,t.height].map(round);
        if(s?.spriteFrame){const f=s.spriteFrame;row.sprite={enabled:s.enabled,type:s.type,rect:[f.rect.x,f.rect.y,f.rect.width,f.rect.height],insets:[f.insetLeft,f.insetRight,f.insetTop,f.insetBottom]};}
        if(l)row.label={text:l.string,size:l.fontSize,color:l.color.toHEX()};
        if(!/Spine|Shadow|PreviewActor|PreviewBody/.test(n.name))out.push(row);
        if(/CharacterPreview|Spine/.test(n.name))return;for(const child of n.children)walk(child,key);
    };for(const n of roots)walk(n,'');return out.sort((a,b)=>a.key.localeCompare(b.key));
});}
async function capture(p,key,width,height,results){
    await settled(p);const g=await graph(p),name=width+'x'+height+'-'+key;
    const file=path.join(REPORT,phase,name+'.json');fs.writeFileSync(file,JSON.stringify(g,null,2));
    await p.screenshot({path:path.join(REPORT,phase,name+'.png')});
    if(phase==='after'&&key!=='nav-detail'){
        const prior=JSON.parse(fs.readFileSync(path.join(REPORT,'before',name+'.json'),'utf8'));
        assert.deepEqual(g,prior,'Navigation flow changed: '+name);
    }
    results.push({key,graphNodes:g.length});
}
async function nav(p,page){await p.evaluate(page=>__project.game.openNavigationPage(page),page);await p.waitForFunction(()=>__project.ui.phase==='ready');await settled(p);}
async function clickNode(p,name){
    const point=await p.evaluate(name=>{
        const g=__project.game,find=n=>{if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const r=find(c);if(r)return r;}return null;},n=find(g.hud);
        if(!n)throw new Error('Missing active node '+name);
        const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.getElementById('GameCanvas').getBoundingClientRect();
        return{x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
    },name);await p.mouse.click(point.x,point.y);await settled(p);
}
module.exports={ready,settled,graph,nav,clickNode};
if(require.main===module)(async()=>{
    browser=await chromium.launch({channel:'chrome',headless:true});const viewports=[],errors=[],warnings=[];
    for(const [width,height]of sizes){
        const c=await browser.newContext({viewport:{width,height}}),p=await c.newPage(),rows=[];
        p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='warning')warnings.push(m.text());if(m.type()==='error')errors.push(m.text());});
        await p.goto(base+'/?map=mengzhong');await ready(p);
        const saved=await p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
        for(const page of ['character','equipment','skills','backpack','shop']){
            await nav(p,page);await capture(p,'nav-'+page,width,height,rows);await p.evaluate(()=>__project.ui.close());
        }
        await nav(p,'equipment');await p.evaluate(()=>{const ui=__project.ui;ui.showDetail(ui.equipment.get('weapon'),'weapon');});await capture(p,'nav-detail',width,height,rows);
        if(phase==='before'&&await p.evaluate(()=>!!__project.ui.replacement)){
            await p.evaluate(()=>{const ui=__project.ui;ui.replacement.show('weapon',__project.game.battle.attributeProfile);ui.layout();});
            await capture(p,'nav-replacement',width,height,rows);
        }
        await p.evaluate(()=>__project.ui.close());
        await nav(p,'equipment');await p.evaluate(()=>{const ui=__project.ui;ui.showDetail(ui.equipment.get('bloodstone'),'bloodstone');ui.showBloodstoneUpgrade();});await capture(p,'nav-bloodstone',width,height,rows);await p.evaluate(()=>__project.ui.close());
        await nav(p,'shop');await p.evaluate(()=>__project.ui.showMembershipUpgrade());await capture(p,'nav-membership',width,height,rows);await p.evaluate(()=>__project.ui.close());
        await nav(p,'equipment');await p.evaluate(()=>__project.ui.showEquipmentEnhancement());await capture(p,'nav-enhancement',width,height,rows);
        await p.evaluate(()=>{const panel=__project.ui.enhancementPanel;panel.select(panel.model.visible[0].id);});await capture(p,'nav-enhancement-detail',width,height,rows);await p.evaluate(()=>__project.ui.close());
        await nav(p,'equipment');await p.evaluate(()=>__project.ui.showEquipmentRecycle());await capture(p,'nav-recycle',width,height,rows);await p.evaluate(()=>__project.ui.close());
        await nav(p,'backpack');await p.evaluate(()=>{const b=__project.ui.backpack;b.showDetail(b.stacks[0].item);});await capture(p,'nav-backpack-detail',width,height,rows);await p.evaluate(()=>__project.ui.close());
        if(phase==='after'){
            for(const id of ['north','east','west','south','tailor','jeweller','weapons']){
                assert(await p.evaluate(id=>__project.game.npcDialogue.open(id),id));await p.waitForFunction(()=>__project.ui.phase==='ready');
                await p.waitForFunction(()=>!__project.ui.enhancementLoading&&!__project.ui.recycleLoading);await settled(p);
                const info=await p.evaluate(()=>{
                    const ui=__project.ui,g=__project.game,found=[];
                    const walk=n=>{if(!n.activeInHierarchy)return;if(n.name==='ModalClose'){
                        const t=n.getComponent('cc.UITransform'),r=t.getBoundingBoxToWorld(),cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,css=document.getElementById('GameCanvas').getBoundingClientRect();
                        found.push({x:css.x+(r.x-g.canvas.worldPosition.x+w/2)*css.width/w,y:css.y+(g.canvas.worldPosition.y+h/2-r.y-r.height)*css.height/h,width:r.width*css.width/w,height:r.height*css.height/h});}
                        for(const c of n.children)walk(c);};walk(g.hud);return{origin:ui.presentation.origin,paused:g.paused,closes:found};
                });
                assert.equal(info.origin,'npc');assert(info.paused);assert(info.closes.length>0,'No close: '+id);
                const close=info.closes.at(-1);assert.equal(info.closes.length,1,'Multiple exposed frames: '+id);assert(close.width>=43.99&&close.height>=43.99,JSON.stringify({width,height,id,info}));assert(close.y>=0&&close.y+close.height<=height+1);
                await p.screenshot({path:path.join(REPORT,phase,width+'x'+height+'-npc-'+id+'.png')});
                await p.mouse.click(close.x+close.width/2,close.y+close.height/2);await settled(p);
                await p.evaluate(()=>__project.ui.close());await p.waitForFunction(()=>!__project.game.paused);
                rows.push({npc:id,...info});
            }
            await nav(p,'equipment');await capture(p,'nav-equipment',width,height,[]);await p.evaluate(()=>__project.ui.close());
            await nav(p,'equipment');await p.evaluate(()=>__project.ui.showEquipmentEnhancement());await capture(p,'nav-enhancement',width,height,rows);
            await p.evaluate(()=>{const panel=__project.ui.enhancementPanel;panel.select(panel.model.visible[0].id);});await capture(p,'nav-enhancement-detail',width,height,rows);await p.evaluate(()=>__project.ui.close());
            await nav(p,'shop');await p.evaluate(()=>__project.ui.showMembershipUpgrade());await capture(p,'nav-membership',width,height,rows);await p.evaluate(()=>__project.ui.close());
            await nav(p,'equipment');await p.evaluate(()=>{const ui=__project.ui;ui.showDetail(ui.equipment.get('bloodstone'),'bloodstone');ui.showBloodstoneUpgrade();});await capture(p,'nav-bloodstone',width,height,rows);await p.evaluate(()=>__project.ui.close());
            await nav(p,'equipment');await p.evaluate(()=>__project.ui.showEquipmentRecycle());await capture(p,'nav-recycle',width,height,rows);await p.evaluate(()=>__project.ui.close());
            await p.locator('#project-map-selection button').click();await p.locator('#project-map-dialog').waitFor({state:'visible'});
            const links=p.locator('#project-map-dialog a');assert.equal(await links.count(),8);
            await p.screenshot({path:path.join(REPORT,phase,width+'x'+height+'-map-selection.png')});
            await p.locator('.modal-map-close').click();await p.waitForFunction(()=>!__project.game.paused);
            assert(await p.evaluate(()=>__project.game.worldMap.open()));await settled(p);await p.screenshot({path:path.join(REPORT,phase,width+'x'+height+'-world-map-preserved.png')});
            assert.equal(await p.evaluate(()=>__project.game.worldMap.catalog.revision),expectedWorld.revision);await p.keyboard.press('Escape');await p.waitForFunction(()=>!__project.game.paused);
        }
        assert.equal(await p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))),saved,'Storage changed');
        await p.reload();await ready(p);assert.equal(await p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)]))),saved);
        viewports.push({width,height,rows,allStorageBytesUnchanged:true});await c.close();
    }
    assert.deepEqual(errors,[]);fs.writeFileSync(path.join(REPORT,'browser-'+phase+'.json'),JSON.stringify({status:'pass',base,viewports,errors,warnings},null,2));await browser.close();console.log('PASS '+phase+': '+viewports.length+' viewports, navigation graphs, NPC shells, map/close/storage checks; warnings='+warnings.length);
})().catch(async error=>{console.error(error);await browser?.close();process.exitCode=1;});
