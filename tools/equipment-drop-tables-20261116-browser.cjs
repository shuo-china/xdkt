const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}
}).outputText,f);

const {createMonsterLoot}=require('../assets/scripts/MonsterLootTables.ts');
const {monsterTemplateForMap}=require('../assets/scripts/MonsterTemplates.ts');
const {MAP_MONSTER_SPAWNS}=require('../assets/scripts/MapMonsterSpawns.ts');
const catalog=require('../assets/resources/data/backpack-catalog.json').items;
const economyConfig=require('../assets/resources/data/economy-config.json');
const eligible=new Set(economyConfig.recycle.filter(row=>row.randomDropEligible).map(row=>row.itemId));
const expected=createMonsterLoot(catalog);
const priorities={evilCentipede:'凌风',corpseKing:'赤血魔剑',whiteBoar:'命运之刃',niumoKing:'裁决之杖',womaLeader:'屠龙',
    huangquanLeader:'强化雷霆项链',demonDragonBruiser:'王者战甲',magicDragonLord:'天龙圣剑'};

function expectedEncounter(map,kind) {
    const template=monsterTemplateForMap(map,kind);
    const id=template.reward.lootTableId,table=expected.tables[id];
    const ids=Object.keys(table.weights).flatMap(group=>expected.groups[group]);
    const items=catalog.filter(i=>eligible.has(i.id)&&ids.includes(i.id));
    const item=priorities[kind]?items.find(i=>i.name===priorities[kind])
        :items.reduce((highest,i)=>i.requiredLevel>highest.requiredLevel?i:highest);
    assert(item,kind);
    let prior=0;
    for(const [group,weight] of Object.entries(table.weights)){
        const choices=catalog.filter(i=>eligible.has(i.id)&&expected.groups[group].includes(i.id));
        const index=choices.findIndex(i=>i.id===item.id);
        if(index!==-1)return {kind,tableId:id,boss:template.category==='boss',itemId:item.id,
            groupRoll:(prior+weight/2)/table.weightTotal,itemRoll:(index+.5)/choices.length};
        prior+=weight;
    }
    throw Error('Missing intended drop for '+kind);
}

async function checkMap(page,map,kinds,width){
    const url=new URL(process.argv[2]||'http://127.0.0.1:9400/');
    url.searchParams.set('map',map);
    url.searchParams.set('test','1');
    await page.goto(url.href);
    await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economy,null,{timeout:90000});
    const start=await page.evaluate(()=>{
        const g=window.__project.game;g.paused=true;
        return {map:g.battle.map.id,loot:g.economy.monsterLoot,
            eligible:g.economy.config.recycle.filter(r=>r.randomDropEligible).map(r=>r.itemId)};
    });
    assert.equal(start.map,map);
    assert.deepEqual(start.loot,expected,'Published level bands and weights');
    assert.deepEqual(new Set(start.eligible),eligible,'Published eligibility');
    const forceDrop=width===390;
    for(const kind of kinds){
        const pick=expectedEncounter(map,kind);
        const result=await page.evaluate(({pick,forceDrop})=>{
            const g=window.__project.game,b=g.battle,e=g.economy;
            const target=b.units.find(u=>u.kind===pick.kind&&u.hp>0&&u.economyKey);
            if(!target)throw Error('Missing credited live monster '+pick.kind);
            const plan=e.rewardPlan(b.map.id,target.kind,target.economyKey);
            const before=e.ownedItems.length,oldRandom=e.random;
            const queue=[0,0]; // Gold and diamond amount. A monster with a diamond chance also rolls that chance.
            if(plan.reward.yuanbaoChanceBps!==undefined)queue.push(0);
            queue.push(forceDrop?0:.999999);
            if(forceDrop)queue.push(pick.groupRoll,pick.itemRoll);
            e.random=(_s,stream)=>{
                if(stream==='dropBonusRng')return .999999;
                if(!queue.length)throw Error('Unexpected economy roll '+pick.kind);
                return queue.shift();
            };
            try{
                b.events=[];
                b.applyHit({...b.hero,attrs:{...b.hero.attrs,3:1000000}},target,{dmg:10000});
                const receipt=b.events.find(event=>event.type==='death'&&event.unit===target.id)?.reward;
                if(!receipt)throw Error('Missing death reward '+target.kind);
                g.consumeEvents();
                return {table:plan.reward.lootTableId,boss:receipt.boss,items:receipt.items,extra:queue.length,
                    added:e.ownedItems.length-before,fx:g.equipmentDrops.active.map(effect=>effect.item.id),
                    saved:JSON.parse(localStorage.getItem(e.key)).instances.slice(before).map(instance=>instance.catalogId)};
            }finally{e.random=oldRandom;}
        },{pick,forceDrop});
        const want=forceDrop?[pick.itemId]:[];
        assert.equal(result.table,pick.tableId,kind);
        assert.equal(result.boss,pick.boss,kind);
        assert.equal(result.extra,0,kind);
        assert.deepEqual(result.items,want,kind);
        assert.deepEqual(result.saved,want,kind);
        assert.equal(result.added,want.length,kind);
        if(forceDrop)assert(result.fx.includes(pick.itemId),kind+' ground item');
    }
    console.log('PASS published kill settlement',width,map,kinds.length,'species');
}

(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try{
        for(const width of [390,1280]){
            const context=await browser.newContext({viewport:{width,height:width===390?844:900}});
            const page=await context.newPage(),errors=[];
            page.on('pageerror',error=>errors.push(error.message));
            page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
            for(const [map,spawns] of Object.entries(MAP_MONSTER_SPAWNS)){
                const kinds=[...new Set(spawns.map(s=>s.monsterId))];
                if(kinds.length)await checkMap(page,map,kinds,width);
            }
            const before=await page.evaluate(()=>localStorage.getItem(window.__project.game.economy.key));
            await page.reload();
            await page.waitForFunction(()=>window.__demoReady&&window.__project?.game?.economy,null,{timeout:90000});
            const after=await page.evaluate(()=>localStorage.getItem(window.__project.game.economy.key));
            assert.equal(after,before,'Isolated rewards survive reload');
            assert.deepEqual(errors,[]);
            await context.close();
        }
    }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
