const assert=require('node:assert/strict');
const {Battle,distance}=require('../assets/scripts/Battle.ts');
const {EconomyStore,ECONOMY_KEY}=require('../assets/scripts/EconomyStore.ts');
const {parseMapCatalog,loadConfiguredMap}=require('../assets/scripts/MapCatalog.ts');
const {OriginalRandom}=require('../assets/scripts/OriginalRandom.ts');
const {MONSTER_TEMPLATES}=require('../assets/scripts/MonsterTemplates.ts');
const {fieldSpawnGround,reachableGround}=require('../assets/scripts/MapTerrain.ts');
const {approvedDisplayMap}=require('../assets/scripts/MonsterRoster.ts');
const load=path=>require('../assets/resources/'+path+'.json');

async function verifyBoundaries(catalog,economy){
    const original=load('data/original');
    const notched={width:64,height:64,heroSpawn:{x:8.5,y:.5},wolfSpawns:[],obstacles:[],seed:7,
        collisionGrid:{columns:64,rows:64,cellWidth:1,cellHeight:1,originX:-32,originY:32,
            passable:Array.from({length:64},(_,row)=>row>=32&&row<=34?'0'.repeat(32)+'1'.repeat(32):'1'.repeat(64))}};
    const ground=reachableGround(notched,.54);
    notched.fieldSpawnGround=fieldSpawnGround(notched,ground,.54);
    const battle=new Battle(original,notched);
    battle.attachEconomy(economy,notched);
    const picks=[{x:30.5,y:8.5},{x:12.5,y:30.5},{x:-5.5,y:1.5},{x:-5.5,y:9.5}];
    const indices=picks.map(p=>{
        assert(ground.contains(p,battle.hero.radius+.35),'All fixture points are legal to stand on');
        for(let i=0;i<ground.count;i++)if(distance(ground.point(i),p)===0)return (i+.5)/ground.count;
        throw new Error('Fixture point is outside the sampling grid');
    });
    const save=economy.snapshot;
    for(const first of indices.slice(0,-1))assert.throws(()=>battle.prepareRandomScroll(()=>first),/暂无可用落点/);
    let draw=0;
    assert.deepEqual(battle.prepareRandomScroll(()=>indices[draw++]).destination,picks.at(-1));
    assert.deepEqual(economy.snapshot,save,'Rejecting border destinations must not consume a scroll');

    const fields=catalog.maps.filter(entry=>entry.mode==='field');
    for(const entry of fields){
        const {map}=await loadConfiguredMap(catalog,entry.id,load);
        map.monsterSpawnSeed=20261201;
        const field=new Battle(original,approvedDisplayMap(map));
        field.attachEconomy(economy,field.map);
        const random=new OriginalRandom(20261201).sample;
        const unique=new Set();
        for(let i=0;i<500;i++){
            const {destination}=field.prepareRandomScroll(random);
            assert(Math.abs(destination.x)<=map.width/2-11&&Math.abs(destination.y)<=map.height/2-18,entry.id);
            assert(map.fieldSpawnGround.distanceToExterior(destination)>=5,entry.id);
            assert(field.canOccupy(destination.x,destination.y,field.hero.radius+.35),entry.id);
            unique.add(`${destination.x},${destination.y}`);
            Object.assign(field.hero,destination);
        }
        assert(unique.size>400,entry.id+' should keep varied landings');
    }
    assert.deepEqual(economy.snapshot,save);
    console.log('PASS: random scroll rejected rectangular and concave borders across',fields.length*500,'safe samples');
}

