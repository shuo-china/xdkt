const assert = require('node:assert/strict');

const stages = [
    {map:'squareForest', boss:'evilCentipede', level:8, plus:3, stone:2, vip:0, rank:1,
        gear:['青铜剑','布衣','金项链','铁手镯','铁手镯','古铜戒指','古铜戒指'], bossSeconds:[40,70]},
    {map:'centipedeCave', boss:'corpseKing', level:20, plus:5, stone:3, vip:0, rank:1,
        gear:['八荒','轻型盔甲','魔鬼项链','铁手镯','铁手镯','古铜戒指','古铜戒指'], bossSeconds:[55,90]},
    {map:'lostDesert', boss:'niumoKing', level:28, plus:6, stone:3, vip:1, rank:2,
        gear:['凝霜','轻型盔甲','蓝色翡翠项链','死神手套','金手镯','珊瑚戒指','珊瑚戒指'], bossSeconds:[55,105]},
    {map:'womaForestTemple', boss:'womaLeader', level:38, plus:7, stone:4, vip:2, rank:2,
        gear:['裁决之杖','战神盔甲','绿色项链','骑士手镯','阎罗手套','龙之戒指','力量戒指'], bossSeconds:[65,115]},
    {map:'womaTemple', boss:'huangquanLeader', level:48, plus:8, stone:5, vip:3, rank:3,
        gear:['开天','凤天魔甲','雷霆项链','强化雷霆护腕','雷霆护腕','强化雷霆战戒','雷霆战戒'], bossSeconds:[55,100]},
    {map:'demonDragonWasteland', boss:'magicDragonLord', level:60, plus:12, stone:7, vip:3, rank:4,
        gear:['开天','凤天魔甲','战神项链','战神手镯','战神手镯','强化雷霆战戒','强化雷霆战戒'], bossSeconds:[82,125]},
];
const fire = {map:'scorchingCanyon',boss:'fireDragonGod',level:130,plus:7,stone:8,vip:10,rank:4,
    gear:['天龙圣剑','天龙圣衣','天龙项链','天龙护腕','天龙护腕','天龙战戒','天龙战戒'],bossSeconds:[85,145]};
const veteran = {map:'demonDragonWasteland', level:60, plus:25, stone:6, vip:4, rank:4,
    gear:['王者之刃','王者战甲','雷霆项链','王者护腕','王者护腕','王者战戒','王者战戒']};

function dependencies() {
    if (!require.extensions['.ts']) {
        const fs=require('node:fs'), ts=require('typescript');
        require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'), {
            compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
        }).outputText,p);
    }
    return {
        rollEquipmentAffixes:require('../assets/scripts/WeaponAffixes.ts').rollEquipmentAffixes,
        Battle:require('../assets/scripts/Battle.ts').Battle, EconomyStore:require('../assets/scripts/EconomyStore.ts').EconomyStore,
        cumulativeExperience:require('../assets/scripts/WarriorProgression.ts').cumulativeExperience,
        original:require('../assets/resources/data/original.json'), config:require('../assets/resources/data/economy-config.json'),
        bag:require('../assets/resources/data/backpack-catalog.json').items, stones:require('../assets/resources/data/recovery-stones.json').items,
    };
}

