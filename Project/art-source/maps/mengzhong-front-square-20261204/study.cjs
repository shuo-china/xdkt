// Mount the candidate assets in one isolated browser before installing the map.
// The camera, avatar, NPC poses, badges and HUD come from the actual game.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const map = require('./installed-map.json');
const layout = require('./layout.json');
const revision = path.basename(__dirname);
const out = path.resolve(__dirname, '../../../../outputs', revision);

async function study() {
    const browser = await chromium.launch({channel:'chrome',headless:true});
    try {
        const page = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
        const errors = [];
        page.on('pageerror', e => errors.push(e.message));
        await page.route('**/__frontsquare__/*.png', route => {
            const file = path.basename(new URL(route.request().url()).pathname);
            return route.fulfill({path:path.join(__dirname,'textures',file),contentType:'image/png'});
        });
        await page.goto('http://127.0.0.1:9400/?map=mengzhong');
        await page.waitForFunction(() => window.__demoReady && window.__project?.game?.npcDialogue?.targets.length === 7 &&
            window.__project.ui.phase === 'ready' && document.querySelector('#game-loading')?.hidden !== false);
        await page.evaluate(async ({map,revision}) => {
            const g = __project.game, old = g.sharedMapScene;
            const temp = new old.constructor(map.scene, new Set([
                ...g.npcDialogue.targets.map(t=>t.npc.assetId),'mengzhong-center-teleport-stone',
                ...g.npcDialogue.targets.flatMap(t=>t.npc.additionalHitAssetIds||[])]));
            const prefix = 'maps/'+revision+'/';
            const local = {
                getInfoWithPath: key => key.startsWith(prefix),
                load(key,type,done) {
                    const name = key.slice(prefix.length,-'/spriteFrame'.length);
                    cc.assetManager.loadRemote(location.origin+'/__frontsquare__/'+name+'.png',
                        {ext:'.png'},(error,image)=>{
                            if(error) return done(error);
                            const tex=new cc.Texture2D();
                            tex.image=image;
                            const frame=new cc.SpriteFrame();
                            frame.texture=tex;
                            frame.packable=false;
                            done(null,frame);
                        });
                }
            };
            temp.bundles=[local,...old.bundles];
            temp.setBounds(0,0);
            await temp.loadWindow();
            temp.render(g.ground,g.objects);
            function anchor(key){
                const n=temp.placements.findIndex(p=>p.id===key);
                return temp.live.get(n).node;
            }
            for(const t of g.npcDialogue.targets){
                const avatar=anchor(t.npc.assetId);
                t.hit.setParent(avatar);
                t.bubble.setParent(avatar);
                t.bubble.setScale(avatar.scale.x<0?-1:1,1,1);
                t.avatar=avatar;
                t.additionalHits.forEach((n,i)=>n.setParent(anchor(t.npc.additionalHitAssetIds[i])));
            }
            const stone=anchor('mengzhong-center-teleport-stone');
            g.worldMap.hit.setParent(stone);
            g.worldMap.bubble.setParent(stone);
            g.sharedMapScene=temp;
            g.map=map;
            g.battle.map=map;
            old.destroy();
        },{map,revision});
        for(const [name,goal] of [['arrival',map.heroSpawn],['smith',layout.goals.north]]){
            await page.evaluate(async p=>{
                const g=__project.game;
                Object.assign(g.battle.hero,{x:p.x,y:p.y});
                const t=g.cameraTarget(g.battle.hero), ppu=1280/26;
                const prepared=await g.sharedMapScene.prepareView(t.x*ppu,t.y*ppu);
                prepared.show();
                g.updateWorld(1,true);
            },goal);
            await page.waitForFunction(()=>{const s=__project.game.sharedMapScene;return !s.pending && s.committed===s.wanted && !s.waitingForView;});
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))));
            await page.screenshot({path:path.join(out,'study-'+name+'-390.png'),scale:'css'});
        }
        assert.deepEqual(errors,[]);
        fs.writeFileSync(path.join(out,'study.json'),JSON.stringify({viewport:[390,844],devicePixelRatio:2,
            camera:'live orthographic',mapRegistry:map.scene.registrySha256,browser:browser.version(),errors},null,2));
    } finally {
        await browser.close();
    }
}
study().catch(e=>{console.error(e);process.exitCode=1;});
