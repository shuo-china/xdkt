// Use a fresh browser profile and the ordinary player entry for both builds.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const project=path.resolve(__dirname,'..');
const baseline=process.argv.includes('--baseline'),limited=process.argv.includes('--limited');
const originalArt=process.argv.includes('--original-art');
const budgetReview=process.argv.includes('--budget-review');
const output=process.env.MOBILE_QA_OUTPUT||path.join(project,'reports/mobile-web-performance',originalArt?'visual/current-png':baseline?'before':'after');
const width=Number(process.env.QA_WIDTH||390),height=width===320?693:width===390?844:900;
const mib=1024*1024;
const ready=page=>page.waitForFunction(()=>window.__demoReady===true,null,{timeout:180000});
const draw=page=>page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(ok)))));

async function textureBytes(page){
    return page.evaluate(async()=>(await System.import('cc')).director.root.device.memoryStatus.textureSize);
}
async function measureFrames(page){
    return page.evaluate(()=>new Promise(done=>{
        const intervals=[];let previous;
        const tick=now=>{
            if(previous!==undefined)intervals.push(now-previous);
            previous=now;
            if(intervals.length<180)return requestAnimationFrame(tick);
            intervals.sort((a,b)=>a-b);
            done({samples:intervals.length,p50:intervals[89],p95:intervals[170],max:intervals.at(-1)});
        };
        requestAnimationFrame(tick);
    }));
}
async function position(page,point){
    await page.evaluate(({x,y})=>{
        const g=__project.game;g.paused=true;g.battle.hero.x=x;g.battle.hero.y=y;
        g.battle.setInput(0,0);g.updateWorld(10);
    },point);
    await page.waitForFunction(()=>{const s=__project.game.sharedMapScene;return !s.pending&&s.wanted===s.committed;});
    await page.evaluate(()=>{
        const g=__project.game,s=g.sharedMapScene;
        if(s.animated instanceof Map){s.clock=0;s.updateAnimations(.00001);}
        else for(const a of s.animated){a.elapsedMs=0;a.index=0;a.sprite.spriteFrame=s.animationFrames[a.assetId][0];}
        const rig=g.actors.get(0).skeleton;
        for(let i=0;i<3;i++){const track=rig.getCurrent(i);if(track)track.trackTime=0;}
        rig.updateAnimation(0);rig.paused=true;g.updateWorld(0);
    });
    await draw(page);
}