// The same function also runs against the constructors and catalog loaded by the published H5 game.
function measureDuel({Battle,EconomyStore,cumulativeExperience,original,config,bag,stones,rollEquipmentAffixes}, build, kind, samples, sampleWeapons=false, pair=false) {
    let saved=null;
    const storage={getItem:()=>saved,setItem:(_key,v)=>{saved=v;}};
    const store=new EconomyStore(config,bag,stones,storage);
    store.transaction(s=>{
        s.experienceMilli=cumulativeExperience(build.level)*1000;
        s.stone=build.stone; s.vip=build.vip;
        for (const row of config.skills)
            if (row.toLevel===1&&row.requiredCharacterLevel<=build.level) s.skills[row.skillId]=build.rank;
    });
    const gear=build.gear.map((name,index)=>{
        const item=bag.find(i=>i.name===name);
        if (!item||item.requiredLevel>build.level) throw Error('Cannot equip '+name+' at '+build.level);
        return store.projectInstance({instanceId:'gear'+index,catalogId:item.id,enhancement:build.plus,locked:false});
    });
    gear.push(store.stoneItem);
    const weaponSlot=gear.findIndex(item=>item.kind==='weapon');
    const weaponId=gear[weaponSlot].catalogId;
    const sampleState=store.snapshot;
    sampleState.dropBonusRng=19760527;
    if(build.referenceWeapon){
        const weapon=gear[weaponSlot];
        gear[weaponSlot]={...weapon,attack:build.referenceWeapon.attack,attributes:{...weapon.attributes,...build.referenceWeapon}};
    }
    const times=[],hits=[],recoveryTimes=[];
    let strongestSkill=0, attackRange, maxHp, oneShots=0, damageTaken=0, farmSeconds=0, defeated=0;
    for (let sample=0;sample<samples;sample++) {
        if(sampleWeapons){
            const owned=store.addInstance(sampleState,weaponId),tier=gear[weaponSlot].tier;
            owned.equipmentAffixes=rollEquipmentAffixes(tier,()=>store.random(sampleState,'dropBonusRng'));
            gear[weaponSlot]=store.projectInstance(owned,build.plus);
        }
        const map={id:build.map,width:24,height:24,heroSpawn:{x:0,y:0},obstacles:[],wolfSpawns:[],
            seed:517+7919*sample,[kind+'Spawns']:pair?[{x:1.15,y:0},{x:-1.15,y:0}]:[{x:1.15,y:0}]};
        const battle=new Battle(original,map);
        battle.attachEconomy(store,map,false); battle.applyEquipment(gear); battle.hero.hp=battle.hero.maxHp;
        const enemies=battle.units.slice(1),enemy=enemies[0];
        maxHp=enemy.maxHp; attackRange=battle.characterAttributes.attackRange;
        while (battle.hero.hp>0&&enemies.some(unit=>unit.hp>0)&&battle.time<900000) battle.step();
        const landed=battle.events.filter(ev=>ev.type==='hit'&&ev.unit===0&&ev.target===enemy.id);
        for (const e of landed) if (e.ability) strongestSkill=Math.max(strongestSkill,e.amount);
        damageTaken+=battle.events.filter(ev=>ev.type==='hit'&&ev.unit===enemy.id&&ev.target===0)
            .reduce((sum,e)=>sum+e.amount,0);
        const defeatedThisFight=enemies.filter(unit=>unit.hp===0).length;
        defeated+=defeatedThisFight;
        const won=defeatedThisFight===enemies.length&&battle.hero.hp>0;
        const restSeconds=won?(battle.hero.maxHp-battle.hero.hp)/(battle.characterAttributes.hpRegenMilli/1000):45;
        farmSeconds+=battle.time/1000+Math.max(8,restSeconds);
        if (won) {
            times.push(battle.time/1000); hits.push(landed.length);recoveryTimes.push(restSeconds);
            if (landed.length===1) oneShots++;
        }
    }
    function median(values) {
        if (!values.length) return null;
        values.sort((a,b)=>a-b);
        return (values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2;
    }
    return {kind, samples, wins:times.length, medianSeconds:median(times), medianHits:median(hits),
        oneShots, strongestSkill, attackRange, maxHp, damageTaken, medianRestSeconds:median(recoveryTimes),
        killsPerHour:3600*times.length/farmSeconds, defeatedPerHour:3600*defeated/farmSeconds};
}

function verifyBossDefeatTimes() {
    const deps=dependencies(), results=[];
    const route=[...stages,fire];
    for (const [index,stage] of route.entries()) {
        const r=measureDuel(deps,stage,stage.boss,256,true);
        assert(r.wins>=r.samples*.80,stage.boss+' solo win rate with same-stage gear: '+r.wins);
        assert(r.medianSeconds>=stage.bossSeconds[0]&&r.medianSeconds<=stage.bossSeconds[1],stage.boss+' '+r.medianSeconds+'s');
        assert(r.damageTaken>0,stage.boss+' never damaged the hero');
        results.push(r);
        const next=route[index+1];
        if(next){
            const skip=measureDuel(deps,{...stage,map:next.map},next.boss,64,true);
            assert.equal(skip.wins,0,next.boss+' cross-map wins with previous-stage gear');
        }
    }
    for (const kind of ['demonDragonBladesman','demonDragonBruiser','magicDragonLord']) {
        const r=measureDuel(deps,veteran,kind,256);
        // The reference loadout includes the current flat and percentage enhancement rules.
        const [low,high]={demonDragonBladesman:[9,17],demonDragonBruiser:[9,16],magicDragonLord:[43,68]}[kind];
        assert.deepEqual(r.attackRange,[57,291]);
        assert(r.strongestSkill>2000&&r.wins===r.samples&&r.oneShots===0,kind);
        assert(r.medianSeconds>=low&&r.medianSeconds<=high,kind+' '+r.medianSeconds+'s');
        results.push(r);
        // Retain the previous encounter timing check against its exact recorded attacker as well.
        const prior=measureDuel(deps,{...veteran,referenceWeapon:{attack:[44,220],criticalRateBps:3300}},kind,256);
        const [oldLow,oldHigh]=kind==='magicDragonLord'?[23,39]:[2,12];
        assert.deepEqual(prior.attackRange,[77,385]);
        assert(prior.medianSeconds>=oldLow&&prior.medianSeconds<=oldHigh,kind+' reference '+prior.medianSeconds+'s');
    }
    console.log('PASS seven stage bosses and veteran dragon encounters',results.map(r=>[r.kind,r.wins,r.medianSeconds]));
    return results;
}
module.exports={stages,fire,veteran,dependencies,measureDuel,verifyBossDefeatTimes};
if(require.main===module)verifyBossDefeatTimes();
