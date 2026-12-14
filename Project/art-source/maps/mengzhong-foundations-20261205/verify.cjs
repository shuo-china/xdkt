const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../../..');
const out = path.resolve(root, '../outputs', path.basename(__dirname));
const before = require('./baseline-map.json');
const after = require('./installed-map.json');
const changes = require(path.join(out, 'patch-report.json'));
const services = require('../../../assets/resources/data/mengzhong-npcs.json').npcs;

require.extensions['.ts'] = (module, file) => module._compile(ts.transpileModule(
    fs.readFileSync(file, 'utf8'),
    {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020}},
).outputText, file);

function native() {
    const {Battle} = require('../../../assets/scripts/Battle.ts');
    const combat = require('../../../assets/resources/data/original.json');
    const {revision, scene, ...gameplay} = after;
    const {revision: oldRevision, scene: oldScene, ...oldGameplay} = before;
    assert.deepEqual(gameplay, oldGameplay);
    assert.deepEqual(scene.floorChunks, oldScene.floorChunks);
    assert.deepEqual(scene.props, oldScene.props.filter(p => p.role !== 'npc'));
    for (const key of Object.keys(oldScene.assets)) {
        if (changes.removedNpcs.includes(key)) assert.equal(scene.assets[key], undefined);
        else if (!(key in changes.art)) assert.deepEqual(scene.assets[key], oldScene.assets[key]);
        else {
            assert.equal(scene.assets[key].width, oldScene.assets[key].width);
            assert.equal(scene.assets[key].height, oldScene.assets[key].height);
        }
    }
    const battle = new Battle(combat, after);
    const {columns, rows, originX, originY, cellWidth, cellHeight} = after.collisionGrid;
    const radius = battle.hero.radius;
    const at = id => ({x:originX+(id%columns+.5)*cellWidth,y:originY-(Math.floor(id/columns)+.5)*cellHeight});
    const walkable = new Uint8Array(columns*rows);
    for(let id=0;id<walkable.length;id++) {
        const p=at(id);
        walkable[id]=battle.canOccupy(p.x,p.y,radius);
    }
    const spawn=after.heroSpawn;
    const spawnCell=Math.floor((originY-spawn.y)/cellHeight)*columns+Math.floor((spawn.x-originX)/cellWidth);
    const reached=new Set([spawnCell]), queue=[spawnCell];
    assert.ok(walkable[spawnCell]);
    for(let i=0;i<queue.length;i++) {
        const id=queue[i], p=at(id), c=id%columns, r=Math.floor(id/columns);
        for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            if(c+dx<0||c+dx>=columns||r+dy<0||r+dy>=rows)continue;
            const next=id+dx+dy*columns;
            if(!walkable[next]||reached.has(next))continue;
            const q=at(next);
            if(!battle.canOccupy((p.x+q.x)*.5,(p.y+q.y)*.5,radius))continue;
            reached.add(next);
            queue.push(next);
        }
    }
    assert.equal(walkable.reduce((sum,cell)=>sum+cell,0), reached.size);
    fs.writeFileSync(path.join(out,'native.json'), JSON.stringify({revision, oldRevision, radius,
        connectedStandCells: reached.size, npcCount: scene.props.filter(p=>p.role==='npc').length}, null, 2));
    console.log('Native map:', reached.size, 'reachable standing cells.');
}

const ready = page => page.waitForFunction(() => window.__demoReady && __project.game.map.id === 'mengzhong' &&
    __project.ui.phase === 'ready' && document.querySelector('#game-loading')?.hidden !== false, null, {timeout:90000});
const stable = page => page.waitForFunction(() => {
    const s=__project.game.sharedMapScene;
    return !s.pending&&s.committed===s.wanted&&!s.waitingForView;
});

async function tap(page, type, id, withTouch) {
    const point = await page.evaluate(({type,id}) => {
        const g=__project.game, m=g.worldMap, target=g.npcDialogue?.targets.find(t=>t.npc.id===id);
        const node = ({
            facade:()=>target.additionalHits[0], portal:()=>m.bubble,
            marker:()=>m.markers.find(marker=>marker.region.id===id).node,
            confirm:()=>m.destination.confirmButton, return:()=>g.returnToTown.root,
        })[type]();
        if(!node?.activeInHierarchy)throw new Error('Inactive '+type+' '+id);
        const canvas=document.querySelector('#GameCanvas'), r=canvas.getBoundingClientRect();
        const camera=g.canvas.getComponent('cc.Canvas').cameraComponent;
        const p=camera.worldToScreen(node.worldPosition);
        return [r.left+p.x*r.width/canvas.width,r.bottom-p.y*r.height/canvas.height];
    }, {type,id});
    assert.ok(point[0]>0&&point[0]<page.viewportSize().width&&point[1]>0&&point[1]<page.viewportSize().height,
        'Offscreen tap '+type+' '+id);
    if(withTouch)await page.touchscreen.tap(...point);
    else await page.mouse.click(...point);
}

