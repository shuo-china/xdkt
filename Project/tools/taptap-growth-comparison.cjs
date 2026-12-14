// Read the rules from two immutable H5 builds through their actual gameplay modules.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const baseline='4931eb48d0954563';
const root=path.resolve(__dirname,'../build/mobile-web');
const out=path.resolve(__dirname,'../../outputs/linear-enhancement-taptap-20261130');
const current=process.argv[2]??JSON.parse(fs.readFileSync(path.join(root,'current.json'),'utf8')).release;

async function snapshot(browser,release){
    const context=await browser.newContext({viewport:{width:390,height:844}}),errors=[];
    try{
        const page=await context.newPage();
        page.on('pageerror',e=>errors.push(e.message));
        const url='http://127.0.0.1:9400/v/'+release+'/';
        // The shared preview redirects old entry pages. Serve only the pinned HTML from disk.
        await page.route(u=>u.origin==='http://127.0.0.1:9400'&&u.pathname==='/v/'+release+'/',route=>
            route.fulfill({path:path.join(root,release,'index.html'),contentType:'text/html; charset=utf-8'}));
        await page.goto(url+'?map=mengzhong&test=1');
        await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economy,null,{timeout:90000});
        assert.equal(new URL(page.url()).pathname,'/v/'+release+'/');
        const data=await page.evaluate(async()=>{
            const read=name=>System.import('chunks:///_virtual/'+name+'.ts');
            const [{MAP_MONSTER_SPAWNS},{monsterTemplateForMap},{REVIVAL_COST}]=await Promise.all(
                ['MapMonsterSpawns','MonsterTemplates','EconomyStore'].map(read));
            const g=__project.game,e=g.economy,Battle=g.battle.constructor;
            const {JsonAsset}=await System.import('cc');
            const world=(await g.load('data/mengzhong-world-map',JsonAsset)).json;
            const maps=g.mapCatalog.maps.filter(entry=>entry.mode==='field').map(map=>{
                const arena=new Battle(g.battle.data,{id:map.id,width:24,height:24,heroSpawn:{x:0,y:0},obstacles:[],wolfSpawns:[],seed:9});
                const grouped=new Map();
                for(const spawn of MAP_MONSTER_SPAWNS[map.id]){
                    const {monsterId:kind,spawnId}=spawn,template=monsterTemplateForMap(map.id,kind);
                    const {reward,drop,respawnMs,isBoss}=e.rewardPlan(map.id,kind,spawnId);
                    const u=arena.create(1,kind,{x:1.15,y:0}),step=arena.stepMs;
                    const period=(Math.ceil(u.skill.delayTime/step)+Math.ceil(u.skill.reloadTime/step)+1)*step;
                    const groups=e.eligibleDropGroups??e.monsterLoot.groups;
                    const meta=new Map(e.catalog.map(i=>[i.id,i]));
                    const tierMiss=new Map(),oddsByItem={};
                    const combine=(id,p)=>{oddsByItem[id]=1-(1-(oddsByItem[id]??0))*(1-p);};
                    const recordTier=(tier,p)=>tierMiss.set(tier,(tierMiss.get(tier)??1)*(1-p));
                    // Exclusive draws share a single roll. Per-item drops use one roll for every item.
                    let noEquipment=1;
                    const mainByTier=new Map();
                    for(const [group,weight] of Object.entries(drop.weights)){
                        const ids=groups[group];
                        const chance=drop.chanceBps/10000*weight/(drop.weightTotal??100)/ids.length;
                        for(const id of ids){
                            const tier=meta.get(id).tier;
                            combine(id,chance);
                            if(drop.mode==='perItem'){recordTier(tier,chance);noEquipment*=1-chance;}
                            else mainByTier.set(tier,(mainByTier.get(tier)??0)+chance);
                        }
                    }
                    if(drop.mode!=='perItem')noEquipment*=1-drop.chanceBps/10000;
                    for(const [tier,p] of mainByTier)recordTier(tier,p);
                    if(drop.lowerBand){
                        const ids=groups[drop.lowerBand.group],p=drop.lowerBand.chanceBps/10000;
                        const lowerByTier=new Map();
                        for(const id of ids){
                            const tier=meta.get(id).tier;
                            combine(id,p/ids.length);
                            lowerByTier.set(tier,(lowerByTier.get(tier)??0)+p/ids.length);
                        }
                        for(const [tier,p] of lowerByTier)recordTier(tier,p);
                        noEquipment*=1-p;
                    }
                    for(const entry of drop.independent??[]){
                        const p=entry.chanceBps/10000;
                        combine(entry.catalogId,p);recordTier(meta.get(entry.catalogId).tier,p);noEquipment*=1-p;
                    }
                    const any=1-noEquipment,tierOdds=Object.fromEntries([...tierMiss].map(([tier,miss])=>[tier,1-miss]));
                    const row={kind,name:template.name,isBoss,hp:u.maxHp,atk:u.attackRange,period,
                        dps:u.attackRange.reduce((n,x)=>n+x,0)*500/period,reward,drop,respawnMs,any,tierOdds,oddsByItem};
                    const key=JSON.stringify(row),existing=grouped.get(key);
                    if(existing)existing.count+=spawn.count;else grouped.set(key,{...row,count:spawn.count});
                }
                return {id:map.id,name:map.sceneName??map.name,rows:[...grouped.values()]};
            });
            const starter=e.snapshot.instances[0], config=e.config;
            const weaponOnly=e.enhancementQuote(starter.instanceId).attackMaxPerLevel!==undefined;
            const equip=e.catalog.map(i=>({id:i.id,name:i.name,kind:i.kind,tier:i.tier,level:i.requiredLevel,
                attack:i.attack,attributes:i.attributes,price:e.market.prices.get(i.id)}));
            const examples=Object.fromEntries(['木剑','王者之刃','布衣','王者项链'].map(name=>{
                const item=e.catalog.find(i=>i.name===name);
                if(!item||(weaponOnly&&item.kind!=='weapon'))return [name,null];
                const live=e.state.instances.find(i=>i.instanceId===starter.instanceId),saved={...live};
                const levels=Array.from({length:21},(_,level)=>{
                    Object.assign(live,{catalogId:item.id,enhancement:level,credit:{gold:0,yuanbao:0}});
                    const q=e.enhancementQuote(live.instanceId);
                    return {gold:q.fullGold,diamonds:q.fullYuanbao,chance:q.successChance,
                        growth:q.attributeBonusBpsPerLevel,attackMaxPerLevel:q.attackMaxPerLevel};
                });
                Object.assign(live,saved);
                return [name,levels];
            }));
            return {maps,equip,examples,economy:{membership:config.membership,skills:config.skills,
                bloodstones:config.bloodstones,initialGrant:config.initialGrant,revivalCost:REVIVAL_COST,
                world:world.regions.filter(r=>r.enabled&&r.targetScene).map(r=>({name:r.name,id:r.id,cost:r.teleportCost}))}};
        });
        assert.deepEqual(errors,[]);
        return {release,...data};
    }finally{await context.close();}
}

(async()=>{
    assert.notEqual(current,baseline);
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        const data=await Promise.all([snapshot(browser,baseline),snapshot(browser,current)]);
        fs.mkdirSync(out,{recursive:true});
        fs.writeFileSync(path.join(out,'release-comparison.json'),JSON.stringify(data,null,2));
        for(const b of data)console.log(b.release,b.maps.map(m=>m.id+':'+m.rows.length).join(' '));
    }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
