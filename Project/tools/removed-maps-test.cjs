// Uses new, isolated headless contexts; never attaches to the user's browser.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ts=require('typescript'),{chromium}=require('playwright');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {parseMapCatalog,resolveMap,loadConfiguredMap,mapUrl}=require('../assets/scripts/MapCatalog.ts');
const root=path.resolve(__dirname,'..'),revision='remove-plague-novice-maps-20261113';
const out=path.join(root,'reports',revision),art=path.join(root,'art-source/maps',revision);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const catalog=parseMapCatalog(read(path.join(root,'assets/resources/data/map-catalog.json')));
const previous=read(path.join(art,'before/assets/resources/data/map-catalog.json'));
const removed=['noviceCamp','plagueLand'];
const base=process.env.PROJECT_TEST_URL||'http://127.0.0.1:9400/';
const storage=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
let browser;
(async()=>{
    assert.equal(catalog.defaultId,'mengzhong');
    assert.deepEqual(catalog.maps,previous.maps.filter(m=>!removed.includes(m.id)));
    for(const id of [null,'unknown',...removed]){
        assert.equal(resolveMap(catalog,id).id,'mengzhong');
        const calls=[];
        const selected=await loadConfiguredMap(catalog,id,async resource=>{
            calls.push(resource);return read(path.join(root,'assets/resources',resource+'.json'));
        });
        assert.equal(selected.map.id,'mengzhong');
        assert.deepEqual(calls,['data/maps/mengzhong']);
    }
    for(const id of removed)assert.throws(()=>mapUrl(catalog,id,base),/not registered/);
    for(const map of catalog.maps)assert.equal(new URL(mapUrl(catalog,map.id,base)).searchParams.get('map'),map.id);
    const {uuid}=read(path.join(root,'assets/resources/data/map-catalog.json.meta'));
    const compiledPath=`assets/resources/import/${uuid.slice(0,2)}/${uuid}.json`;
    const compiled=read(path.join(root,'build/web-desktop',compiledPath));
    assert.deepEqual(compiled[5][0][2],catalog);
    assert.deepEqual(await (await fetch(new URL(compiledPath,base))).json(),compiled);
    browser=await chromium.launch({channel:'chrome',headless:true});
    const results=[];
    for(const [width,height] of [[1280,900],[390,844],[320,568]]){
        const context=await browser.newContext({viewport:{width,height}});
        const p=await context.newPage(),errors=[],warnings=[];
        p.on('pageerror',e=>errors.push(e.stack));
        p.on('console',m=>{if(m.type()==='error')errors.push(m.text());if(m.type()==='warning')warnings.push(m.text());});
        p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
        await context.addInitScript(()=>{
            if(!localStorage.getItem('removed-map-save-check')){
                localStorage.setItem('removed-map-save-check','preserved');
                localStorage.setItem('project.monster','zumaGuardian');
            }
        });
        const ready=()=>p.waitForFunction(()=>window.__demoReady&&window.__project?.ui,null,{timeout:120000});
        const checkTown=async()=>{
            const state=await p.evaluate(()=>{const g=__project.game;g.pauseController.set('removed-maps-qa',true);return {id:g.map.id,mode:g.mapDefinition.mode,units:g.battle.units.length,catalog:g.mapCatalog};});
            assert.equal(state.id,'mengzhong');assert.equal(state.mode,'safe');assert.equal(state.units,1);
            assert.deepEqual(state.catalog,catalog);
            assert.equal(new URL(p.url()).searchParams.get('map'),'mengzhong');
            await p.evaluate(()=>__project.game.pauseController.set('removed-maps-qa',false));
        };
        await p.goto(base+'?test=1');await ready();await checkTown();
        const initialStorage=await storage(p);
        await p.screenshot({path:path.join(out,`${width}-default-town.png`)});
        await p.locator('#project-map-selection button').click();
        assert.deepEqual(await p.locator('#project-map-dialog a').evaluateAll(nodes=>nodes.map(n=>n.dataset.mapId)),catalog.maps.map(m=>m.id));
        assert.doesNotMatch(await p.locator('#project-map-dialog').innerText(),/新手森林|瘟疫之地/);
        await p.screenshot({path:path.join(out,`${width}-map-menu.png`)});
        await p.getByRole('button',{name:'返回',exact:true}).click();
        await p.getByRole('button',{name:'调试',exact:true}).click();
        assert.doesNotMatch(await p.locator('#project-debug').innerText(),/新手森林|瘟疫之地/);
        await p.getByRole('button',{name:'调试',exact:true}).click();
        assert.deepEqual(await storage(p),initialStorage,'Menus preserve all existing local storage');
        for(const id of removed){
            await p.goto(base+`?map=${id}&monster=zumaGuardian&spawn=all&test=1`);
            await ready();await checkTown();
            assert.deepEqual(await storage(p),initialStorage,'Old map links preserve all existing local storage');
            await p.reload();await ready();await checkTown();
            assert.deepEqual(await storage(p),initialStorage,'Reload preserves all existing local storage');
        }
        // Exercise a real surviving menu link and the existing return-to-town action.
        await p.locator('#project-map-selection button').click();
        await p.locator('#project-map-dialog a[data-map-id="squareForest"]').click();
        await ready();assert.equal(await p.evaluate(()=>__project.game.map.id),'squareForest');
        await Promise.all([p.waitForURL(url=>url.searchParams.get('map')==='mengzhong'),p.evaluate(()=>__project.game.returnToMengzhong())]);
        await ready();await checkTown();
        assert.deepEqual(await storage(p),initialStorage,'Travel preserves all existing local storage');
        if(width===1280){
            for(const map of catalog.maps){
                await p.goto(base+`?map=${map.id}&test=1`);await ready();
                assert.equal(await p.evaluate(()=>__project.game.map.id),map.id);
                await p.evaluate(()=>__project.game.pauseController.set('removed-maps-qa',true));
            }
        }
        assert.deepEqual(errors,[]);assert.deepEqual(warnings,[]);
        const result={width,height,defaultTown:true,removedLinksFallbackAndReload:true,menusExcludeRemovedMaps:true,savePreserved:true,travelAndReturn:true,remainingMapLoads:width===1280?catalog.maps.map(m=>m.id):['squareForest','mengzhong'],errors,warnings};
        results.push(result);console.log('PASS',JSON.stringify(result));await context.close();
    }
    fs.writeFileSync(path.join(out,'validation.json'),JSON.stringify({revision,compiledCatalogMatches:true,modelFallbackOnlyLoadsTown:true,remainingDefinitionsUnchanged:true,results},null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();});
