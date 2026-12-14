const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
if(JSON.parse(fs.readFileSync(path.resolve(__dirname,'../art-source/ui/equipment-preview-active.json'),'utf8')).revision==='equipment-compact-double-grid-20261113'){
    require('./equipment-compact-layout-test.cjs');
    return;
}
const {PNG}=require(path.join(path.dirname(require.resolve('playwright-core/package.json')),'lib/utilsBundle.js'));
const root=path.resolve(__dirname,'..'),out=path.join(root,'reports/equipment-preview-plain-20261113');
const original=PNG.sync.read(fs.readFileSync(path.join(root,'assets/resources/art/popup-shell-reference.png')));
const panelTexture=PNG.sync.read(fs.readFileSync(path.join(root,'assets/resources/art/popup-parchment-panel.png')));
const pages=['character','skills','equipment','backpack','shop'];
const names=['CharacterPage','SkillsPage','EquipmentPage','BackpackPage','ShopPage'];
const frame=p=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));

function checkBuild(){
    const map=JSON.parse(fs.readFileSync(path.join(root,'build/web-desktop/assets/main/index.js.map')));
    for(const name of ['BottomNavigation','BottomPopup','ReferencePopup','PopupManager','PopupPresentation','UiControls','PopupSkin','ProjectDebug','DemoGame','ReturnToTown','BloodstoneUpgradePanel','MembershipUpgradePanel']){
        const index=map.sources.findIndex(n=>n.endsWith('/'+name+'.ts'));
        assert(index>=0,name);
        const normalize=s=>s.replaceAll('\r\n','\n').replace(/^\uFEFF/,'');
        assert.equal(normalize(map.sourcesContent[index]),normalize(fs.readFileSync(path.join(root,'assets/scripts',name+'.ts'),'utf8')),name);
    }
    for(const name of ['navigation-copper-strip','popup-parchment-panel','navigation-tab-art']){
        const source=path.join(root,'assets/resources/art',name+'.png');
        const {uuid}=JSON.parse(fs.readFileSync(source+'.meta'));
        const compiled=path.join(root,'build/web-desktop/assets/resources/native',uuid.slice(0,2),uuid+'.png');
        assert(fs.readFileSync(source).equals(fs.readFileSync(compiled)),name);
        if(name==='navigation-copper-strip'){
            const slice=PNG.sync.read(fs.readFileSync(source));
            assert(slice.data.equals(original.data.subarray(4*1096*1207)),name+' source pixels');
        }
    }
}

