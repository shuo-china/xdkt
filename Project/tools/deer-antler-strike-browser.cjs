const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const cut=require('../art-source/monsters/deer-video-strike-20261119/video-cut.json').frames;
const out=process.env.DEER_QA_OUTPUT || path.resolve(__dirname,'../reports/deer-video-strike-20261119');
fs.mkdirSync(out,{recursive:true});
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        for(const [width,height] of [[390,844],[1280,720]]){
            const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:width===390?2:1});
            const errors=[];page.on('pageerror',error=>errors.push(error.message));
            page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text());});
            await page.goto((process.env.PROJECT_TEST_ORIGIN||'http://127.0.0.1:9400')+'/?test=1&map=squareForest');
            await page.waitForFunction(()=>window.__demoReady===true,null,{timeout:90000});
            const before=await page.evaluate(()=>{
                const game=__project.game;game.paused=true;
                const deer=game.battle.units.find(unit=>unit.kind==='deer');
                if(deer.skill.range!==24)throw Error('Stale compiled deer rules');
                return JSON.stringify(localStorage);
            });
            for(const facing of [1,-1]){
                await page.evaluate(facing=>{
                    const game=__project.game,hero=game.battle.hero,deer=game.battle.units.find(unit=>unit.kind==='deer');
                    hero.x=deer.x+1.29*facing;hero.y=deer.y;hero.facing=-facing;deer.facing=facing;
                    game.updateWorld(2);
                    const actor=game.actors.get(deer.id),skeleton=actor.skeleton;
                    game.battle.startAttack(deer,hero);game.consumeEvents();
                    if(skeleton.getCurrent(0).animation.name!=='attack')throw Error('Attack event did not play attack');
                    skeleton.paused=true;
                    const heroView=game.actors.get(hero.id);game.play(hero,'idle',true);heroView.skeleton.paused=true;
                },facing);
                await page.waitForFunction(()=>{
                    const game=__project.game;game.updateWorld(2);
                    return !game.sharedMapScene?.waitingForView;
                });
                const clip=await page.evaluate(facing=>{
                    const game=__project.game,deer=game.battle.units.find(unit=>unit.kind==='deer');
                    const actor=game.actors.get(deer.id),canvas=document.querySelector('canvas'),rect=canvas.getBoundingClientRect();
                    const camera=game.canvas.getComponent('cc.Canvas').cameraComponent;
                    const pos=camera.worldToScreen(actor.root.worldPosition);
                    const x=rect.x+pos.x/canvas.width*rect.width,y=rect.y+(1-pos.y/canvas.height)*rect.height;
                    return {x:Math.round(x-88+facing*14),y:Math.round(y-88),width:176,height:115};
                },facing);
                assert(clip.x>=0&&clip.y>=0&&clip.x+clip.width<=width&&clip.y+clip.height<=height,'Deer outside capture area');
                const samples=[0,100,220,290,340,400,450,530,600,690,790];
                for(const frame of cut){
                    const start=Math.round(frame.gameTime*1000);
                    if(!samples.includes(start))samples.push(start);
                }
                if(width===390&&facing===1)for(let ms=0;ms<=780;ms+=20)if(!samples.includes(ms))samples.push(ms);
                for(const ms of samples.sort((first,second)=>first-second)){
                    const pose=await page.evaluate(ms=>{
                        const game=__project.game,deer=game.battle.units.find(unit=>unit.kind==='deer'),skeleton=game.actors.get(deer.id).skeleton;
                        skeleton.paused=false;skeleton.clearTracks();skeleton.setToSetupPose();skeleton.setAnimation(0,'attack',false);skeleton.updateAnimation((ms+.05)/1000);skeleton.paused=true;
                        const bone=skeleton.findBone('deerShoulder'),foot=skeleton.findBone('deerForefoot');
                        return {frame:skeleton._skeleton.slots[0].getAttachment().name,shoulder:bone.x,shoulderY:bone.y,footY:foot.y};
                    },ms);
                    const expected=cut.filter(f=>Math.round(f.gameTime*1000)<=ms).at(-1);
                    assert.equal(pose.frame,expected.attachment);
                    assert.equal(pose.shoulderY,0);
                    if(ms===220)assert(pose.shoulder<-7,JSON.stringify(pose));
                    if(ms===290)assert(pose.footY>14);
                    if(ms===400)assert(pose.shoulder>36 && Math.abs(pose.footY)<.1);
                    if(ms===790)assert(Math.abs(pose.shoulder)<.05);
                    if(width===390 && (facing===1 || ms===400)){
                        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
                        await page.screenshot({path:path.join(out,'pose-'+facing+'-'+ms+'.png'),clip});
                    }
                }
                const returned=await page.evaluate(()=>{
                    const game=__project.game,deer=game.battle.units.find(unit=>unit.kind==='deer'),s=game.actors.get(deer.id).skeleton;
                    s.paused=false;deer.target=game.battle.hero.id;game.play(deer,'attack',false);
                    s.updateAnimation(.799);s.updateAnimation(.02);game.updateWorld(.02);
                    const recovery=s.getCurrent(0).animation.name;
                    deer.target=-1;deer.state='idle';game.updateWorld(.02);
                    const disengaged=s.getCurrent(0).animation.name;
                    game.play(deer,'die',false);s.updateAnimation(.42);s.paused=true;
                    return [recovery,disengaged,s._skeleton.slots[0].getAttachment().name,JSON.stringify(localStorage)];
                });
                assert.deepEqual(returned.slice(0,2),['attack','idle']);assert(returned[2].startsWith('die_'));assert.equal(returned[3],before);
            }
            assert.deepEqual(errors,[]);await page.close();console.log('PASS compiled deer, both facings, contact and return/death, no persistence writes: '+width+'x'+height);
        }
    }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