async function reviewGameplay(page, marker) {
    const capture=async name=>{
        await draw(page);
        await page.screenshot({path:path.join(output,marker+'-'+name+'.png')});
    };
    await page.evaluate(async()=>{
        const g=__project.game;
        // position() freezes the camera for the town shot. Restore normal modal input.
        g.paused=false;
        await g.popups.openTownFunction('bloodstone');
        if(!g.popups.bloodstoneUpgrade.active)throw Error('Missing upgrade panel');
    });
    await page.waitForFunction(async()=>{
        const {Sprite}=await System.import('cc');
        const panel=__project.game.popups.bloodstoneUpgrade;
        return [panel.stone,panel.nextStone].every(node=>node.getComponent(Sprite).spriteFrame?.texture);
    });
    await capture('interface');
    const preview = await page.evaluate(async()=>{
        const g=__project.game;g.popups.close();
        if(!await g.worldMap.open())throw Error('World map did not open '+JSON.stringify({
            paused:g.paused,pause:g.pauseController.active,settings:g.settingsOpen,battle:g.battle.result}));
        await g.worldMap.select('centipede-cave');
        const frame=g.worldMap.destination.currentPreview;
        if(!frame?.texture)throw Error('Missing map preview');
        return {texture:[frame.texture.width,frame.texture.height],rect:[frame.rect.x,frame.rect.y,frame.rect.width,frame.rect.height]};
    });
    await capture('world-map');
    await page.evaluate(async()=>{
        const g=__project.game;g.worldMap.close();await g.switchMap('squareForest');
    });
    await page.waitForFunction(()=>__demoReady&&__project.game.map.id==='squareForest');
    const point=await page.evaluate(()=>{
        const g=__project.game;
        // Match the field layout between the player textures and reference textures.
        g.restart(undefined,20261129);g.paused=true;
        const enemy=g.battle.units.find(u=>u.id&&u.hp>0);
        for(const u of g.battle.units)if(u.id){u.x=u.origin.x;u.y=u.origin.y;u.facing=-1;}
        return {x:enemy.origin.x-1.2,y:enemy.origin.y};
    });
    await position(page,point);
    await page.evaluate(()=>{
        const g=__project.game;
        for(const [id,actor] of g.actors){
            const s=actor.skeleton;s.paused=false;s.clearTracks();
            s.setAnimation(0,id?'attack':'idle',true);s.updateAnimation(.14);s.paused=true;
        }
    });
    await capture('actors');
    return preview;
}
async function run(){
    fs.mkdirSync(output,{recursive:true});
    const env={...process.env,PORT:'0',HOST:'127.0.0.1'};
    if(baseline)env.DEMO_BUILD_ROOT=path.join(project,'build/web-desktop');
    else{
        delete env.DEMO_BUILD_ROOT;
        env.DEMO_RELEASE=process.env.DEMO_RELEASE||JSON.parse(fs.readFileSync(path.join(project,'build/mobile-web/current.json'),'utf8')).release;
    }
    const server=spawn(process.execPath,[path.join(__dirname,'serve.cjs')],{env,windowsHide:true});
    let browser;
    try{
        const url=await new Promise((resolve,reject)=>{server.once('exit',code=>reject(new Error('Server exited '+code)));
            server.stdout.once('data',b=>resolve(b.toString().trim().split(' ').at(-1)));});
        browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-proxy-server','--enable-unsafe-swiftshader']});
        const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:width>390?1:2,hasTouch:true});
        const page=await context.newPage(),issues=[];
        page.on('pageerror',e=>issues.push(e.stack));
        page.on('console',m=>{if(m.type()==='error')issues.push(m.text());});
        page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
        await page.addInitScript(()=>{
            performance.setResourceTimingBufferSize(16000);
            let current=false;
            Object.defineProperty(window,'__demoReady',{get:()=>current,set:value=>{
                current=value;if(value)window.readyAt=performance.now();
            },configurable:true});
        });
        const sources=path.join(project,'assets/resources');
        const replaced=new Set();
        if(originalArt){
            const originals=new Map();
            for(const screen of ['home','travel']){
                originals.set(screen,path.join(project,'art-source/ui/loading-screens-20261127',screen+'.png'));
            }
            for(const file of fs.readdirSync(sources,{recursive:true})){
                if(!file.endsWith('.png.meta'))continue;
                const uuid=JSON.parse(fs.readFileSync(path.join(sources,file),'utf8').replace(/^\uFEFF/,'')).uuid;
                originals.set(uuid,path.join(sources,file.slice(0,-5)));
            }
            await page.route('**/*.webp',async route=>{
                const name=path.basename(new URL(route.request().url()).pathname).split('.')[0];
                const png=originals.get(name);
                if(!png)throw Error('Missing original PNG '+name);
                replaced.add(name);
                await route.fulfill({path:png,contentType:'image/png'});
            });
            await page.route('**/startup-assets.*.json',async route=>{
                const index=await (await route.fetch()).json();
                for(const name of Object.keys(index.files)){
                    if(name.endsWith('.webp'))index.files[name]=fs.statSync(originals.get(path.basename(name).split('.')[0])).size;
                }
                await route.fulfill({json:index});
            });
        }
        if(limited){
            const session=await context.newCDPSession(page);
            await session.send('Network.enable');
            await session.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:20e6/8,uploadThroughput:5e6/8});
        }
        const marker=limited?'20mbps':String(width);
        const cold=async()=>{
            await ready(page);
            return page.evaluate(async()=>{
                const cc=await System.import('cc'),g=__project.game;
                const rows=[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
                    .filter(r=>r.name.startsWith(location.origin)&&r.responseEnd<=window.readyAt);
                const bytes=rows.reduce((n,r)=>n+r.encodedBodySize,0),wire=rows.reduce((n,r)=>n+r.transferSize,0);
                return {map:g.map.id,readyMs:window.readyAt,requests:rows.length,bodyBytes:bytes,transferBytes:wire,
                    textureBytes:cc.director.root.device.memoryStatus.textureSize,
                    groundAndObjectNodes:g.ground.children.length+g.objects.children.length,
                    weapons:Object.keys(g.weaponTextures).length,outfits:Object.keys(g.outfitSkeletons).length,
                    fonts:rows.filter(r=>r.name.endsWith('.ttf')).length,webp:rows.filter(r=>r.name.endsWith('.webp')).length};
            });
        };
        await page.goto(url+'/',{waitUntil:'domcontentloaded'});
        const report={baseline,limited,width,height,first:await cold(),issues};
        report.release=new URL(page.url()).pathname;
        report.browser=browser.version();
        if(!baseline&&!originalArt){
            // The first download now covers the entire player. Only the current scene and prepared UI occupy GPU textures.
            assert(report.first.bodyBytes<=95_000_000);assert(report.first.textureBytes<=384*mib);
            assert.equal(report.first.weapons,1);assert.equal(report.first.outfits,1);assert(report.first.fonts>0);assert(report.first.webp>0);
        }
        if(!limited){
            for(const [name,c,r] of [['northwest',-5.2,0],['northeast',0,-5.4],['southwest',0,5.4],['southeast',5.1,0],['crossroads',1.5,.1]]){
                await position(page,{x:114.75*(c-r)/64,y:(3072-3170.974025974026-70.16639610389612*(c+r))/64});
                await page.screenshot({path:path.join(output,marker+'-'+name+'.png')});
            }
            if(budgetReview){
                const preview = await reviewGameplay(page,marker);
                const data = JSON.parse(fs.readFileSync(path.join(sources,'data/mengzhong-world-map.json'),'utf8'));
                const source = path.join(sources,data.appearance.regionPreviews['centipede-cave']+'.png');
                const png = fs.readFileSync(source);
                const native = [png.readUInt32BE(16),png.readUInt32BE(20)];
                assert.deepEqual(preview.rect,[0,0,...preview.texture], 'Preview does not use the complete texture');
                if(originalArt){
                    const id = JSON.parse(fs.readFileSync(source+'.meta','utf8')).uuid;
                    assert(replaced.has(id), 'Reference failed to intercept the selected travel preview');
                    assert.deepEqual(preview.texture,native, 'Reference did not display the full-resolution source');
                }else{
                    assert(Math.abs(preview.texture[1]-preview.texture[0]*native[1]/native[0])<=.5,'Preview aspect ratio changed');
                }
                report.regionPreview = {...preview,source:native,replacedTextures:replaced.size};
                assert.deepEqual(issues,[]);
                fs.writeFileSync(path.join(output,marker+'.json'),JSON.stringify(report,null,2));
                return;
            }
            if(originalArt){
                assert.deepEqual(issues,[]);
                fs.writeFileSync(path.join(output,'release.json'),JSON.stringify({release:report.release,reference:'current authoring PNGs'}));
                return;
            }
            await page.reload({waitUntil:'domcontentloaded'});report.warm=await cold();
            await page.goto(url+'/?map=demonDragonWasteland',{waitUntil:'domcontentloaded'});
            report.field=await cold();await page.keyboard.down('ArrowRight');
            report.field.frameMs=await measureFrames(page);await page.keyboard.up('ArrowRight');
            report.field.textureAfterMovement=await textureBytes(page);
        }
        fs.writeFileSync(path.join(output,marker+'.json'),JSON.stringify(report,null,2));
        console.log(JSON.stringify(report));assert.deepEqual(issues,[]);
    }finally{await browser?.close();server.kill();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
