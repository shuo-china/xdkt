// Seeded field economy campaign. Encounters use an attack-throughput approximation calibrated
// with the Battle engine. Item rolls, cooldowns, prices, purchases and equipment use EconomyStore.
const fs = require('node:fs');
const path = require('node:path');
const {Worker, isMainThread, workerData, parentPort} = require('node:worker_threads');
const {Battle, EconomyStore, cumulativeExperience, original, config, bag, stones} = require('./growth-combat-fixture.cjs');
const {applyConfiguredMonsterSpawns} = require('../assets/scripts/MapMonsterSpawns.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const {monsterTemplateForMap} = require('../assets/scripts/MonsterTemplates.ts');
const {crystalAttackIntervalMs} = require('../assets/scripts/WarriorProgression.ts');
const {resolveAttributes} = require('../assets/scripts/CharacterAttributes.ts');
const fieldsCatalog = require('../assets/resources/data/map-catalog.json');
const world = require('../assets/resources/data/mengzhong-world-map.json');
const ids = ['squareForest','centipedeCave','lostDesert','womaForestTemple','womaTemple','demonDragonWasteland','scorchingCanyon'];
const skillIds=['gongsha','cisha','liehuo','kaitian','zhuri'];
const slots={weapon:['weapon'],outfit:['outfit'],necklace:['necklace'],bracelet:['braceletLeft','braceletRight'],ring:['ringLeft','ringRight']};
const catalog=new Map(bag.map(i=>[i.id,i]));
const tier=i=>config.tierOrder.indexOf(i.tier);
const shop=bag.filter(i=>tier(i)<2);
const maps=ids.map(id=>{
    const def=fieldsCatalog.maps.find(f=>f.id===id && f.enabled!==false);
    const map=approvedDisplayMap(applyConfiguredMonsterSpawns({...require('../assets/resources/'+def.resource+'.json'),id}));
    const camps=Object.entries(map).filter(([k,v])=>k.endsWith('Spawns')&&Array.isArray(v)&&v.length).map(([k,sites])=>{
        const kind=k.slice(0,-6),m=monsterTemplateForMap(id,kind);
        return {kind,sites,m,boss:m.category==='boss'};
    });
    const fare=world.regions.find(r=>r.enabled&&r.targetScene===id).teleportCost;
    return {id,camps,boss:camps.find(c=>c.boss),normals:camps.filter(c=>!c.boss),fare:{gold:fare.amount,yuanbao:fare.yuanbao||0}};
});
function generator(seed){let state=seed>>>0;return ()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};}
const score=a=>(a.attack?.[0]+a.attack?.[1]||0)*.5+(a.defense?.[0]+a.defense?.[1]||0)*.48+(a.maxHp||0)*.028+
    (a.monsterDamageBonusBps||0)*.008+(a.attackSpeedBps||0)*.008+(a.criticalRateBps||0)*.009+(a.criticalDamageBps||0)*.002;
