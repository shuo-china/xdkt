const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

const beforeSize=process.argv.includes('--before');
const beforeColor=beforeSize||process.argv.includes('--before-color');
const root=path.resolve(process.env.COMBAT_TYPE_REPORT||path.join(__dirname,'../reports/combat-type-size-20261119',beforeSize?'before':'after'));
const origin=process.env.PROJECT_TEST_ORIGIN||'http://127.0.0.1:9400';
function expectedFace(amount,critical,incoming){
    if(beforeColor&&amount===0)return 'eff3fb';
    if(incoming)return beforeColor?'fd653b':'f45429';
    if(critical&&amount!==0)return 'ffcf56';
    return beforeColor?'ffffff':'fdf9fd';
}
const metrics=[];
fs.mkdirSync(root,{recursive:true});
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        for(const [width,height,dpr] of [[320,568,3],[390,844,2],[1280,720,1]]){
            const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr});
            const errors=[];
            page.on('pageerror',error=>errors.push(error.message));
            page.on('console',entry=>{if(entry.type()==='error')errors.push(entry.text());});
            await page.goto(origin+'/?test=1&map=squareForest');
            await page.waitForFunction(()=>window.__demoReady===true,null,{timeout:90000});
            const before=await page.evaluate(()=>{
                const game=__project.game;game.paused=true;
                const sheep=game.battle.units.find(unit=>unit.kind==='sheep');
                game.battle.hero.x=sheep.x-1.6;game.battle.hero.y=sheep.y-.1;
                game.updateWorld(2);return JSON.stringify(localStorage);
            });
            for(const [key,amount,critical,incoming] of [
                ['miss',0,true,false],['miss-incoming',0,false,true],
                ['outgoing',128,false,false],['incoming',36,false,true],
                ['critical',2048,true,false],['digits',1023456789,false,false]
            ]){
                const pose=await page.evaluate(({amount,critical,incoming})=>{
                    const game=__project.game,hero=game.battle.hero,sheep=game.battle.units.find(unit=>unit.kind==='sheep');
                    const target=incoming?hero:sheep;
                    game.battle.events.push({type:'hit',time:game.battle.time,unit:incoming?sheep.id:hero.id,target:target.id,amount,critical});
                    game.consumeEvents();game.updateWorld(.11);
                    const effect=game.floats.find(entry=>entry.node.name==='Damage');
                    const label=effect.node.getComponent('cc.Label');label.updateRenderData(true);
                    const canvas=document.querySelector('canvas'),rect=canvas.getBoundingClientRect();
                    const cam=game.canvas.getComponent('cc.Canvas').cameraComponent,pos=cam.worldToScreen(effect.node.worldPosition);
                    const top=effect.node.worldPosition.clone();top.y+=effect.node.worldScale.y*label.fontSize*84/96;
                    const glyphHeight=(cam.worldToScreen(top).y-pos.y)/canvas.height*rect.height;
                    return {name:label.string,bitmap:label.font===game.combatFont,face:label.color.toHEX(),x:rect.x+pos.x/canvas.width*rect.width,y:rect.y+(1-pos.y/canvas.height)*rect.height,
                        labelWidth:effect.node.getComponent('cc.UITransform').width,size:label.fontSize,scale:effect.node.scale.x,glyphHeight};
                },{amount,critical,incoming});
                assert.equal(pose.name,amount===0?'MISS':String(amount));assert.equal(pose.bitmap,true);
                assert.equal(pose.size,beforeSize?(amount===0?32:critical?47:37):(amount===0?18:critical?26:incoming?17:28));
                assert.equal(pose.face.toLowerCase(),expectedFace(amount,critical,incoming));
                assert(pose.scale>1 && pose.scale<=1.12 && pose.labelWidth>pose.name.length*pose.size*.33);
                assert(pose.glyphHeight>6 && pose.glyphHeight<30);
                metrics.push({width,height,dpr,key,...pose});
                await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
                if(width===390 && key!=='digits'){
                    const x=Math.max(0,Math.min(width-136,Math.round(pose.x-68))),y=Math.max(0,Math.min(height-110,Math.round(pose.y-32)));
                    await page.screenshot({path:path.join(root,key+'.png'),clip:{x,y,width:136,height:110}});
                }
                assert.deepEqual(await page.evaluate(()=>{
                    const game=__project.game,effect=game.floats.find(entry=>entry.node.name==='Damage');
                    game.updateWorld(effect.duration*.80-.11);
                    const opacity=effect.node.getComponent('cc.UIOpacity').opacity;
                    game.updateWorld(1);return [opacity>0&&opacity<255,game.floats.length,JSON.stringify(localStorage)];
                }),[true,0,before]);
            }
            for(const incoming of [false,true])for(const blocked of [false,true]){
                const hit=await page.evaluate(({incoming,blocked})=>{
                    const game=__project.game,battle=game.battle;
                    const sheep=battle.units.find(unit=>unit.kind==='sheep');
                    const [source,target]=incoming?[sheep,battle.hero]:[battle.hero,sheep];
                    const {hp,defenseRange}=target;
                    target.hp=64;
                    target.defenseRange=[32,32];
                    try{
                        battle.applyHit({...source,attrs:{...source.attrs,3:blocked?12:48}},target,{dmg:10000});
                        const event=battle.events.find(entry=>entry.type==='hit');
                        game.consumeEvents();
                        const label=game.floats.find(entry=>entry.node.name==='Damage').node.getComponent('cc.Label');
                        return {dealt:64-target.hp,amount:event.amount,text:label.string,size:label.fontSize,color:label.color.toHEX()};
                    }finally{
                        target.hp=hp;target.defenseRange=defenseRange;
                        game.updateWorld(1);
                    }
                },{incoming,blocked});
                assert.equal(hit.amount,blocked?0:16);
                assert.equal(hit.dealt,hit.amount);
                assert.equal(hit.text,blocked?'MISS':String(hit.amount));
                assert.equal(hit.size,beforeSize?(blocked?32:37):(blocked?18:incoming?17:28));
                assert.equal(hit.color.toLowerCase(),expectedFace(hit.amount,false,incoming));
                metrics.push({width,height,dpr,incoming,blocked,calculatedHit:hit});
            }
            assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before);
            assert.deepEqual(errors,[]);await page.close();console.log('PASS '+width+'x'+height+' actual hits and blocks both ways, critical color, all digits, fade, cleanup, storage');
        }
        fs.writeFileSync(path.join(root,'metrics.json'),JSON.stringify(metrics,null,2));
    }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
