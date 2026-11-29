const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/equipment-compact-double-grid-20261113/showcase');
const catalog=require('../assets/resources/data/backpack-catalog.json').items;
const weapons=require('../assets/resources/data/weapon-catalog.json').weapons;
const alpha=Object.fromEntries(weapons.map(w=>{
    const p=PNG.sync.read(fs.readFileSync(path.join(root,'assets/resources',w.texture+'.png')));
    let x0=p.width,y0=p.height,x1=0,y1=0;
    for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++)if(p.data[4*(y*p.width+x)+3]>3){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+1);y1=Math.max(y1,y+1);}
    return [w.id,{size:[p.width,p.height],box:[x0,y0,x1,y1]}];
}));
const seed={weapon:catalog.find(i=>i.kind==='weapon'&&i.equipId.startsWith('jingzhongyue')).id,
    outfit:catalog.find(i=>i.kind==='outfit'&&i.equipId.startsWith('war-god')).id,
    necklace:'necklace-gold-necklace-8x-20261103',braceletLeft:'bracelet-gold-bracelet-8x-20261030',
    braceletRight:'bracelet-large-bracelet-20261030',ringLeft:'ring-bronze-ring-8x-20261030',ringRight:'ring-bronze-ring-8x-20261030'};
const frame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function point(p,name){return p.evaluate(name=>{
    const g=__project.game;function find(n){if(!n.activeInHierarchy)return null;if(n.name===name)return n;for(const c of n.children){const r=find(c);if(r)return r;}}
    const n=find(g.hud);if(!n)throw Error('Missing '+name);
    const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect();
    return {x:r.x+(n.worldPosition.x-g.canvas.worldPosition.x+w/2)*r.width/w,y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y)*r.height/h};
},name);}
(async()=>{
    fs.mkdirSync(out,{recursive:true});const b=await chromium.launch({channel:'chrome',headless:true}),results=[];
    try{for(const [width,height] of [[390,844],[320,568],[1207,2147]]){
        const ctx=await b.newContext({viewport:{width,height},hasTouch:width<700}),p=await ctx.newPage(),issues=[];
        p.on('pageerror',e=>issues.push(e.message));p.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text());});
        p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
        await ctx.addInitScript(seed=>{if(!localStorage.getItem('project.qa.economy.v1'))localStorage.setItem('project.equipment',JSON.stringify(seed));},seed);
        const click=async name=>{const xy=await point(p,name);if(width<700)await p.touchscreen.tap(xy.x,xy.y);else await p.mouse.click(xy.x,xy.y);await frame(p);};
        await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
        await p.waitForFunction(()=>window.__demoReady&&__project.ui,null,{timeout:120000});
        await click('BottomNav-equipment');await p.waitForFunction(()=>__project.ui.phase==='ready');await frame(p);
        const save=await p.evaluate(()=>JSON.stringify({...localStorage}));
        const read=[];
        for(const slot of ['weapon','outfit','necklace','bloodstone','braceletLeft','braceletRight','ringLeft','ringRight']){
            await click('Worn-'+slot);
            const detail=await p.evaluate(()=>__project.ui.state.detail);assert.equal(detail.slot,slot);
            read.push({slot,id:detail.itemId});await p.keyboard.press('Escape');await frame(p);
        }
        await click('Category-weapon');
        await p.screenshot({path:path.join(out,`${width}x${height}-equipment.png`)});
        const clip=await p.evaluate(()=>{
            const g=__project.game,n=__project.ui.main.root,t=n.getComponent('cc.UITransform'),c=g.canvas.getComponent('cc.Canvas').cameraComponent;
            const h=c.orthoHeight*2,w=h*c.camera.aspect,r=document.querySelector('canvas').getBoundingClientRect(),scale=t.width*n.worldScale.x*r.width/w/1207;
            return {x:r.x+(n.worldPosition.x-t.width*n.worldScale.x/2-g.canvas.worldPosition.x+w/2)*r.width/w,
                y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y-t.height*n.worldScale.y/2)*r.height/h+39*scale,
                width:1207*scale,height:372*scale};
        });
        await p.screenshot({path:path.join(out,`${width}x${height}-preview.png`),clip});
        let appearances=[];
        if(width===390){
            appearances=await p.evaluate(async alpha=>{
                const {game:g,ui}=__project,p=ui.preview,rows=[];
                const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
                for(const outfit of g.outfits)for(const weapon of g.weapons){
                    if(!g.setOutfit(outfit.id,false)||!g.setWeapon(weapon.id,false))throw Error('Missing appearance');
                    ui.refresh();
                    for(const fraction of [.05,.5,.95]){
                    p.skeleton.paused=false;p.skeleton.clearTracks();p.skeleton.setToSetupPose();
                    const track=p.skeleton.setAnimation(0,'idle',true);p.skeleton.updateAnimation(track.animation.duration*fraction);p.skeleton.paused=true;await frames();
                    const slot=p.skeleton.findSlot('archer24'),a=slot.getAttachment(),q=new Float32Array(8);a.computeWorldVertices(slot,0,8,q,0,2);
                    const {size,box}=alpha[weapon.id],xy=[];
                    for(const x of [box[0],box[2]])for(const y of [box[1],box[3]]){
                        const u=x/size[0],v=y/size[1];
                        xy.push([p.root.position.x+p.scale*(q[4]*(1-u)*(1-v)+q[6]*u*(1-v)+q[2]*(1-u)*v+q[0]*u*v),
                            p.root.position.y+p.scale*(q[5]*(1-u)*(1-v)+q[7]*u*(1-v)+q[3]*(1-u)*v+q[1]*u*v)]);
                    }
                    let back=null;if(p.back?.activeInHierarchy){const a=p.back.getComponent('cc.UITransform').getBoundingBoxToWorld(),page=ui.equipmentPage;
                        back=[(a.x-page.worldPosition.x)/page.worldScale.x,(a.y-page.worldPosition.y)/page.worldScale.y,
                            (a.x+a.width-page.worldPosition.x)/page.worldScale.x,(a.y+a.height-page.worldPosition.y)/page.worldScale.y];}
                    const draws=p.skeleton._drawList.data.slice(0,p.skeleton._drawList.length);
                    const left=ui.worn.find(v=>v.slot==='outfit').cell,right=ui.worn.find(v=>v.slot==='braceletLeft').cell;
                    rows.push({outfit:outfit.id,weapon:weapon.id,fraction,xy,back,
                        bounds:{left:left.root.position.x+left.size/2,right:right.root.position.x-right.size/2,top:-16,bottom:-272},
                        weaponRendered:draws.some(d=>d.texture===g.weaponTextures[weapon.id]),
                        independent:p.skeleton!==g.actors.get(0).skeleton,rigMatches:p.skeleton.skeletonData===g.skeletons.hero,scale:p.body.scale.x});
                    }
                }
                return rows;
            },alpha);
            fs.writeFileSync(path.join(out,'appearances.json'),JSON.stringify(appearances,null,2));
            assert.equal(appearances.length,432);
            for(const row of appearances){
                assert(row.weaponRendered&&row.independent&&row.rigMatches);assert.equal(row.scale,.58);
                for(const [x,y] of row.xy)assert(x>=row.bounds.left&&x<=row.bounds.right&&y>=row.bounds.bottom&&y<=row.bounds.top,`Weapon crosses slots: ${row.weapon} ${row.outfit}: ${x},${y}`);
                if(row.back)assert(row.back[0]>=row.bounds.left&&row.back[2]<=row.bounds.right,`Back accessory crosses slots: ${row.outfit}: ${row.back}`);
            }
        }
        assert.equal(await p.evaluate(()=>JSON.stringify({...localStorage})),save);
        assert.deepEqual(issues,[]);results.push({width,height,read,appearanceSamples:appearances.length,appearanceCombinations:appearances.length/3,storageUnchanged:true,issues});
        console.log('PASS filled',width,height,'8 slot details',appearances.length,'appearance samples');await ctx.close();
    }}finally{await b.close();}
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