async function bounds(p,name){
    return p.evaluate(name=>{
        const game=__project.game;
        function find(n){
            if(!n.activeInHierarchy)return null;
            if(n.name===name)return n;
            for(const c of n.children){const child=find(c);if(child)return child;}
        }
        const node=find(game.hud);if(!node)throw Error('Inactive or missing '+name);
        const t=node.getComponent('cc.UITransform'),s=node.worldScale;
        const cam=game.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect;
        const r=document.querySelector('canvas').getBoundingClientRect();
        const x=node.worldPosition.x-t.anchorX*t.width*s.x,y=node.worldPosition.y+(1-t.anchorY)*t.height*s.y;
        return {x:r.x+(x-game.canvas.worldPosition.x+w/2)*r.width/w,
            y:r.y+(game.canvas.worldPosition.y+h/2-y)*r.height/h,width:t.width*s.x*r.width/w,height:t.height*s.y*r.height/h};
    },name);
}
function inner(b){
    const x=Math.ceil(b.x),y=Math.ceil(b.y);
    return {x,y,width:Math.floor(b.x+b.width+.00001)-x,height:Math.floor(b.y+b.height+.00001)-y};
}
function differences(a,b,region){
    let changed=0;
    for(let y=region.y;y<region.y+region.height;y++)for(let x=region.x;x<region.x+region.width;x++){
        const offset=4*(y*a.width+x);
        if(a.data.readUInt32LE(offset)!==b.data.readUInt32LE(offset))changed++;
    }
    return changed;
}
function checkCopperEdges(image,base,selected){
    const box=inner(base);
    const wood=(x,y)=>{
        const k=4*(image.width*y+x),[r,g,b,a]=image.data.subarray(k,k+4);
        assert(a===255&&r>=180&&r<=225&&g>=108&&g<=150&&b>=65&&b<=110,
            'Exposed edge or bevel at '+JSON.stringify({x,y,r,g,b,a}));
    };
    // Sample inside the actual canvas, including the last row and both bottom corners.
    const lastY=box.y+box.height-1,lastX=box.x+box.width-1;
    const sourceScale=base.height/160*.8;
    const firstHighlight=Math.ceil(base.y+8*sourceScale-.5);
    const lastHighlight=Math.floor(base.y+14*sourceScale-.5);
    for(let x=box.x;x<=lastX;x++){
        if(!selected||x+1<selected.x||x>selected.x+selected.width+1){
            let highlight=false;
            for(let y=firstHighlight;y<=lastHighlight;y++){
                const k=4*(image.width*y+x),[r,g,b]=image.data.subarray(k,k+3);
                if(r>215&&g>147&&b>95)highlight=true;
            }
            assert(highlight,'Missing copper highlight at '+JSON.stringify({x,firstHighlight,lastHighlight}));
            if(image.width===1207){
                const brown=4*(image.width*(box.y+2)+x);
                const shadow=4*(image.width*(box.y+5)+x);
                assert(image.data[brown]>115&&image.data[brown]<156&&image.data[brown+1]<85,'Missing upper brown edge');
                assert(image.data[shadow]+15<image.data[brown],'Missing shadow between the two bands');
            }
        }
        wood(x,lastY);
    }
    for(let y=lastY-2;y<=lastY;y++){wood(box.x,y);wood(lastX,y);}
}
function checkSquareShell(shell){
    assert.equal(differences(panelTexture,shell,{x:0,y:0,width:1207,height:1096}),0);
    const previous=PNG.sync.read(fs.readFileSync(path.join(root,'art-source/ui/popup-ivory-field-20261113/popup-parchment-panel.png')));
    for(const y of [0,1076])
        assert.equal(differences(previous,shell,{x:0,y,width:shell.width,height:20}),0,'Copper trim');
    const field=shell.data.subarray(4*shell.width*20,4*shell.width*1076);
    const lightTerracotta=Buffer.alloc(field.length,Buffer.from([226,194,172,255]));
    assert(field.equals(lightTerracotta),'Solid light terracotta popup background');
}
async function checkTabEdges(page,screen,background){
    const atlas=PNG.sync.read(fs.readFileSync(path.join(root,'assets/resources/art/navigation-tab-art.png')));
    const previous=PNG.sync.read(fs.readFileSync(path.join(root,'art-source/ui/navigation-icon-spacing-20261113/navigation-tab-art.png')));
    const frames=await page.evaluate(()=>Object.fromEntries(__project.game.bottomNavigation.normalArt.map(group=>{
        const sprite=group.children.find(n=>n.name.startsWith('BottomNavIcon-'));
        const {x,y,width,height}=sprite.getComponent('cc.Sprite').spriteFrame.rect;
        return [sprite.name,{x,y,width,height}];
    })));
    for(const id of ['character','equipment','shop']){
        const name='BottomNavIcon-'+id,frame=frames[name],visual=await bounds(page,name);
        let restored=0,checked=0;
        for(let y=0;y<frame.height;y++)for(let x=0;x<frame.width;x++){
            const k=4*((frame.y+y)*atlas.width+frame.x+x);
            if(y>=frame.height-2||y<2||x<2||x>=frame.width-2)assert.equal(atlas.data[k+3],0,name+' transparent gutter');
            if(y>frame.height*.75&&atlas.data[k+3]>220&&previous.data[k+3]<32)restored++;
        }
        assert(restored>30,name+' missing restored lower rim');
        // Compare the opaque lower rim against the background at its actual drawn position.
        for(let y=Math.ceil(visual.y+visual.height*.85);y<visual.y+visual.height;y++)for(let x=Math.ceil(visual.x);x<visual.x+visual.width;x++){
            const u=Math.floor((x+.5-visual.x)/visual.width*frame.width);
            const v=Math.floor((y+.5-visual.y)/visual.height*frame.height);
            if(u<2||v<2||u>=frame.width-2||v>=frame.height-2)continue;
            const k=4*((frame.y+v)*atlas.width+frame.x+u),pixel=4*(y*screen.width+x);
            if([-1,0,1].some(dy=>[-1,0,1].some(dx=>atlas.data[k+4*(dy*atlas.width+dx)+3]<245)))continue;
            if([0,1,2].every(c=>Math.abs(atlas.data[k+c]-background.data[pixel+c])<42))continue;
            assert([0,1,2].some(c=>Math.abs(screen.data[pixel+c]-background.data[pixel+c])>15),name+' clipped lower rim in render');
            checked++;
        }
        assert(checked>20,name+' visible lower rim samples');
    }
}
function samePixels(expected,actual,box,label){
    // At fractional scale Chrome's sampling of the same copper texel can round one RGB
    // level differently when Cocos rebuilds a draw batch. The native render is exact.
    const tolerance=expected.width===1207?0:1,samples=[];
    let count=0;
    for(let y=box.y;y<box.y+box.height;y++)for(let x=box.x;x<box.x+box.width;x++){
        const k=4*(y*expected.width+x);
        if(expected.data.readUInt32LE(k)===actual.data.readUInt32LE(k))continue;
        if(expected.data[k+3]===actual.data[k+3]&&[0,1,2].every(i=>Math.abs(expected.data[k+i]-actual.data[k+i])<=tolerance))continue;
        count++;
        if(samples.length<12)samples.push([x,y,expected.data.subarray(k,k+3).toString('hex'),actual.data.subarray(k,k+3).toString('hex')]);
    }
    assert.equal(count,0,label+' exceeded RGB tolerance at '+JSON.stringify(samples));
}
async function check(browser,width,height){
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<700});
    const p=await context.newPage(),issues=[],requested=[];
    try{
        p.on('pageerror',e=>issues.push(e.message));
        p.on('console',m=>{if(['error','warning'].includes(m.type()))issues.push(m.text());});
        p.on('response',r=>{requested.push(r.url());if(r.status()>=400)issues.push(r.url()+' '+r.status());});
        await p.goto('http://127.0.0.1:9400/?map=mengzhong&test=1');
        await p.waitForFunction(()=>window.__demoReady&&__project.ui,null,{timeout:120000});
        await p.evaluate(()=>document.fonts.ready.then(()=>true));await frame(p);
        const click=async name=>{
            const b=await bounds(p,name),x=b.x+b.width/2,y=b.y+b.height/2;
            if(width<700)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
            await frame(p);
        };
        const nav=id=>click('BottomNav-'+id);
        const ready=async id=>{
            await p.waitForFunction(id=>__project.ui.phase==='ready'&&__project.ui.state.page===id&&
                __project.ui.main?.root.activeInHierarchy,id);
            await frame(p);
        };
        const storage=()=>p.evaluate(()=>JSON.stringify(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
        const before=await storage(),base=await bounds(p,'BottomNavigation');
        const fetched=name=>{
            const {uuid}=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/art',name+'.png.meta')));
            return requested.some(url=>url.includes(uuid+'.png'));
        };
        assert(fetched('navigation-copper-strip')&&fetched('navigation-tab-art'));assert(!fetched('popup-parchment-panel'));
        const boxes=await Promise.all(pages.map(id=>bounds(p,'BottomNav-'+id)));
        const canvas=await p.locator('canvas').boundingBox();
        assert(Math.abs(base.x-canvas.x)<.01&&Math.abs(base.width-canvas.width)<.01);
        assert(Math.abs(base.y+base.height-canvas.y-canvas.height)<.01);
        const aspect=await p.evaluate(()=>{
            const bar=__project.game.bottomNavigation.root.getComponent('cc.UITransform');
            return bar.height/bar.width;
        });
        assert(Math.abs(aspect-160/1207)<1e-7);
        assert(Math.abs(base.height-base.width*160/1207)<.5,JSON.stringify(base));
        const rim=await bounds(p,'BottomNavigationTopRim');
        assert(Math.abs(rim.y-base.y)<.01&&Math.abs(rim.x-base.x)<.01&&Math.abs(rim.width-base.width)<.01);
        assert(Math.abs(rim.height/base.height-12/160)<.0001);
        boxes.forEach((box,i)=>{
            assert(Math.abs(box.height-base.height)<.01);
            if(i)assert(Math.abs(box.x-boxes[i-1].x-boxes[i-1].width)<.01);
        });
        for(const id of pages){
            const visual=await bounds(p,'BottomNavIcon-'+id);
            assert(Math.abs(visual.height/(base.height/160)-103*.8)<.01,id+' icon height');
        }
        for(const id of ['skills','backpack']){
            const caption=await bounds(p,'BottomNavLabel-'+id);
            assert(Math.abs(caption.width/(base.width/1207)-178*.8)<.01,id+' caption scale');
        }
        const capture=async name=>PNG.sync.read(await p.screenshot(name?{path:path.join(out,width+'-'+name+'.png')}:{ }));
        const idle=await capture('closed');
        const artwork=async active=>{
            await p.evaluate(active=>__project.game.bottomNavigation.normalArt.forEach(n=>{n.active=active;}),active);
            await frame(p);
        };
        await artwork(false);
        const blank=await capture();
        await artwork(true);
        if(width===1207)await checkTabEdges(p,idle,blank);
        const gaps={};
        for(const [i,box] of boxes.entries()){
            const id=pages[i],area=inner(box),scale=base.width/1207;
            const mid=Math.round(base.y+104*scale);
            let lastIcon=-1,firstCaption=Infinity,red=0,green=0;
            for(let y=Math.ceil(base.y+13*scale);y<area.y+area.height;y++){
                let ink=0;
                for(let x=area.x;x<area.x+area.width;x++){
                    const k=4*(idle.width*y+x),[r,g,b]=idle.data.subarray(k,k+3);
                    if(Math.max(Math.abs(r-blank.data[k]),Math.abs(g-blank.data[k+1]),Math.abs(b-blank.data[k+2]))<22)continue;
                    ink++;
                    if(y<mid&&r>150&&g<80&&r>2.9*g)red++;
                    if(y<mid&&g>125&&g>r*1.15&&g>b*1.5)green++;
                }
                if(ink<2)continue;
                if(y<mid)lastIcon=y;else firstCaption=Math.min(y,firstCaption);
            }
            assert(lastIcon>=0&&Number.isFinite(firstCaption),id+' missing artwork');
            gaps[id]=firstCaption-lastIcon-1;
            assert(gaps[id]>=Math.max(2,Math.floor(10*scale)),id+' visible label gap: '+gaps[id]);
            if(id==='character'||id==='shop')assert.equal(red,0,id+' notification dot');
            if(id==='equipment')assert(green>4,'equipment upgrade arrow');
        }
        checkCopperEdges(idle,base,null);
        if(width===850){
            await p.screenshot({path:path.join(out,'after.png'),clip:{x:canvas.x-4,y:height-140,width:canvas.width+8,height:140}});
        }
        const settled=()=>p.evaluate(()=>({page:__project.ui.state.page,paused:__project.game.paused,x:__project.game.bottomNavigation.overrideArt.active}));
        await p.evaluate(()=>__project.ui.testLoadDelay=900);
        await nav('backpack');assert.equal(await p.evaluate(()=>__project.ui.phase),'loading');
        assert.deepEqual(await settled(),{page:'backpack',paused:true,x:true});
        await nav('backpack');assert.deepEqual(await settled(),{page:null,paused:false,x:false});
        await p.waitForFunction(()=>!__project.ui.loadingPromise);
        assert.deepEqual(await settled(),{page:null,paused:false,x:false});
        const counts={};let pausedTime;
        for(let i=0;i<pages.length;i++){
            const id=pages[i];
            await nav(id);await ready(id);await bounds(p,names[i]);
            assert.deepEqual(await settled(),{page:id,paused:true,x:true});
            const time=await p.evaluate(()=>__project.game.battle.time);
            if(i===0)pausedTime=time;else assert.equal(time,pausedTime);
            assert.deepEqual(await bounds(p,'BottomNavigation'),base);
            const panel=await bounds(p,'MainPopup');
            assert(Math.abs(panel.y+panel.height-base.y)<.01);
            const active=await bounds(p,'PopupNavigationClose');
            assert(active.x>=boxes[i].x-1&&active.x+active.width<=boxes[i].x+boxes[i].width+1);
            const shot=await capture(['equipment','backpack'].includes(id)?id:null);
            if(width===390&&id==='equipment'){
                const top=Math.floor(panel.y)-6;
                const detail=new PNG({width:shot.width,height:shot.height-top});
                PNG.bitblt(shot,detail,0,top,detail.width,detail.height,0,0);
                fs.writeFileSync(path.join(out,'equipment-panel.png'),PNG.sync.write(detail));
            }
            checkCopperEdges(shot,base,active);
            counts[id]=boxes.map(b=>differences(idle,shot,inner(b)));
            counts[id].forEach((v,j)=>{
                if(i===j){assert(v>300,id+' did not change');return;}
                samePixels(idle,shot,inner(boxes[j]),id+' vs '+pages[j]);
            });
            if(id==='equipment'){
                const preview=await p.evaluate(()=>{
                    const ui=__project.ui,g=__project.game,n=ui.equipmentPage;
                    const names=[];function visit(n){names.push(n.name);n.children.forEach(visit);}visit(n);
                    const cam=g.canvas.getComponent('cc.Canvas').cameraComponent,h=cam.orthoHeight*2,w=h*cam.camera.aspect;
                    const r=document.querySelector('canvas').getBoundingClientRect();
                    const points=[[0,-78],[0,-180],[-145,-120],[145,-120],[150,-500]].map(([x,y])=>({
                        x:r.x+(n.worldPosition.x+n.worldScale.x*x-g.canvas.worldPosition.x+w/2)*r.width/w,
                        y:r.y+(g.canvas.worldPosition.y+h/2-n.worldPosition.y-n.worldScale.y*y)*r.height/h}));
                    return {names,points,position:[ui.preview.root.position.x,ui.preview.root.position.y],
                        scale:[ui.preview.body.scale.x,ui.preview.body.scale.y],
                        shadow:ui.preview.root.children.filter(c=>c.name==='Shadow').length};
                });
                assert(!preview.names.includes('PreviewBackdrop')&&!preview.names.includes('Courtyard'),'No equipment preview scenery');
                assert(!preview.names.includes('EquipmentInventoryWell')&&!preview.names.includes('EquipmentTitle'),'Original page structure');
                assert.deepEqual(preview.position,[-14,-430]);assert.deepEqual(preview.scale,[.58,.58]);assert.equal(preview.shadow,1);
                for(const point of preview.points){
                    const x=Math.round(point.x),y=Math.round(point.y),k=4*(shot.width*y+x);
                    assert([226,194,172].every((v,c)=>Math.abs(shot.data[k+c]-v)<=1),'Shared popup field at '+JSON.stringify({point,rgb:[...shot.data.subarray(k,k+3)]}));
                }
                await click('Worn-weapon');assert(await p.evaluate(()=>!!__project.ui.state.detail));
                await nav(id);assert(!await p.evaluate(()=>__project.ui.state.detail));
                assert.equal((await settled()).page,id);
            }
            if(width===1207&&id==='skills'){
                await p.evaluate(()=>__project.ui.main.content.active=false);await frame(p);
                const shell=PNG.sync.read(await p.screenshot({clip:{x:Math.round(panel.x),y:Math.round(panel.y),width:1207,height:1096}}));
                checkSquareShell(shell);
                const detail=new PNG({width:shell.width,height:69});
                PNG.bitblt(shell,detail,0,0,detail.width,detail.height,0,0);
                fs.writeFileSync(path.join(out,'popup-top-detail.png'),PNG.sync.write(detail));
                await p.evaluate(()=>__project.ui.main.content.active=true);await frame(p);
            }
        }
        await nav('shop');assert.deepEqual(await settled(),{page:null,paused:false,x:false});
        samePixels(idle,await capture(),inner(base),'closed again');
        for(const id of pages){
            await nav(id);await ready(id);await nav(id);
            assert.deepEqual(await settled(),{page:null,paused:false,x:false});
        }
        const middle=boxes[2],cx=middle.x+middle.width/2,cy=middle.y+middle.height/2;
        await p.mouse.move(cx,cy);await p.mouse.down();await p.mouse.move(cx,cy-45,{steps:4});
        await p.mouse.move(cx,cy,{steps:4});await p.mouse.up();await frame(p);
        assert.deepEqual(await settled(),{page:null,paused:false,x:false});
        assert(fetched('popup-parchment-panel'));assert(!fetched('popup-shell-reference'));
        for(const [anchor,enterFrom] of [['top','top'],['center','fade'],['center','top'],['bottom','bottom'],['bottom','none']]){
            const entry=await p.evaluate(async({anchor,enterFrom})=>{
                await __project.openPanel('backpack',{anchor,enterFrom});
                const ui=__project.ui,n=ui.main.root,h=n.getComponent('cc.UITransform').height*n.scale.y;
                const target=anchor==='center'?0:(ui.height-h)/2*(anchor==='top'?1:-1);
                const samples=[];
                function capture(){samples.push({y:n.position.y,opacity:n.getComponent('cc.UIOpacity')?.opacity??255});}
                capture();const start=performance.now();
                do{await new Promise(resolve=>requestAnimationFrame(resolve));capture();}while(performance.now()-start<250);
                return {target,samples};
            },{anchor,enterFrom});
            assert(entry.samples.every(sample=>Math.abs(sample.y-entry.target)<.0001&&sample.opacity===255),
                JSON.stringify({anchor,enterFrom,entry}));
            await ready('backpack');
            assert.deepEqual(await settled(),{page:'backpack',paused:true,x:false});
            const panel=await bounds(p,'MainPopup');
            if(anchor==='top')assert(Math.abs(panel.y)<1);
            if(anchor==='center')assert(Math.abs(panel.y+panel.height/2-height/2)<1);
            if(anchor==='bottom')assert(Math.abs(panel.y+panel.height-height)<1);
            assert.deepEqual(await bounds(p,'BottomNavigation'),base);
            if(anchor!=='bottom'){
                const standalone=await capture(width===390&&anchor==='top'?'standalone-top':null);
                samePixels(idle,standalone,inner(base),anchor+' '+enterFrom);
            }
            await p.keyboard.press('Escape');await frame(p);
            assert.deepEqual(await settled(),{page:null,paused:false,x:false});
        }
        await p.evaluate(()=>__project.game.openNavigationPage('equipment',{anchor:'center',enterFrom:'top'}));
        await ready('equipment');assert.deepEqual(await settled(),{page:'equipment',paused:true,x:true});
        const centered=await bounds(p,'MainPopup');assert(Math.abs(centered.y+centered.height/2-height/2)<1);
        await nav('equipment');assert.deepEqual(await settled(),{page:null,paused:false,x:false});
        await p.evaluate(()=>{
            __project.game.bottomNavigation.root.active=false;
            return __project.game.openPopup('skills',{anchor:'top',enterFrom:'none'});
        });
        await ready('skills');assert(Math.abs((await bounds(p,'MainPopup')).y)<1);
        assert.equal(await p.evaluate(()=>__project.game.bottomNavigation.root.active),false);
        await p.keyboard.press('Escape');await frame(p);assert.deepEqual(await settled(),{page:null,paused:false,x:false});
        await p.evaluate(()=>__project.game.bottomNavigation.root.active=true);
        assert.equal(await storage(),before);assert.deepEqual(issues,[]);
        console.log('PASS',width,height,counts);
        return {width,height,base,counts,gaps,issues,separateLazyLoad:true,standaloneAnchors:['top','center','bottom'],
            directEntry:true,legacyEntryHintsIgnored:true,centeredNavigationOpener:true,saveUnchanged:true};
    }finally{await context.close();}
}
(async()=>{
    fs.mkdirSync(out,{recursive:true});
    checkBuild();
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        const results=[];
        for(const [w,h] of [[320,568],[390,844],[850,1280],[1207,2147]])results.push(await check(browser,w,h));
        fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2)+'\n');
        const comparison=new PNG({width:390*3,height:290});
        ['closed','equipment','backpack'].forEach((name,i)=>{
            const shot=PNG.sync.read(fs.readFileSync(path.join(out,'390-'+name+'.png')));
            PNG.bitblt(shot,comparison,0,shot.height-comparison.height,shot.width,comparison.height,i*shot.width,0);
        });
        fs.writeFileSync(path.join(out,'comparison.png'),PNG.sync.write(comparison));
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