async function verify(){
    const config=load('data/economy-config');
    const funded={...config,initialGrant:{...config.initialGrant,gold:2000,yuanbao:7}};
    let raw=null,failWrite=false;
    const storage={
        getItem:()=>raw,
        setItem:(_key,value)=>{if(failWrite)throw new Error('quota');raw=value;},
    };
    const open=()=>new EconomyStore(funded,load('data/backpack-catalog').items,
        load('data/recovery-stones').items,storage,{},ECONOMY_KEY,()=>1700000000000);
    const economy=open(),legacy=economy.snapshot,stale=open();
    assert.equal(legacy.randomScrolls,undefined);
    assert.equal(economy.randomScrolls,0);
    for(const invalid of [0,-1,1.5,Infinity])assert.throws(()=>economy.buyRandomScrolls(invalid),/数量无效/);
    assert.throws(()=>economy.buyRandomScrolls(67),/金币不足/);
    failWrite=true;
    assert.throws(()=>economy.buyRandomScrolls(3),/写入失败/);
    assert.deepEqual(JSON.parse(raw),legacy);
    failWrite=false;
    economy.buyRandomScrolls(3);
    assert.deepEqual(economy.snapshot,{...legacy,gold:1910,randomScrolls:3,revision:legacy.revision+1});
    assert.throws(()=>stale.buyRandomScrolls(1),/另一窗口/);
    assert.equal(open().randomScrolls,3);

    const catalog=parseMapCatalog(load('data/map-catalog'));
    await verifyBoundaries(catalog,economy);
    const {map}=await loadConfiguredMap(catalog,'squareForest',load);
    map.monsterSpawnSeed=20;
    const battle=new Battle(load('data/original'),map);
    battle.attachEconomy(economy,map);
    const hero=battle.hero,origin={x:hero.x,y:hero.y},monsters=battle.units.slice(1);
    const positions=monsters.map(({x,y,hp})=>({x,y,hp}));
    hero.hp-=1;
    const health=hero.hp;
    battle.cooldowns.liehuo=1234;
    battle.setAutoBattle(true);
    battle.lockTarget(monsters.find(unit=>unit.hp>0));
    const random=new OriginalRandom(20261201).sample;
    const pending=battle.prepareRandomScroll(random);
    hero.paralyzedUntil=battle.time+1;
    assert.throws(()=>battle.useRandomScroll(random),/麻痹中，无法随机传送/);
    assert.throws(()=>pending.commit(),/麻痹中，无法随机传送/);
    assert.throws(()=>battle.assertHeroCanTeleport('town'),/麻痹中，无法回城/);
    assert.deepEqual({x:hero.x,y:hero.y},origin);
    assert.equal(economy.randomScrolls,3);
    hero.paralyzedUntil=battle.time;
    battle.assertHeroCanTeleport('town');
    assert.throws(()=>battle.useRandomScroll(()=>0),/暂无可用落点/);
    assert.equal(economy.randomScrolls,3);
    failWrite=true;
    assert.throws(()=>battle.useRandomScroll(random),/写入失败/);
    assert.deepEqual({x:hero.x,y:hero.y},origin);
    assert.equal(economy.randomScrolls,3);
    failWrite=false;
    let from=origin;
    for(let remaining=2;remaining>=0;remaining--){
        const to=battle.useRandomScroll(random),radius=hero.radius+.35;
        assert.ok(distance(from,to)>=3);
        assert.ok(battle.canOccupy(to.x,to.y,radius));
        assert.ok(map.obstacles.every(o=>distance(o,to)>=o.radius+radius));
        assert.ok(monsters.filter(u=>u.hp>0).every(u=>distance(u,to)>=Math.max(u.radius+radius+2,
            MONSTER_TEMPLATES[u.kind]?.category==='boss'?u.alert+.35:0)));
        assert.deepEqual({x:hero.x,y:hero.y},to);
        assert.equal(economy.randomScrolls,remaining);
        from=to;
    }
    assert.equal(battle.hero,hero);
    assert.equal(hero.hp,health);
    assert.equal(battle.autoBattleEnabled,true);
    assert.equal(battle.lockedTarget,null);
    assert.equal(battle.cooldowns.liehuo,1234);
    assert.deepEqual(monsters.map(({x,y,hp})=>({x,y,hp})),positions);
    assert.deepEqual(economy.wallet,{gold:1910,yuanbao:7});
    assert.equal(open().randomScrolls,0);
    assert.throws(()=>battle.useRandomScroll(random),/卷轴不足/);
    assert.deepEqual({x:hero.x,y:hero.y},from);
    console.log('PASS: random scroll legacy save, atomic purchase, safe in-place teleport, rollback and reload');
}

verify().catch(error=>{console.error(error);process.exitCode=1;});
