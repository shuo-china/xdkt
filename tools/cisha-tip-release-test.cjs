const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

// Measure the visible arc and compare its release to the registered early cel.
const atlas = fs.readFileSync(path.join(__dirname, '../assets/resources/art/cisha-extension.png')).toString('base64');
const early = require('../art-source/skills/cisha-release-six-20261123/source.json').frames[0];
async function check(page) {
    await page.goto(new URL('?map=attributeTrial&test=1',process.env.QA_URL||'http://127.0.0.1:9400/').href);
    await page.waitForFunction(() => window.__demoReady);
    return page.evaluate(async ({encoded,openingReach}) => {
        const cc = await System.import('cc');
        const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + encoded)).blob());
        const cell = 724, canvas = document.createElement('canvas');
        canvas.width = canvas.height = cell;
        const ctx = canvas.getContext('2d', {willReadFrequently:true});
        const heads = [0,1,2].map(i => {
            ctx.clearRect(0,0,cell,cell);
            ctx.drawImage(bitmap,i*cell,0,cell,cell,0,0,cell,cell);
            const {data} = ctx.getImageData(0,0,cell,cell), bright = [];
            let min = cell, max = 0;
            for(let p = 0; p < data.length; p += 4) {
                const luma = .2126*data[p]+.7152*data[p+1]+.0722*data[p+2];
                if(data[p+3] <= 127 || luma <= 170)continue;
                const x = (p/4)%cell, y = Math.floor(p/4/cell);
                min = Math.min(min,x); max = Math.max(max,x);
                bright.push([x,y,(data[p+3]*luma)**2]);
            }
            let sx=0, sy=0, sw=0;
            for(const [x,y,w] of bright)if(x >= max-.2*(max-min)){sx+=x*w;sy+=y*w;sw+=w;}
            return [sx/sw,sy/sw];
        });
        const g = window.__project.game; g.paused=true;
        const h = g.battle.hero, view=g.actors.get(0), rig=view.skeleton;
        const P=1280/26, origin={x:1.75,y:-2.5}, result={casts:0,frames:0,maxLaunchGap:0};
        const displayScale=g.actorDisplayScale('hero'), nativeScale=320/74*displayScale;
        const castHeight=27*128/325*displayScale/.26, radius=(581-heads[2][1])*.19655172*nativeScale;
        for(const weapon of ['wood-sword-','judgement-rod-','kaitian-','jingzhongyue-','']) {
            const id=weapon?g.weapons.find(w=>w.id.startsWith(weapon)).id:'';
            await g.setWeapon(id,false);
            if(g.weaponId!==id)throw Error('Weapon did not finish loading: '+id);
            for(const deg of [0,45,90,135,180,-135,-90,-45,-113])for(const rate of [.4,1.6]) {
                const angle=deg*Math.PI/180,dir={x:Math.abs(deg)===90?0:Math.cos(angle),y:Math.sin(angle)};
                h.hp=h.maxHp;Object.assign(h,origin);h.facing=dir.x<0?-1:1;h.castPhase='windup';
                view.root.setPosition(origin.x*P,origin.y*P);g.face(h,view);g.clearGongshaFx();
                rig.clearTracks();rig.setToSetupPose();view.animation='';rig.paused=false;
                g.play(h,'attack',false);rig.getCurrent(0).timeScale=rate;
                const withGongsha=rate>1&&!!id;
                g.spawnGongshaFx(h,dir,withGongsha,true);
                const f=g.gongshaFx[0],e=f.extension,n=e.node,ui=n.getComponent(cc.UITransform);
                const windup=.255/rate;
                rig.updateAnimation(windup);g.updateGongshaFx(windup);g.syncGongshaFx();
                if(n.active)throw Error('Wave emitted before the sword released');
                g.lockReleasedSwordFx();h.castPhase='reload';
                // Movement/turning between the Battle event and the first draw must not move the emission.
                h.x+=1.5;h.y-=1;view.root.setPosition(h.x*P,h.y*P);h.facing*=-1;g.face(h,view);
                g.syncGongshaFx();rig.updateRenderData();
                if(f.node.active!==withGongsha)throw Error('Incorrect companion Gongsha light');
                const plate=g.overlay.getComponent(cc.UITransform);
                const worldPixel=([x,y])=>plate.convertToNodeSpaceAR(ui.convertToWorldSpaceAR(new cc.Vec3((x/cell-ui.anchorX)*ui.width,(1-y/cell-ui.anchorY)*ui.height)));
                let previous=0,last=-Infinity,lastSize=0;
                for(const [elapsed,cel] of [[0,0],[.002,0],[.016,0],[.045,0],[.084,0],[.085,1],[.12,1],[.169,1],[.17,2],[.255,2],[.30,2]]) {
                    g.updateGongshaFx(elapsed-previous);previous=elapsed;g.syncGongshaFx();
                    if(!n.active||e.frame!==cel)throw Error('Incorrect release cel');
                    const pt=worldPixel(heads[cel]);
                    const travel=Math.min(elapsed/.255,1),height=castHeight+(radius-castHeight)*travel*travel;
                    const dx=pt.x-origin.x*P,dy=pt.y-origin.y*P-height;
                    const along=dx*dir.x+dy*dir.y,side=dx*dir.y-dy*dir.x;
                    if(Math.abs(side)>.1)throw Error('Visible wave left its strike line '+[weapon,deg,elapsed,side]);
                    const heading=n.angle*Math.PI/180+(n.scale.x<0?Math.PI:0);
                    if(Math.cos(heading)*dir.x+Math.sin(heading)*dir.y<.999999)throw Error('Wave faced away from the target');
                    if(!elapsed){
                        const gap=Math.hypot(along-openingReach*nativeScale,side);
                        if(gap>.1)throw Error('Opening arc missed its historical position '+[weapon,deg,rate,gap]);
                        result.maxLaunchGap=Math.max(result.maxLaunchGap,gap);
                    }
                    const native=Math.abs(n.scale.x)*ui.width/cell/(nativeScale*[.22556391,.16984127,.19655172][cel]);
                    if(native<lastSize-.001||(elapsed<=.02&&Math.abs(native-.38)>.001)||(elapsed>=.17&&Math.abs(native-1)>.001))
                        throw Error('Wave size mistimed relative to detachment');
                    lastSize=native;
                    if(along<last-.1)throw Error('Wave moved backwards');
                    if(elapsed>=.255&&Math.abs(along-3.8*P)>.1)
                        throw Error('Wave missed the released strike line');
                    last=along;result.frames++;
                }
                g.updateGongshaFx(.04);g.syncGongshaFx();
                if(withGongsha&&g.gongshaFx.length){
                    if(n.active)throw Error('Cisha stayed visible with the Gongsha light');
                    g.updateGongshaFx(2);
                }
                if(g.gongshaFx.length)throw Error('Released wave survived its fade');
                result.casts++;
            }
        }
        return result;
    },{encoded:atlas,openingReach:early.nativeReach});
}
(async()=>{
    for(const channel of ['chrome','msedge']){
        const browser=await chromium.launch({channel});
        try{
            const page=await browser.newPage(),errors=[];
            page.on('pageerror',e=>errors.push(e.message));
            const result=await check(page);
            assert.equal(result.casts,90);assert.equal(result.frames,990);assert.deepEqual(errors,[]);
            console.log(channel,result);
        }finally{await browser.close();}
    }
})().catch(e=>{console.error(e);process.exitCode=1;});