const baseScore=new Map(bag.map(i=>[i.id,score({...i.attributes,attack:i.attack})]));
const probeCache=new Map();
function skillThroughput(store,interval){
    const ms=Math.round(interval/50)*50;
    const key=ms+'/'+skillIds.map(id=>store.level(id)).join('');
    if(probeCache.has(key))return probeCache.get(key);
    function sample(attack){
        const map={id:'squareForest',width:30,height:30,heroSpawn:{x:0,y:0},obstacles:[],wolfSpawns:[],seed:92753};
        const b=new Battle(original,map);b.attachEconomy(store,map,false);
        const attrs={...b.characterAttributes,attackRange:[attack,attack],maxHp:1000000,criticalRateBps:0,
            attackIntervalMs:ms,attackSpeedBps:10000000/ms,monsterDamageBonusBps:0};
        b.applyAttributes(attrs);b.hero.hp=attrs.maxHp;
        const mob=b.create(1,'sheep',{x:1.1,y:0});mob.maxHp=mob.hp=10000000;b.units.push(mob);
        while(b.time<90000){b.step();b.events.length=0;}
        return (mob.maxHp-mob.hp)/90;
    }
    const low=sample(30),high=sample(100),slope=(high-low)/70;
    const result=[slope,low-30*slope];probeCache.set(key,result);return result;
}
function campaign(seed,route,dayHours,days=90){
    const random=generator(seed),born=1700000000000+seed;
    let elapsed=0,offline=0,now=()=>born+(elapsed+offline)*1000;
    const memory=new Map();const e=new EconomyStore(config,bag,stones,{getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)}, {},'run',now);
    // No browser or persistence I/O in a simulation. All currency and item mutations still run
    // in the production methods. Persistence and atomic failure are exercised in separate tests.
    e.transaction=fn=>fn(e.state);
    const cachedPlan=new Map(),rewardPlan=e.rewardPlan.bind(e);
    e.rewardPlan=(map,kind,site)=>{const key=site;if(!cachedPlan.has(key))cachedPlan.set(key,rewardPlan(map,kind,site));return cachedPlan.get(key);};
    const sources={normal:[0,0,0],boss:[0,0,0]};
    const ledger={},daily={},first={},scoreCache=new WeakMap(),killCount=Array(7).fill(0),kingLoot=new Map();
    let stage=0,level=1,stageEntered=-1,death=0,returnAt=0,backoff=0,hpFraction=1;
    let sums=[0,0],worn=[],attributes,dps,damageBonus,swingsPerSecond,regen,setKing=0,setDragon=0,earlySwap=false;
    const hour=()=>elapsed/3600;
    function log(name,g,d,sign){const row=ledger[name]??=[0,0];row[0]+=g;row[1]+=d;sums[0]+=g*sign;sums[1]+=d*sign;}
    const mark=k=>{if(first[k]===undefined)first[k]=hour();};
    function project(instance){let p=scoreCache.get(instance);if(!p||p.level!==instance.enhancement){const item=e.projectInstance(instance);p={level:instance.enhancement,item,score:score(item.attributes)};scoreCache.set(instance,p);}return p;}
    function manage(){
        const state=e.state,kept=new Set();
        for(const [kind,positions] of Object.entries(slots)){
            const all=state.instances.filter(i=>catalog.get(i.catalogId).kind===kind);
            const ranked=all.filter(i=>catalog.get(i.catalogId).requiredLevel<=level)
                .sort((a,b)=>{const aa=catalog.get(a.catalogId),bb=catalog.get(b.catalogId);
                    const collectible=Math.max(0,tier(bb)-3)-Math.max(0,tier(aa)-3);
                    return collectible||project(b).score-project(a).score;});
            const selected=ranked.slice(0,positions.length);
            selected.forEach((i,j)=>{if(state.equipped[positions[j]]!==i.instanceId)e.equip(positions[j],i.instanceId);kept.add(i.instanceId);});
            const future=all.filter(i=>catalog.get(i.catalogId).requiredLevel>level).sort((a,b)=>project(b).score-project(a).score);
            const reserve=new Map();for(const i of future){const n=reserve.get(i.catalogId)||0;if(n<positions.length){kept.add(i.instanceId);reserve.set(i.catalogId,n+1);}}
        }
        const dead=state.instances.filter(i=>!kept.has(i.instanceId)&&e.isRecyclable(i.instanceId)).map(i=>i.instanceId);
        if(dead.length){const r=e.recycle(dead);log('回收',r.gold,r.yuanbao,1);}
        worn=Object.values(state.equipped).map(id=>state.instances.find(i=>i.instanceId===id));
        setKing=worn.filter(i=>tier(catalog.get(i.catalogId))>=4).length;
        setDragon=worn.filter(i=>tier(catalog.get(i.catalogId))===5).length;
        if(setKing>=5)mark('king5');if(setDragon>=5)mark('dragon5');
        if(worn.some(i=>i.instanceId!=='eq-1'&&i.instanceId!=='eq-2')){mark('upgrade');if(hour()<=.5)earlySwap=true;}
    }
    function affordable(q,reserve){return q&&e.state.gold>=q.gold+reserve.gold&&e.state.yuanbao>=q.yuanbao+reserve.yuanbao;}
    function spend(name,q,action){action();log(name,q.gold,q.yuanbao,-1);}
    function buy(stage){
        const reserve=maps[stage].fare;
        function purchase(name,q,action){if(!affordable(q,reserve))return false;spend(name,q,action);return true;}
        const skill=()=>{for(const id of skillIds){const r=e.nextSkill(id);if(r&&!e.skillRequirement(id))purchase('技能',r,()=>e.upgradeSkill(id));}};
        skill();
        if(stage<=3)for(const [kind,positions] of Object.entries(slots)){
            const best=shop.filter(i=>i.kind===kind&&i.requiredLevel<=level).sort((a,b)=>baseScore.get(b.id)-baseScore.get(a.id))[0];
            if(!best)continue;for(const pos of positions){const current=e.state.instances.find(i=>i.instanceId===e.state.equipped[pos]);
                if((current?project(current).score:0)+.3>=baseScore.get(best.id))continue;
                const q=e.shopQuote(best.id);if(!purchase('商店',q,()=>e.equip(pos,e.buyEquipment(best.id))))break;}
        }
        const stoneTarget=[2,3,4,5,6,7,8][stage];
        while(e.stone<stoneTarget&&purchase('血石',e.nextStone,()=>e.upgradeStone())){}
        // A balanced buyer saves a share of gross receipts for membership and another for gear.
        const income=(ledger['怪物']?.[1]||0)+(ledger['回收']?.[1]||0);
        const vipShare=route==='vip'?.57:route==='enhance'?.19:.37;
        while(e.nextMembership&&config.membership[e.vip].cumulativeYuanbao<=income*vipShare
            &&purchase('VIP',e.nextMembership,()=>e.upgradeMembership())){}
        manage();
        const weapon=e.state.instances.find(i=>i.instanceId===e.state.equipped.weapon);
        const weaponGoal=[2,3,4,6,8,10,15][stage];
        const share=route==='enhance'?.71:route==='vip'?.24:.31;
        const gearSpend=()=>ledger['强化']?.[1]||0;
        const vipSpent=ledger['VIP']?.[1]||0;
        const vipReserve=e.nextMembership?Math.max(0, Math.floor(income*vipShare-vipSpent)):0;
        function tryEnhance(i,goal){
            const start=i.enhancement;
            for(let n=0;i.enhancement<goal&&n<12;n++){
                const q=e.enhancementQuote(i.instanceId);
                if(gearSpend()+q.yuanbao>share*income||e.wallet.yuanbao-q.yuanbao-reserve.yuanbao<vipReserve
                    ||!purchase('强化',q,()=>e.enhance(i.instanceId)))break;
                if(i.enhancement>=10)mark('plus10');
                if(i.enhancement>=15)mark('plus15');
                if(i.enhancement<start)break;
            }
        }
        if(weapon)tryEnhance(weapon,route==='enhance'?weaponGoal:Math.min(10,weaponGoal));
        skill();
    }
    function refresh(){
        const bonus=e.membershipBonus;
        const a=resolveAttributes(worn.map(i=>project(i).item).concat(e.stoneItem),'legacy',level,true,bonus.attackSpeedBonusBps);
        a.criticalRateBps+=bonus.criticalRateBonusBps;a.monsterDamageBonusBps+=bonus.monsterDamageBonusBps;
        const ms=crystalAttackIntervalMs(level,a.attackSpeedPoints)*10000/a.attackSpeedBps;
        const [slope,offset]=skillThroughput(e,ms);
        damageBonus=(1+a.monsterDamageBonusBps/10000)*(1+a.criticalRateBps/10000*(a.criticalDamageBps/10000-1));
        dps=slope*(a.attackRange[0]+a.attackRange[1])/2+offset;
        swingsPerSecond=1000/ms;
        attributes=a;regen=a.hpRegenMilli/1000;
    }
    function encounter(c){
        const t=c.m,avg=(t.attackRange[0]+t.attackRange[1])/2,def=(attributes.defenseRange[0]+attributes.defenseRange[1])/2;
        const width=(t.attackRange[1]-t.attackRange[0]+attributes.defenseRange[1]-attributes.defenseRange[0])/2;
        const hit=avg-def>=width?avg-def:avg-def<=-width?0:(avg-def+width)**2/(4*Math.max(.01,width));
        const monsterDefense=t.defenseRange?(t.defenseRange[0]+t.defenseRange[1])/2:0;
        const seconds=.7+t.hp/Math.max(1,(dps-monsterDefense*swingsPerSecond)*damageBonus),incoming=hit/(t.attackIntervalMs/1000+.09);
        return {seconds,net:Math.max(0,incoming-regen),loss:Math.max(0,incoming-regen)*seconds/attributes.maxHp};
    }
    function visit(preferred){
        const old=stageEntered;
        while(preferred>0&&!affordable(maps[preferred].fare,{gold:0,yuanbao:0}))preferred--;
        stage=preferred;manage();buy(stage);refresh();
        while(stage>0&&!affordable(maps[stage].fare,{gold:0,yuanbao:0}))stage--;
        const fare=maps[stage].fare;spend('传送',fare,()=>e.spendTravel(fare));
        stageEntered=stage;returnAt=elapsed+(old<0?180:1200);hpFraction=1;
    }
    let desired=0;manage();refresh();visit(0);
    for(let day=1;day<=days;day++){
        const end=day*dayHours*3600;
        while(elapsed<end){
            const lv=e.characterLevel;
            if(lv!==level){level=lv;manage();refresh();}
            desired=[1,11,22,30,40,52,60].filter(v=>v<=level).length-1;
            // Travel when the character can survive ordinary monsters there; re-evaluate after defeat.
            while(desired>0&&encounter(maps[desired].normals[0]).loss>.72)desired--;
            if(desired>=6&&setKing<3)desired=5;
            if(elapsed>=returnAt||(desired!==stage&&elapsed>=backoff)){
                elapsed=Math.min(end,elapsed+35);if(elapsed===end)break;
                visit(desired);backoff=elapsed+480;
            }
            const f=maps[stage],boss=f.boss,model=encounter(boss);
            const aliveOdds=Math.max(0,Math.min(1,(1.22-model.loss)/.44));
            const slotsAllowed=route==='patrol'?boss.sites.length:route==='auto'?1:Math.min(3,boss.sites.length);
            const ready=boss.sites.slice(0,slotsAllowed).filter(p=>e.spawnState(p.spawnId).availableAt<=now());
            const tryBoss=level>=[8,18,26,34,42,52,60][stage]&&ready.length&&elapsed>=backoff&&aliveOdds>.03&&random()<(route==='auto'?.025:.19);
            const choices=f.normals.filter(c=>stage!==0||level>=4||c.kind!=='orc');
            let pick=random()*choices.reduce((n,c)=>n+c.sites.length,0);
            const c=tryBoss?boss:choices.find(c=>(pick-=c.sites.length)<0)||choices.at(-1);
            const sites=tryBoss?ready:c.sites,offset=Math.floor(random()*sites.length);
            let site;for(let k=0;k<sites.length;k++){const p=sites[(offset+k)%sites.length];if(e.spawnState(p.spawnId).availableAt<=now()){site=p;break;}}
            if(!site){elapsed=Math.min(end,elapsed+5);continue;}
            const fight=tryBoss?model:encounter(c);
            const walk=tryBoss?(route==='patrol'?32:45):(route==='patrol'?5:8);
            const rest=tryBoss?1:.70;
            const recovery=Math.max(0,rest-hpFraction)*attributes.maxHp/regen;
            hpFraction=Math.min(1,hpFraction+(recovery+walk)*regen/attributes.maxHp);
            const variation=.78+.44*random(),lost=fight.loss*variation;
            const seconds=fight.seconds*variation*Math.min(1,hpFraction/Math.max(.001,lost));
            const cost=recovery+walk+seconds;
            if(elapsed+cost>end){elapsed=end;break;}
            elapsed+=cost;
            if(lost>=hpFraction){death++;hpFraction=1;backoff=elapsed+1800;visit(Math.max(0,stage-(tryBoss?0:1)));continue;}
            hpFraction-=lost;
            const before=e.state.instances.length;
            const r=e.claimKill(site.spawnId,e.spawnState(site.spawnId).generation,f.id,c.kind);
            if(!r)throw Error('Duplicate kill reward');
            for(const drop of e.state.instances.slice(before)){
                const item=catalog.get(drop.catalogId);
                if(item?.tier==='王者')kingLoot.set(item.kind,Math.min(slots[item.kind].length,(kingLoot.get(item.kind)||0)+1));
            }
            log('怪物',r.gold,r.yuanbao,1);killCount[stage]++;
            const source=c.boss?sources.boss:sources.normal;source[0]++;source[1]+=r.gold;source[2]+=r.yuanbao;
            if(e.state.instances.length>before&&hour()<=.5){manage();refresh();}
        }
        manage();refresh();const fire=encounter(maps[6].boss);
        const chance=Math.max(0,Math.min(1,(1.22-fire.loss)/.44));
        const bossReward=maps[6].boss.m.reward;
        if(stage===6&&chance>=.8&&bossReward.goldMin>maps[6].fare.gold&&bossReward.yuanbaoMin>maps[6].fare.yuanbao)mark('stableEstimate');
        if([1,7,12,15,18,20,25,26,30,35,40,45,50,60,90].includes(day))daily[day]={king:setKing,
            kingFound:[...kingLoot.values()].reduce((sum,n)=>sum+n,0),dragon:setDragon,vip:e.vip,stone:e.stone,level,
            sources:{normal:[...sources.normal],boss:[...sources.boss]},
            plus:worn.find(i=>catalog.get(i.catalogId).kind==='weapon')?.enhancement||0,
            plus10:worn.filter(i=>i.enhancement>=10).length,plus15:worn.filter(i=>i.enhancement>=15).length,
            fireChance:chance,wallet:e.wallet,ledger:JSON.parse(JSON.stringify(ledger)),
            equipment:worn.map(i=>({id:i.catalogId,plus:i.enhancement,affixes:i.dropAffixesV3??i.dropAffixesV2??i.equipmentAffixes??i.weaponAffixes})),skills:{...e.state.skills}};
        offline+=(24-dayHours)*3600;
    }
    if(sums[0]!==e.wallet.gold||sums[1]!==e.wallet.yuanbao)throw Error('Unbalanced wallet');
    return {seed,route,dayHours,first,daily,earlySwap,death,killCount};
}
if(!isMainThread){
    for(const job of workerData.jobs)parentPort.postMessage(campaign(job.seed,job.route,job.hours,workerData.days));
}else if(require.main===module){
    const [filename,count='32',days='90',workers='10',mode='trial',start='10001']=process.argv.slice(2);
    const jobs=[];
    const groups=mode==='final'?[['balanced',4.5,+count],['balanced',4,64],['balanced',5,64],['vip',4.5,64],['enhance',4.5,128],['patrol',4.5,64],['auto',4.5,64]]:
        [['balanced',4.5,+count],['enhance',4.5,Math.max(4,Math.floor(+count/2))]];
    for(const [route,hours,n] of groups)for(let i=0;i<n;i++)jobs.push({route,hours,seed:+start+7919*i});
    fs.mkdirSync(path.dirname(filename),{recursive:true});const out=fs.openSync(filename,'wx');let done=0;
    const threads=Math.min(+workers,jobs.length);
    for(let i=0;i<threads;i++){const w=new Worker(__filename,{workerData:{jobs:jobs.filter((_,j)=>j%threads===i),days:+days}});
        w.on('message',r=>{fs.writeSync(out,JSON.stringify(r)+'\n');if(++done%32===0||done===jobs.length)console.log(done+'/'+jobs.length);});
        w.on('error',e=>{console.error(e);process.exit(1);});}
}
module.exports={maps,campaign};
