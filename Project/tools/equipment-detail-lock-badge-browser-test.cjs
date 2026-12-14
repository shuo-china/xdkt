
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const url=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';

async function verify(browser,width,height){
    const touch=width<720;
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    try{
        const page=await context.newPage(),errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        const entry=new URL(url);entry.searchParams.set('map','mengzhong');entry.searchParams.set('test','1');
        await page.goto(entry.href);
        await page.waitForFunction(()=>window.__demoReady&&__project.game.economyReady,null,{timeout:65000});
        async function click(name){
            await page.waitForFunction(name=>{
                const find=n=>n.activeInHierarchy&&(n.name===name||n.children.some(find));
                return find(__project.game.canvas);
            },name,{timeout:10000});
            const [x,y]=await page.evaluate(name=>{
                const find=n=>n.activeInHierarchy&&(n.name===name?n:n.children.map(find).find(Boolean));
                const game=__project.game,canvas=document.querySelector('#GameCanvas'),r=canvas.getBoundingClientRect();
                const p=game.canvas.getComponent('cc.Canvas').cameraComponent.worldToScreen(find(game.canvas).worldPosition);
                return [r.left+p.x*r.width/canvas.width,r.bottom-p.y*r.height/canvas.height];
            },name);
            if(touch)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
        }
        const id=await page.evaluate(()=>{
            const e=__project.game.economy,base=e.catalog.find(i=>i.kind==='weapon'&&i.id!==e.snapshot.equipped.weapon);
            return e.transaction(s=>e.addInstance(s,base.id).instanceId);
        });
        const entryName='InventoryItem-'+id;
        const badge=async(name,active)=>{
            await page.waitForFunction(({name,active})=>{
                const find=n=>n.activeInHierarchy&&(n.name===name?n:n.children.map(find).find(Boolean));
                const node=find(__project.game.canvas)?.getChildByName('EquipmentLocked');
                return node&&node.activeInHierarchy===active;
            },{name,active},{timeout:10000});
            return page.evaluate(name=>{
                const find=n=>n.activeInHierarchy&&(n.name===name?n:n.children.map(find).find(Boolean));
                const root=find(__project.game.canvas),lock=root.getChildByName('EquipmentLocked');
                const size=root.getComponent('cc.UITransform').width,box=lock.getComponent('cc.UITransform');
                return {sameArt:lock.getComponent('cc.Sprite').spriteFrame===__project.ui.skin.frames['gear-lock'],
                    x:lock.position.x/size,y:lock.position.y/size,w:box.width/size,h:box.height/size};
            },name);
        };
        await click('BottomNav-equipment');
        await click('Category-weapon');
        const bag=await badge(entryName,false);
        assert.ok(bag.sameArt&&bag.x<0&&bag.y>0);
        await click(entryName);
        const before=await badge('DetailItem',false);
        assert.ok(before.sameArt);
        for(const k of ['x','y','w','h'])assert.ok(Math.abs(before[k]-bag[k])<1e-5,k);
        await click('DetailEquipmentLock');
        assert.deepEqual(await badge('DetailItem',true),before);
        const out=process.env.PROJECT_TEST_SCREENSHOTS;
        if(out&&width===390){
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
            await page.screenshot({path:path.join(out,'equipment-detail-locked.png')});
        }
        await page.evaluate(()=>__project.ui.back());
        assert.deepEqual(await badge(entryName,true),bag);
        await click(entryName);
        assert.deepEqual(await badge('DetailItem',true),before);
        await click('DetailEquipmentLock');
        assert.deepEqual(await badge('DetailItem',false),before);
        await page.evaluate(()=>__project.ui.back());
        assert.deepEqual(await badge(entryName,false),bag);
        assert.deepEqual(errors,[]);
        console.log('PASS',width,height,'shared lock art, normalized geometry, lock/unlock and reopen');
    }finally{await context.close();}
}
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        for(const size of [[320,568],[390,844],[1280,900]])await verify(browser,...size);
    }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});