async function visit(browser, base, width, height) {
    const touch=width<700, page=await browser.newPage({viewport:{width,height},hasTouch:touch,deviceScaleFactor:width===390?2:1});
    const issues=[];
    page.on('pageerror',e=>issues.push(e.message));
    page.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
    try {
        await page.goto(new URL('?map=mengzhong',base).href);
        await ready(page);
        await stable(page);
        const appearance=await page.evaluate(()=>{
            const g=__project.game;
            return {revision:g.map.revision, animated:g.sharedMapScene.animationSnapshot(), hero:g.actors.has(g.battle.hero.id),
                targets:g.npcDialogue.targets.map(t=>({id:t.npc.id,present:!!(t.avatar||t.hit||t.bubble),facades:t.additionalHits.length})),
                registry:g.map.scene.registrySha256};
        });
        const facades=services.filter(n=>n.additionalHitAssetIds?.length);
        assert.deepEqual(appearance,{revision:after.revision,animated:[],hero:true,registry:after.scene.registrySha256,
            targets:facades.map(n=>({id:n.id,present:false,facades:n.additionalHitAssetIds.length}))});
        await page.evaluate(wallet=>__project.game.economy.transaction(s=>Object.assign(s,wallet)),{gold:1000000,yuanbao:100000});
        await tap(page,'portal',null,touch);
        await page.waitForFunction(()=>__project.game.worldMap.isOpen&&__project.game.worldMap.markers.length===7);
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        const region = require('../../../assets/resources/data/mengzhong-world-map.json').regions.find(r=>r.id==='fire-dragon');
        await tap(page,'marker',region.id,touch);
        await page.waitForFunction(id=>__project.game.worldMap.selected===id&&
            __project.game.worldMap.destination.root.activeInHierarchy,region.id);
        await tap(page,'confirm',null,touch);
        await page.waitForFunction(id=>window.__demoReady&&__project.game.map.id===id&&
            __project.game.returnToTown?.root.activeInHierarchy,region.targetScene,{timeout:90000});
        await tap(page,'return',null,touch);
        await ready(page);
        await stable(page);
        assert.deepEqual(await page.evaluate(()=>__project.game.sharedMapScene.animationSnapshot()),[]);

        for(const npc of facades) {
            // Frame each storefront with the regular game camera and check its real tap target.
            await page.evaluate(assetId=>{
                const g=__project.game,d=g.map.scene,p=d.props.find(p=>p.assetId===assetId);
                const hero=g.battle.hero;
                const pixelsPerUnit=1280/26;
                hero.x=(p.x-d.sourceWidth/2)*d.displayScale/pixelsPerUnit;
                hero.y=(d.sourceHeight/2-p.y)*d.displayScale/pixelsPerUnit-2;
                g.battle.setInput(0,0);
                g.updateWorld(1,true);
            },npc.additionalHitAssetIds[0]);
            await stable(page);
            if(width===390)await page.screenshot({path:path.join(out,npc.id+'-390.png'),scale:'css'});
            await tap(page,'facade',npc.id,touch);
            await page.waitForFunction(({functionId,shopCategory})=>{
                const ui=__project.ui,state=ui.snapshot();
                return functionId==='shop'?state.page==='shop'&&ui.shopCategory===shopCategory:state.enhancement?.open;
            },npc,{timeout:8000});
            await page.evaluate(()=>__project.ui.close());
            await page.waitForFunction(()=>!__project.game.paused);
        }
        await page.reload();
        await ready(page);
        await stable(page);
        assert.deepEqual(await page.evaluate(()=>__project.game.sharedMapScene.animationSnapshot()),[]);
        assert.deepEqual(issues,[]);
        fs.writeFileSync(path.join(out,'browser-'+width+'.json'),JSON.stringify({
            appearance, returnFrom:region.targetScene, width, height, issues, release:new URL(page.url()).pathname,
        },null,2));
        console.log('Chrome',width,'passed four façade taps, world map round trip and reload.');
    } catch (error) {
        await page.screenshot({path:path.join(out,'failed-'+width+'.png')}).catch(()=>{});
        throw error;
    } finally {
        await page.close();
    }
}

async function overview(chrome,base) {
    const page=await chrome.newPage({viewport:{width:900,height:1600},deviceScaleFactor:2});
    try {
        await page.goto(new URL('?map=mengzhong',base).href);
        await ready(page);
        const counts=await page.evaluate(async()=>{
            const g=__project.game,s=g.sharedMapScene;
            g.pauseController.set('town-overview',true);
            g.hud.active=false;
            g.overlay.active=false;
            for(const a of g.actors.values())a.root.active=false;
            const bounds={left:-6,right:6,bottom:-6,top:6};
            s.next=bounds;
            s.wanted=s.boundsKey(bounds);
            await s.loadWindow();
            const camera=g.canvas.getComponent('cc.Canvas').cameraComponent;
            const factor=(camera.orthoHeight*2*camera.camera.aspect)/(1254*2.4);
            g.world.setScale(factor,factor,1);
            g.world.setPosition(0,26.4*factor,0);
            const nodes=[...g.objects.children].filter(n=>n.sharedMapAssetId&&n.active);
            nodes.sort((a,b)=>b.depth-a.depth||a.mapDrawOrder-b.mapDrawOrder).forEach((n,i)=>n.setSiblingIndex(i));
            return {objects:nodes.length,animations:s.animated.size};
        });
        assert.deepEqual(counts,{objects:after.scene.props.filter(p=>p.layer==='objects').length,animations:0});
        await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
        const box=await page.locator('canvas').boundingBox();
        await page.screenshot({path:path.join(out,'game-overview.png'),
            clip:{x:box.x,y:box.y+(box.height-box.width)/2,width:box.width,height:box.width}});
    } finally {
        await page.close();
    }
}

async function browser() {
    const {chromium} = require('playwright');
    const base=process.env.TOWN_QA_URL||'http://127.0.0.1:9400/';
    const chrome=await chromium.launch({channel:'chrome',headless:true});
    try {
        await Promise.all([overview(chrome,base),
            ...[[390,844],[320,568],[1280,900]].map(([width,height])=>visit(chrome,base,width,height))]);
    } finally {
        await chrome.close();
    }
}

if(process.argv[2]==='browser')browser().catch(error=>{console.error(error);process.exitCode=1;});
else native();
