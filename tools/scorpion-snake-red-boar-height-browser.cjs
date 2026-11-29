const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spawn}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const revision='scorpion-snake-red-boar-height-20261128';
const output=path.join(root,'reports',revision);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const baselineOnly=process.argv.includes('--baseline');
const release=(!baselineOnly&&process.argv[2])||read(path.join(root,'build/mobile-web/current.json')).release;
const oldRelease=process.argv[3]||'4cf8ddda85c74c06';
const spec=read(path.join(root,'art-source/monsters',revision,'registration.json'));
const sk=read(path.join(root,'assets/resources/spine/scorpion-snake-frames/ScorpionSnakeFramesPixels.json'));
function server(id){
    const child=spawn(process.execPath,[path.join(root,'tools/serve.cjs')],{cwd:root,windowsHide:true,
        env:{...process.env,PORT:'0',HOST:'127.0.0.1',DEMO_RELEASE:id},stdio:['ignore','pipe','inherit']});
    const origin=new Promise((resolve,reject)=>{
        child.on('error',reject);child.on('exit',code=>reject(Error('Test server exited: '+code)));
        child.stdout.on('data',chunk=>{const url=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];if(url)resolve(url);});
    });
    return {child,origin};
}
const boarAtlas=fs.readFileSync(path.join(root,'assets/resources/spine/red-boar-frames/RedBoarFramesPixels.atlas'),'utf8');
const boarRegion=boarAtlas.match(/(?:^|\n)idle_000\s+rotate: false\s+xy: [\d, ]+\s+size: \d+, (\d+)\s+orig: \d+, (\d+)/);
assert(boarRegion);
const boarTrimRatio=Number(boarRegion[1])/Number(boarRegion[2]);
const paint=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function inspect(browser,origin,viewport,baseline){
    const page=await browser.newPage({viewport});
    const issues=[];
    page.on('pageerror',e=>issues.push(e.message));
    page.on('console',m=>{if(m.type()==='error')issues.push(m.text());});
    page.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
    try {
        await page.goto(origin+'/?test=1&map=lostDesert',{waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.battle?.units.some(u=>u.kind==='scorpionSnake'),null,{timeout:120000});
        await page.evaluate(()=>{
            const g=__project.game;g.pauseController.set('size-qa',true);
            const snake=g.battle.units.find(u=>u.kind==='scorpionSnake'),boar=g.battle.units.find(u=>u.kind==='redBoar');
            g.battle.hero.x=snake.x;g.battle.hero.y=snake.y;
            boar.x=snake.x+2.7;boar.y=snake.y;g.updateWorld(10);
        });
        await page.waitForFunction(()=>{const s=__project.game.sharedMapScene;return !s.pending&&s.wanted===s.committed;});
        const field=await page.evaluate(boarTrimRatio=>{
            const g=__project.game;g.enabled=false;g.pauseController.set('size-qa',true);__project.closeDebug();
            const snake=g.battle.units.find(u=>u.kind==='scorpionSnake'),boar=g.battle.units.find(u=>u.kind==='redBoar');
            const h=g.battle.hero;
            h.x=snake.x;h.y=snake.y;
            boar.x=snake.x+2.7;boar.y=snake.y;
            snake.state='idle';boar.state='idle';snake.facing=1;boar.facing=-1;
            g.updateWorld(0);g.updateFieldActorWindow();
            for(const [key,a]of g.actors){a.root.active=key===snake.id||key===boar.id;}
            const cam=g.canvas.getComponent('cc.Canvas').cameraComponent;
            const frame=u=>{
                const v=g.actors.get(u.id),s=v.skeleton;
                s.paused=false;s.clearTracks();s.setToSetupPose();s.setAnimation(0,'idle',true);s.updateAnimation(0);s.paused=true;
                const a=s._skeleton.slots[0].getAttachment();
                const o=cam.worldToScreen(v.root.worldPosition);
                return {id:u.id,kind:u.kind,nativeHeight:a.height*(u.kind==='redBoar'?boarTrimRatio:1),
                    declared:g.monsterPixels[u.kind].height,scale:v.body.scale.y,root:[v.root.position.x,v.root.position.y],
                    body:[v.body.position.x,v.body.position.y],screen:[o.x,o.y],combat:[u.radius,u.hurtRadius,u.maxHp],
                    shadowY:v.shadow.position.y,barY:v.health.position.y};
            };
            return [frame(snake),frame(boar)];
        },boarTrimRatio);
        assert.equal(field[0].nativeHeight,baseline?148:304);
        assert.equal(field[1].nativeHeight,304);
        for(const f of field){assert.equal(f.declared,f.nativeHeight);assert.equal(f.body[1],0);assert.equal(f.shadowY,0);assert.equal(f.barY,f.nativeHeight*f.scale+14);}
        assert.equal(field[0].root[1],field[1].root[1]);
        await paint(page);
        if(viewport.width===390)await page.screenshot({path:path.join(output,baseline?'field-before.png':'field-after.png')});
        if(baseline){assert.deepEqual(issues,[]);return {field,poses:0};}
        const storage=await page.evaluate(()=>({...localStorage}));
        const fieldActions=await page.evaluate(()=>{
            const g=__project.game,u=g.battle.units.find(u=>u.kind==='scorpionSnake'),v=g.actors.get(u.id),s=v.skeleton;
            s.paused=false;
            u.state='run';g.updateWorld(.00001);
            const move=s.getCurrent(0).animation.name;
            u.state='attack';v.animation='';g.play(u,'attack',false);
            const speed=s.getCurrent(0).timeScale;
            s.updateAnimation(.40001);
            const contact=s._skeleton.slots[0].getAttachment().name;
            u.hp=0;u.state='die';v.deathAge=0;g.battle.events=[{type:'death',unit:u.id}];
            g.consumeEvents();s.updateAnimation(1.6);
            return {move,speed,contact,death:s._skeleton.slots[0].getAttachment().name};
        });
        assert.deepEqual(fieldActions,{move:'move',speed:1.5,contact:'attack_06',death:'die_11'});
        await page.getByRole('button',{name:'怪物测试',exact:true}).click();
        await page.getByLabel('选择怪物',{exact:true}).selectOption('scorpionSnake');
        await page.waitForFunction(()=>__project.monsterTest.root.dataset.monster==='scorpionSnake'&&!__project.monsterTest.pending);
        let poses=0;
        for(const [dir,sign] of [['面向左',1],['面向右',-1]]){
            await page.getByRole('button',{name:dir,exact:true}).click();
            await paint(page);
            for(const [action,count] of Object.entries(spec.counts)){
                await page.getByLabel('选择动作',{exact:true}).selectOption(action);
                const keys=sk.animations[action].slots.frame.attachment;
                for(let i=0;i<count;i++){
                    const time=(keys[i].time+keys[i+1].time)/2;
                    const actual=await page.evaluate(({action,time})=>{
                        const v=__project.monsterTest,s=v.skeleton;
                        s.paused=false;s.clearTracks();s.setToSetupPose();s.setAnimation(0,action,false);
                        s.updateAnimation(time);s.paused=true;
                        const a=s._skeleton.slots[0].getAttachment(),b=s._skeleton.bones[0];
                        return {name:a.name,h:a.height,w:a.width,foot:a.y-a.height/2,root:[b.worldX,b.worldY,b.a,b.d],sign:Math.sign(v.body.scale.x)};
                    },{action,time});
                    const name=keys[i].name,f=spec.frames[name];
                    assert.equal(actual.name,name);assert.equal(actual.sign,sign);
                    assert.deepEqual(actual.root,[0,0,1,1]);
                    assert.deepEqual([actual.w,actual.h],[f.width,f.height]);
                    assert(Math.abs(f.foot-actual.foot)<0.0001);
                    poses++;
                }
                if(viewport.width===390&&sign<0){
                    await paint(page);
                    await page.screenshot({path:path.join(output,action+'.png')});
                }
            }
        }
        assert.deepEqual(await page.evaluate(()=>({...localStorage})),storage);
        assert.deepEqual(issues,[]);
        return {field,poses,fieldActions};
    }finally{await page.close();}
}
(async()=>{
    fs.mkdirSync(output,{recursive:true});
    const live=server(release),old=server(oldRelease);
    let browser;
    try{
        const base=await live.origin,oldBase=await old.origin;
        browser=await chromium.launch({channel:'chrome',headless:true});
        const records=[];
        for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
            const baseline=await inspect(browser,oldBase,viewport,true);
            if(baselineOnly){console.log(JSON.stringify({viewport,baseline}));continue;}
            const updated=await inspect(browser,base,viewport,false);
            for(let i=0;i<2;i++){
                assert.deepEqual(updated.field[i].root,baseline.field[i].root);
                assert.deepEqual(updated.field[i].combat,baseline.field[i].combat);
            }
            records.push({viewport,baseline,updated});
        }
        if(baselineOnly)return;
        fs.writeFileSync(path.join(output,'runtime.json'),JSON.stringify({release,oldRelease,records},null,2));
        console.log('PASS: Lost Desert size and ground anchor, unchanged combat, 176 installed poses, desktop and mobile viewports');
    }finally{
        if(browser)await browser.close();live.child.kill();old.child.kill();
    }
})().catch(e=>{console.error(e);process.exitCode=1;});

