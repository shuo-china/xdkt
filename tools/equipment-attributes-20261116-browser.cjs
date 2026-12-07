const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const {items}=require('../assets/resources/data/backpack-catalog.json');

const origin=process.env.PROJECT_TEST_ORIGIN||'http://127.0.0.1:9400';
const screenshots=process.env.PROJECT_TEST_SCREENSHOTS;
const expected=items.map(({id,requiredLevel,attack,attributes})=>({id,requiredLevel,attack,attributes:attributes||{}}));

async function ready(page){
    await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economyReady&&window.__project.ui.phase==='ready',null,{timeout:90000});
}
async function paint(page){
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
async function tap(page,name,touch){
    await paint(page);
    const {x,y}=await page.evaluate(name=>{
        const {canvas}=window.__project.game;
        function find(node){
            if(!node.activeInHierarchy)return null;
            if(node.name===name)return node;
            for(const child of node.children){const match=find(child);if(match)return match;}
            return null;
        }
        const node=find(canvas);
        if(!node)throw new Error('Missing active '+name);
        const camera=canvas.getComponent('cc.Canvas').cameraComponent;
        const h=camera.orthoHeight*2,w=h*camera.camera.aspect;
        const rect=document.querySelector('canvas').getBoundingClientRect();
        return {x:rect.x+(node.worldPosition.x-canvas.worldPosition.x+w/2)*rect.width/w,
            y:rect.y+(canvas.worldPosition.y+h/2-node.worldPosition.y)*rect.height/h};
    },name);
    const {width,height}=page.viewportSize();
    assert.ok(x>=0&&x<width&&y>=0&&y<height,name+' offscreen '+JSON.stringify({x,y,width,height}));
    if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
}
async function capture(page,name){
    if(!screenshots)return;
    await paint(page);await page.screenshot({path:path.join(screenshots,name+'.png')});
}
async function rates(page){
    return page.evaluate(()=>{
        const a=window.__project.game.battle.characterAttributes;
        return [a.criticalRateBps,a.criticalDamageBps];
    });
}
async function stored(page){
    return page.evaluate(()=>{
        const e=window.__project.game.economy;
        // Reloading can flush accumulated play time and advance the save revision.
        const {revision,activePlayMs,lastClock,...progress}=JSON.parse(localStorage.getItem(e.key));
        return progress;
    });
}
function seedSave(){
    const g=window.__project.game,e=g.economy;
    if(e.key!=='project.qa.economy.v1')throw new Error('Expected isolated test storage');
    const p=new g.battle.progression.constructor();
    while(p.level<60)p.grant(p.requiredExperience);
    return e.transaction(save=>{
        save.experienceMilli=p.totalExperience*1000;save.gold=1000000;
        delete save.equipped.weapon;
        const catalogId=e.catalog.find(i=>i.name==='天龙圣剑').id;
        const kinds=['attack','defense','maxHp','criticalRateBps','criticalDamageBps','attackSpeedBps','monsterDamageBonusBps'];
        function add(lines,level=0){
            const draws=[[.2,.5,.8,.95][lines.length]];
            for(const [stat,valueRoll=.9999] of lines)draws.push((kinds.indexOf(stat)+.5)/kinds.length,valueRoll);
            const random=e.random;
            try{
                e.random=(state,key)=>key==='weaponAffixRng'?draws.shift():random.call(e,state,key);
                const item=e.addInstance(save,catalogId);
                if(draws.length)throw Error('Unused weapon draws');
                item.enhancement=level;
                return item.instanceId;
            }finally{e.random=random;}
        }
        return {
            plain:add([]),single:add([['criticalRateBps']]),double:add(Array(2).fill(['criticalRateBps'])),
            triple:add(Array(3).fill(['criticalRateBps'])),
            hybrid:add([['criticalRateBps'],['criticalRateBps'],['criticalDamageBps']],10),
            survival:add([['defense'],['maxHp'],['maxHp',0]]),
            speed:add(Array(3).fill(['attackSpeedBps'])),monster:add(Array(3).fill(['monsterDamageBonusBps']))
        };
    });
}
async function detail(page,id){
    await page.waitForFunction(id=>window.__project.ui.detailRoot.active&&window.__project.ui.state.detail?.itemId===id,id);
    return page.evaluate(()=>window.__project.ui.detail.snapshot().sections);
}
async function equipmentList(page){
    await page.waitForFunction(()=>{
        const ui=window.__project.ui;
        return ui.state.page==='equipment'&&!ui.state.detail&&ui.main.root.active;
    });
}
async function wear(page,touch,id,slot){
    await tap(page,'InventoryItem-'+id,touch);await detail(page,id);
    await tap(page,'EquipAction-'+slot,touch);await equipmentList(page);
    assert.equal(await page.evaluate(slot=>window.__project.store.get(slot)?.id,slot),id);
}
function basicValue(sections,key){return sections.basic.find(row=>row.key===key)?.value;}

// Read live sprite identities and their screen coordinates, including clipped or recycled grid cells.
async function jadeView(page,id,detailOpen){
    return page.evaluate(({id,detailOpen})=>{
        const {game,ui}=window.__project,modal=ui.detail;
        const canvas=game.canvas,camera=canvas.getComponent('cc.Canvas').cameraComponent;
        const height=2*camera.orthoHeight,width=height*camera.camera.aspect;
        const surface=document.querySelector('canvas').getBoundingClientRect();
        function rect(node){
            if(!node?.activeInHierarchy)return null;
            const t=node.getComponent('cc.UITransform'),p=node.worldPosition,s=node.worldScale;
            return {x:surface.x+(p.x-canvas.worldPosition.x+width/2-t.width*s.x*t.anchorX)*surface.width/width,
                y:surface.y+(canvas.worldPosition.y+height/2-p.y-t.height*s.y*(1-t.anchorY))*surface.height/height,
                width:t.width*s.x*surface.width/width,height:t.height*s.y*surface.height/height};
        }
        const tile=detailOpen?modal.cell.root:ui.grid.cells.find(c=>c.item?.id===id&&c.root.activeInHierarchy)?.root;
        if(!tile)throw Error('Missing visible weapon '+id);
        const mount=tile.getChildByName('WeaponAffixMount'),shown=mount?.activeInHierarchy;
        const sprite=shown?mount.getComponent('cc.Sprite').spriteFrame:null;
        const count=shown?[1,2,3].find(n=>modal.skin.frames['weapon-affix-mount-'+n]===sprite):0;
        const heading=detailOpen?modal.attributeContent.getChildByName('DetailSectionHeading-additional'):null;
        const headingIcons=detailOpen?modal.attributeContent.children.filter(n=>n.activeInHierarchy&&
            (n.name==='DetailSectionAccent-additional'||n.name.startsWith('DetailAffixJade-'))):[];
        return {count,tile:rect(tile),mount:rect(mount),level:rect(tile.getChildByName('EnhancementLevel')),
            panel:detailOpen?rect(modal.root):null,
            headingText:heading?.activeInHierarchy?heading.getComponent('cc.Label').string:null,headingIcons:headingIcons.length,
            emptyText:detailOpen?modal.attributeContent.getChildByName('DetailAffixEmpty')?.getComponent('cc.Label')?.string:null,
            hasHeading:!!heading?.activeInHierarchy};
    },{id,detailOpen});
}

async function fieldHits(page,width){
    await page.goto(new URL('/?test=1&map=squareForest',origin).href);await ready(page);
    assert.deepEqual(await rates(page),[600,21000]);
    await page.evaluate(()=>{
        const g=window.__project.game,b=g.battle,h=b.hero;
        g.paused=true;
        const nearest=b.units.filter(u=>u.id!==h.id&&u.hp>0)
            .sort((a,c)=>Math.hypot(a.x-h.x,a.y-h.y)-Math.hypot(c.x-h.x,c.y-h.y))[0];
        nearest.x=h.x+1;nearest.y=h.y;nearest.maxHp=nearest.hp=100000;
        h.target=nearest.id;b.gongshaEnabled=false;b.cishaEnabled=false;
        for(const skill of Object.keys(b.enabled))b.enabled[skill]=false;
        g.updateWorld(1);
    });
    const results=[];
    for(const kind of ['ordinary','blocked','critical']){
        const hit=await page.evaluate(kind=>{
            const g=window.__project.game,b=g.battle,h=b.hero,t=b.units[h.target];
            g.updateWorld(1);b.events.length=0;b.bullets.length=0;
            h.castPhase='none';h.nextAttackAt=undefined;h.lastAttackAt=undefined;
            let draws=0;
            // The two separate +3% lines share one 6% threshold on each target.
            b.random=()=>{
                draws++;
                if(draws===3)return kind==='critical' ? 0.0599 : 0.06;
                return .5;
            };
            const previous=t.hp;
            b.startAttack(h,t);
            const defense=kind==='blocked'?10000:Math.max(0,h.castAttack-42);
            t.defenseRange=[defense,defense];
            b.updateCast(h,h.timer);
            const bullet=b.bullets[0];
            if(!bullet)throw new Error('No bullet after windup');
            for(let i=0;i<240&&b.updateBullet(bullet,b.stepMs);i++){}
            const hit=b.events.find(e=>e.type==='hit'&&e.target===t.id);
            if(!hit)throw new Error('Attack missed the test target');
            g.consumeEvents();g.updateWorld(.10);
            const label=g.floats.filter(f=>!f.hit).at(-1)?.node.getComponent('cc.Label');
            if(!label)throw new Error('No rendered damage label');
            return {kind,draws,swing:h.castAttack,defense,amount:hit.amount,delta:previous-t.hp,critical:hit.critical,
                text:label.string,tint:label.color.toHEX().toLowerCase(),size:label.fontSize,bitmap:label.font===g.combatFont};
        },kind);
        assert.equal(hit.critical,kind==='critical');
        const plain=Math.max(0,hit.swing-hit.defense);
        assert.equal(hit.amount,kind==='critical'?Math.floor(plain*21000/10000):plain);
        if(kind==='critical')assert.equal(hit.amount,88,'42 base damage at 210%');
        assert.equal(hit.delta,hit.amount);
        assert.equal(hit.text,kind==='blocked'?'MISS':String(hit.amount));
        assert.equal(hit.tint,kind==='critical'?'ffcf56':'fdf9fd');
        assert.equal(hit.size,kind==='blocked'?18:kind==='critical'?26:28);
        assert.equal(hit.draws,kind==='blocked'?2:3);
        assert.equal(hit.bitmap,true);
        if(kind==='critical')await capture(page,width+'-critical-hit');
        results.push(hit);
    }
    return results;
}

async function verify(browser,width,height){
    const touch=width<=390,context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    try{
        const page=await context.newPage(),errors=[];
        page.setDefaultTimeout(20000);
        page.on('pageerror',e=>errors.push(e.message));
        page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
        page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
        await page.goto(new URL('/?map=mengzhong&test=1',origin).href);await ready(page);
        assert.deepEqual(await page.evaluate(()=>window.__project.game.economy.catalog.map(({id,requiredLevel,attack,attributes})=>
            ({id,requiredLevel,attack,attributes:attributes||{}}))),expected);
        const ids=await page.evaluate(seedSave),rolled=await stored(page);
        await page.reload();await ready(page);
        assert.deepEqual(await stored(page),rolled);
        assert.deepEqual(await rates(page),[0,20000]);
        await tap(page,'BottomNav-equipment',touch);await equipmentList(page);
        await tap(page,'Category-weapon',touch);
        const inspect=async id=>{await tap(page,'InventoryItem-'+id,touch);return detail(page,id);};
        await paint(page);await capture(page,width+'-affix-grid');
        const cases=[ids.plain,ids.single,ids.double,ids.triple],jade=[];
        let triple;
        for(const [count,id] of cases.entries()){
            const grid=await jadeView(page,id,false);assert.equal(grid.count,count);
            const sections=await inspect(id);await paint(page);
            const detail=await jadeView(page,id,true);
            assert.equal(detail.count,count);assert.equal(detail.headingIcons,0);
            assert.equal(detail.headingText,count?'极品属性':null);assert.equal(detail.emptyText,undefined);
            assert.equal(sections.additional.length,count);assert.equal(basicValue(sections,'attack'),'10-52');
            for(const view of [grid,detail]){
                if(!count){assert.equal(view.mount,null);continue;}
                const {tile,mount}=view;
                assert(mount.x>=tile.x&&mount.x+mount.width<=tile.x+tile.width);
                assert(mount.y>tile.y+tile.height*.70&&mount.y+mount.height<=tile.y+tile.height);
            }
            await capture(page,width+'-affix-'+count);
            jade.push({count,grid,detail});
            if(count===3)triple=sections;
            else {await page.keyboard.press('Escape');await equipmentList(page);}
        }
        if(screenshots)await fs.writeFile(path.join(screenshots,width+'-affix-layout.json'),JSON.stringify(jade,null,2));
        assert.equal(triple.basic.length,1);
        assert.deepEqual(triple.additional,Array.from({length:3},()=>({key:'criticalRateBps',label:'暴击率',value:'3.0%'})));
        const rendered=await page.evaluate(()=>window.__project.ui.detail.attributeContent.children
            .filter(n=>n.activeInHierarchy&&n.name.startsWith('DetailValue-additional-criticalRateBps'))
            .map(n=>[n.getComponent('cc.Label').string,n.worldPosition.y]));
        assert.equal(rendered.length,3);assert(rendered.every(r=>r[0]==='3.0%'));assert.equal(new Set(rendered.map(r=>r[1])).size,3);
        await capture(page,width+'-three-critical-lines');
        await tap(page,'EquipAction-weapon',touch);await equipmentList(page);
        assert.deepEqual(await rates(page),[900,20000]);
        assert.equal(await page.evaluate(()=>window.__project.ui.worn.find(row=>row.slot==='weapon').cell.root
            .getChildByName('WeaponAffixMount').getComponent('cc.Sprite').spriteFrame===window.__project.ui.detail.skin.frames['weapon-affix-mount-3']),true);
        const survival=await inspect(ids.survival);
        assert.deepEqual(survival.additional.map(row=>row.value),['5-10','120','2']);
        await tap(page,'EquipAction-weapon',touch);await equipmentList(page);
        const attributes=()=>page.evaluate(()=>window.__project.game.battle.characterAttributes);
        const wearing=await attributes();
        await tap(page,'Worn-weapon',touch);await detail(page,ids.survival);
        await tap(page,'EquipAction-weapon',touch);await equipmentList(page);
        const bare=await attributes();
        assert.equal(wearing.maxHp-bare.maxHp,122);assert.deepEqual(wearing.defenseRange.map((x,i)=>x-bare.defenseRange[i]),[5,10]);
        const speedDetail=await inspect(ids.speed);
        assert.deepEqual(speedDetail.basic.map(row=>row.key),['attack']);
        assert.deepEqual(speedDetail.additional,Array.from({length:3},()=>({key:'attackSpeedBps',label:'攻击速度',value:'3.0%'})));
        const icons=await page.evaluate(()=>{
            const modal=window.__project.ui.detail;
            return modal.attributeContent.children.filter(n=>n.activeInHierarchy&&n.name==='DetailStatIcon-additional-attackSpeedBps')
                .map(n=>n.getChildByName(n.name+'Pixels')?.getComponent('cc.Sprite').spriteFrame===modal.skin.frames['stat-approved-attackSpeed']);
        });
        assert.deepEqual(icons,[true,true,true]);
        assert.equal((await jadeView(page,ids.speed,true)).count,3);
        await capture(page,width+'-speed-detail');await tap(page,'EquipAction-weapon',touch);await equipmentList(page);
        const faster=await attributes();
        assert(Math.abs(bare.attackIntervalMs/faster.attackIntervalMs-1.09)<1e-9);
        assert.deepEqual(await rates(page),[bare.criticalRateBps,bare.criticalDamageBps]);
        await page.evaluate(()=>window.__project.ui.close());
        await tap(page,'BottomNav-character',touch);await page.waitForFunction(()=>window.__project.ui.state.page==='character');
        const displayed=await page.evaluate(()=>{
            const panel=window.__project.ui.character;panel.scroll.scrollToBottom(0);
            return panel.rows.find(row=>row.key==='attackSpeed').value.string;
        });
        assert.equal(displayed,'109%');
        await capture(page,width+'-speed-character');
        const withSpeed=await stored(page);await page.reload();await ready(page);
        assert.deepEqual(await stored(page),withSpeed);assert.equal((await attributes()).attackIntervalMs,faster.attackIntervalMs);
        await tap(page,'BottomNav-equipment',touch);await equipmentList(page);await tap(page,'Category-weapon',touch);
        const monsterDetail=await inspect(ids.monster);
        assert.deepEqual(monsterDetail.basic.map(r=>r.key),['attack']);
        assert.deepEqual(monsterDetail.additional,Array(3).fill({key:'monsterDamageBonusBps',label:'对怪增伤',value:'5.0%'}));
        await capture(page,width+'-monster-damage-detail');
        await tap(page,'EquipAction-weapon',touch);await equipmentList(page);
        assert.equal((await attributes()).monsterDamageBonusBps,bare.monsterDamageBonusBps+1500);
        await page.evaluate(()=>window.__project.ui.close());await tap(page,'BottomNav-character',touch);
        await page.waitForFunction(()=>window.__project.ui.state.page==='character');
        const shown=await page.evaluate(()=>{
            const panel=window.__project.ui.character;panel.scroll.scrollToBottom(0);
            return panel.rows.find(r=>r.key==='monsterDamage').value.string;
        });
        assert.equal(shown,'+15%');await capture(page,width+'-monster-damage-character');
        await page.reload();await ready(page);
        assert.equal((await attributes()).monsterDamageBonusBps,bare.monsterDamageBonusBps+1500);
        await tap(page,'BottomNav-equipment',touch);await equipmentList(page);await tap(page,'Category-weapon',touch);
        await wear(page,touch,ids.hybrid,'weapon');assert.deepEqual(await rates(page),[600,21000]);
        assert.equal((await attributes()).monsterDamageBonusBps,bare.monsterDamageBonusBps);
        assert.equal((await attributes()).attackIntervalMs,bare.attackIntervalMs);
        await tap(page,'Worn-weapon',touch);await detail(page,ids.hybrid);
        const upgraded=await jadeView(page,ids.hybrid,true);
        assert.equal(upgraded.count,3);assert(upgraded.level.y+upgraded.level.height<upgraded.mount.y);
        await page.keyboard.press('Escape');await equipmentList(page);
        await page.evaluate(()=>window.__project.ui.showEquipmentEnhancement());
        await tap(page,'EnhancementItem-'+ids.triple,touch);
        const enhancement=()=>page.evaluate(()=>{
            const p=window.__project.ui.enhancementPanel;
            return [p.currentRows,p.nextRows].map(rows=>rows.map(label=>label.string));
        });
        assert.deepEqual(await enhancement(),[['基本攻击 10-52'],['基本攻击 11-57']]);
        await tap(page,'EquipmentEnhance',touch);
        await page.waitForFunction(id=>window.__project.game.economy.ownedItem(id).detail.enhancementLevel===1,ids.triple);
        assert.deepEqual(await enhancement(),[['基本攻击 11-57'],['基本攻击 12-62']]);
        const fixed=await page.evaluate(id=>window.__project.game.economy.ownedItem(id).attributes,ids.triple);
        assert.equal(fixed.criticalRateBps,900);await capture(page,width+'-enhancement');
        assert.deepEqual(await page.evaluate(()=>{
            const p=window.__project.ui.enhancementPanel;
            return [p.identity,p.nextIdentity].map(cell=>cell.root.getChildByName('WeaponAffixMount').getComponent('cc.Sprite').spriteFrame===p.skin.frames['weapon-affix-mount-3']);
        }),[true,true]);
        await page.evaluate(()=>{const ui=window.__project.ui;ui.close();ui.openTownFunction('recycle',{origin:'npc'});});
        await tap(page,'RecycleItem-'+ids.triple,touch);
        assert.equal(await page.evaluate(id=>{
            const p=window.__project.ui.recyclePanel,row=p.cells.find(r=>r.cell.item?.id===id);
            const mount=row.cell.root.getChildByName('WeaponAffixMount');
            return p.model.has(id)&&mount.getComponent('cc.Sprite').spriteFrame===p.skin.frames['weapon-affix-mount-3']
                &&row.check.getComponent('cc.Sprite').spriteFrame===p.art.frames.checked;
        },ids.triple),true);
        await tap(page,'RecycleItem-'+ids.triple,touch);
        await page.evaluate(()=>{window.__project.ui.close();});
        await tap(page,'BottomNav-character',touch);
        await page.waitForFunction(()=>window.__project.ui.state.page==='character');
        const visible=await page.evaluate(()=>{
            const panel=window.__project.ui.character;panel.scroll.scrollToBottom(0);
            return panel.rows.filter(r=>r.key==='critical'||r.key==='criticalDamage').map(r=>r.value.string);
        });
        assert.deepEqual(visible,['6%','210%']);await capture(page,width+'-character');
        await page.evaluate(()=>{const ui=window.__project.ui;ui.close();ui.openEquipmentShop('weapon');});
        const axe=await page.evaluate(()=>{
            const {game,ui}=window.__project,shop=ui.equipmentShop;
            const id=game.economy.catalog.find(item=>item.name==='青铜斧').id;
            const row=shop.rows.find(n=>n.name==='ShopItem-'+id),offset=shop.scroll.getScrollOffset();
            const halfHeight=shop.root.getComponent('cc.UITransform').height/2;
            offset.y=Math.min(shop.scroll.getMaxScrollOffset().y,Math.max(0,-row.position.y-halfHeight));
            shop.scroll.scrollToOffset(offset,0);return id;
        });
        await tap(page,'ShopItem-'+axe,touch);const shop=await detail(page,axe);
        assert.equal(shop.requiredLevel,13);assert.equal(basicValue(shop,'attack'),'0-15');
        assert.equal(basicValue(shop,'criticalRateBps'),undefined);assert.deepEqual(shop.additional,[]);
        const preview=await jadeView(page,axe,true);assert.equal(preview.count,0);assert.equal(preview.hasHeading,false);
        await tap(page,'ShopDetailPurchase',touch);
        await page.waitForFunction(()=>window.__project.game.economy.ownedItems.some(i=>i.name==='青铜斧'));
        const purchased=await page.evaluate(()=>{
            const e=window.__project.game.economy;
            return e.snapshot.instances.find(i=>i.catalogId===e.catalog.find(x=>x.name==='青铜斧').id);
        });
        assert(purchased.shopPurchased&&Array.isArray(purchased.weaponAffixes)&&purchased.weaponAffixes.length<=3);
        const saved=await stored(page);
        await page.reload();await ready(page);assert.deepEqual(await stored(page),saved);
        assert.deepEqual(await rates(page),[600,21000]);
        const hits=await fieldHits(page,width);
        assert.deepEqual(errors,[]);
        console.log('PASS Chrome',width+'x'+height,new URL(page.url()).pathname,JSON.stringify(hits));
    }finally{await context.close();}
}
(async()=>{
    if(screenshots)await fs.mkdir(screenshots,{recursive:true});
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{for(const [width,height] of [[390,844],[320,568],[1280,900]])await verify(browser,width,height);}
    finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
