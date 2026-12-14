const assert = require('node:assert/strict');
const {Battle, distance} = require('../assets/scripts/Battle.ts');
const {applyConfiguredMonsterSpawns, MAP_MONSTER_SPAWNS} = require('../assets/scripts/MapMonsterSpawns.ts');
const {bossSpawnRadius} = require('../assets/scripts/MonsterConfig.ts');
const {MONSTER_TEMPLATES} = require('../assets/scripts/MonsterTemplates.ts');
const {approvedDisplayMap} = require('../assets/scripts/MonsterRoster.ts');
const {EconomyStore, ECONOMY_KEY} = require('../assets/scripts/EconomyStore.ts');
const {reachableGround} = require('../assets/scripts/MapTerrain.ts');
const catalog = require('../assets/resources/data/map-catalog.json');
const {parseMapCatalog, resolveMap} = require('../assets/scripts/MapCatalog.ts');
const config = require('../assets/resources/data/economy-config.json');
const items = require('../assets/resources/data/backpack-catalog.json').items;
const stones = require('../assets/resources/data/recovery-stones.json').items;
const data = require('../assets/resources/data/original.json');
const previous = require('./fixtures/field-spawn-ids-before-expansion.json');

const fields = catalog.maps.filter(m => m.mode === 'field' && m.id !== 'bossHomeTomb');
const legacyKeys = new Set(previous);
const encounters = {
    squareForest:{kind:'evilCentipede',count:2,seconds:210,oldMinutes:10,normals:19},
    centipedeCave:{kind:'corpseKing',count:3,seconds:300,oldMinutes:10,normals:49},
    lostDesert:{kind:'niumoKing',count:4,seconds:420,oldMinutes:10,normals:150},
    womaForestTemple:{kind:'womaLeader',count:4,seconds:540,oldMinutes:30,normals:149},
    womaTemple:{kind:'zumaLeader',count:5,seconds:660,oldMinutes:45,normals:445},
    demonDragonWasteland:{kind:'magicDragonLord',count:5,seconds:900,oldMinutes:90,normals:232},
};
const isBossRow = row => MONSTER_TEMPLATES[row.monsterId].category === 'boss';
// These keys were written by the release before the two species changed maps.
const priorBossKeys = {
    squareForest:['squareForest|corpseKing|23.875|21.125','squareForest|corpseKing|-23.375|-23.125'],
    centipedeCave:['centipedeCave|evilCentipede|25.625|22.375','centipedeCave|evilCentipede|6.875|21.125'],
    lostDesert:['lostDesert|corpseKing|-40.875|10.875','lostDesert|corpseKing|-21.875|8.875'],
    womaForestTemple:['womaForestTemple|womaLeader|40.650718|-21.358852','womaForestTemple|womaLeader|28.019139|-8.038278'],
    womaTemple:['womaTemple|huangquanLeader|31.125|1.875','womaTemple|huangquanLeader|44.875|16.125'],
    demonDragonWasteland:['demonDragonWasteland|magicDragonLord|-136.25|-2.25','demonDragonWasteland|magicDragonLord|-117.25|11.25'],
};
assert.equal(legacyKeys.size, 54);
const allRows = Object.values(MAP_MONSTER_SPAWNS).flat();
assert.equal(new Set(allRows.map(r=>r.spawnId)).size, allRows.length);
for (const key of legacyKeys) {
    const row = allRows.find(r=>r.spawnId===key);
    if(key==='scorchingCanyon|niumoKing|-88.25|-45.25'){
        assert.equal(row,undefined,'Closed fire canyon slot must be retired');
        continue;
    }
    assert(row, 'Lost prior saved identity ' + key);
    const [map, kind] = key.split('|');
    const expectedKind = priorBossKeys[map]?.includes(key) ? encounters[map].kind : kind;
    assert.deepEqual([row.mapId,row.monsterId], [map,expectedKind]);
}

for (const field of fields) {
    const rows = MAP_MONSTER_SPAWNS[field.id];
    const additions = rows.filter(r=>!legacyKeys.has(r.spawnId));
    const bossRows = rows.filter(isBossRow);
    const source = require('../assets/resources/' + field.resource + '.json');
    const map = approvedDisplayMap(applyConfiguredMonsterSpawns(source));
    if(field.id==='scorchingCanyon'){
        const delay = 1200*1000;
        assert.equal(resolveMap(parseMapCatalog(catalog),field.id).id,field.id);
        assert.equal(bossRows.length,4);
        assert.equal(bossRows[0].spawnId,'scorchingCanyon|fireDragonGod|-88.25|-45.25');
        assert(bossRows.every(row=>row.monsterId==='fireDragonGod'&&row.respawn.delayMs===delay));
        const ground = map.fieldSpawnGround;
        const isBossSite = point => ground.bossSites.some(site=>distance(point,site)===0);
        let raw=null, now=1700000000000;
        const storage={getItem:()=>raw, setItem:(_key,value)=>{raw=value;}};
        function reloadFire() {
            const store=new EconomyStore(config,items,stones,storage,{},ECONOMY_KEY,()=>now);
            const battle=new Battle(data,map);
            battle.attachEconomy(store,map);
            const targets=battle.units.filter(unit=>unit.kind==='fireDragonGod');
            assert.deepEqual(targets.map(unit=>unit.economyKey),bossRows.map(row=>row.spawnId));
            assert.equal(battle.enemyCount,89);
            return {store,battle,targets};
        }
        const {store,battle,targets}=reloadFire();
        const deathPositions=[];
        const due=targets.map((target,index)=>{
            if (index===3) {
                const {targets: savedTargets}=reloadFire();
                assert.deepEqual(savedTargets.map(unit=>unit.hp>0),[false,false,false,true]);
                assert.equal(savedTargets[3].economyGeneration,0);
            }
            assert(isBossSite(target));
            assert(distance(target,bossRows[index].location)>0);
            deathPositions.push({x:target.x,y:target.y});
            assert(target.hp>0);
            battle.applyHit({...battle.hero,attrs:{...battle.hero.attrs,3:target.maxHp+(target.defenseRange?.[1]??0)}},target,{dmg:10000});
            const receipt=battle.events.find(e=>e.type==='death'&&e.unit===target.id)?.reward;
            assert(receipt?.boss);
            assert.equal(receipt.respawnMs,delay);
            assert.equal(store.claimKill(target.economyKey,0,field.id,target.kind),null);
            const deadline=now+delay;
            now+=1500;
            return deadline;
        });
        const restored=reloadFire();
        for (const [index,target] of restored.targets.entries()){
            assert.equal(target.hp,0);
            assert.deepEqual(target.deathPosition,deathPositions[index]);
            assert.equal(restored.battle.respawnRemainingMs(target),due[index]-now);
        }
        const alive=()=>restored.battle.units.filter(unit=>unit.kind==='fireDragonGod'&&unit.hp>0);
        for (const [index,deadline] of due.entries()){
            now=deadline-1;
            restored.battle.step();
            assert.equal(alive().length,index);
            now=deadline;
            restored.battle.step();
            assert.equal(alive().length,index+1);
            const target=alive()[index];
            assert(isBossSite(target));
            assert(distance(target,deathPositions[index])>0);
            assert.equal(target.economyKey,bossRows[index].spawnId);
            assert(alive().every(other=>other===target ||
                distance(target,other)>=bossSpawnRadius(target.kind,target.radius)+bossSpawnRadius(other.kind,other.radius)));
        }
        continue;
    }
    const encounter=encounters[field.id],delay=encounter.seconds*1000;
    assert.equal(bossRows.length,encounter.count,field.id);
    assert(bossRows.every(r=>r.monsterId===encounter.kind&&r.respawn.delayMs===delay),field.id);
    const supplementalNormals = additions.filter(row=>row.populationMode==='supplemental'&&!isBossRow(row));
    assert.equal(supplementalNormals.length,field.id==='demonDragonWasteland'?3:0,field.id);
    const otherNormals = additions.filter(r=>!isBossRow(r) && !r.populationMode && !['niutoumo','niumoGuard'].includes(r.monsterId));
    assert.equal(otherNormals.length,1,field.id);
    for(const kind of ['niutoumo','niumoGuard']){
        assert.equal(additions.filter(r=>r.monsterId===kind).length,field.id==='womaForestTemple'?2:0,field.id);
    }
    let raw = null, now = 1700000000000;
    const storage = {getItem:()=>raw, setItem:(_key,value)=>{raw=value;}};
    let store, battle;
    function reload(spawnSeed=map.monsterSpawnSeed) {
        store = new EconomyStore(config,items,stones,storage,{},ECONOMY_KEY,()=>now);
        battle = new Battle(data,{...map,monsterSpawnSeed:spawnSeed});
        battle.attachEconomy(store,map);
        const liveBosses=battle.units.filter(u=>MONSTER_TEMPLATES[u.kind]?.category==='boss');
        assert.deepEqual(liveBosses.map(u=>u.economyKey).sort(),bossRows.map(r=>r.spawnId).sort(),field.id+' approved bosses');
    }
    reload();
    const ground=reachableGround(map,Math.max(battle.hero.radius,MONSTER_TEMPLATES[encounter.kind].radius));
    assert.equal(battle.enemyCount,encounter.count+encounter.normals,field.id+' normal population');
    for(const row of bossRows)assert(ground.contains(row.location,MONSTER_TEMPLATES[encounter.kind].radius),row.spawnId+' unreachable');
    const byKey = key=>battle.units.find(u=>u.economyKey===key);
    const savedKeys = priorBossKeys[field.id];
    if (savedKeys) {
        assert(savedKeys.every(key=>byKey(key)?.kind===encounter.kind),field.id+' lost historical slot');
        for (const key of savedKeys) {
            const boss=byKey(key);
            assert.equal(boss.origin.spawnId,key);
            assert(ground.contains(boss,boss.radius),key+' reachable random home');
            assert.equal(distance(boss,boss.origin),0);
        }
        const [pending, expired] = savedKeys;
        const killedAt = now-60000, oldDelay = encounter.oldMinutes*60000, due = killedAt+delay;
        const saved = store.snapshot;
        saved.spawns[pending]={generation:8,availableAt:killedAt+oldDelay};
        saved.spawns[expired]={generation:6,availableAt:now-1};
        raw=JSON.stringify(saved);
        reload();
        assert.deepEqual(store.spawnState(pending),{generation:8,availableAt:due});
        if(delay!==oldDelay)assert.equal(store.snapshot.spawns[pending].respawnMs,delay);
        assert.equal(battle.nextBossRespawnMs,due-now);
        assert.equal(byKey(pending).hp,0);
        assert.deepEqual(byKey(pending).deathPosition,map[encounter.kind+'Spawns'].find(p=>p.spawnId===pending));
        assert.equal(byKey(expired).hp,byKey(expired).maxHp);
        assert.equal(byKey(expired).deathPosition,undefined);
        assert.equal(byKey(expired).economyGeneration,6);
        for (const row of bossRows.filter(row=>!savedKeys.includes(row.spawnId))){
            assert.equal(byKey(row.spawnId).hp,byKey(row.spawnId).maxHp);
            assert.equal(byKey(row.spawnId).economyGeneration,0);
        }
        assert.equal(store.claimKill(pending,8,field.id,encounter.kind),null);
        const migrated=store.snapshot;
        reload();
        assert.deepEqual(store.snapshot,migrated,'Old boss deadline converted twice');
        now=due-1;battle.step();assert.equal(byKey(pending).hp,0);
        now=due;battle.step();
        assert.equal(byKey(pending).hp,byKey(pending).maxHp);
        assert.equal(byKey(pending).economyGeneration,8);
        assert.deepEqual(store.wallet,{gold:saved.gold,yuanbao:saved.yuanbao});
        if(oldDelay>delay){
            // The historical timer is still running, but the revised wait has already elapsed.
            saved.spawns[pending]={generation:9,availableAt:now+oldDelay-delay-1000};
            raw=JSON.stringify(saved);
            reload();
            assert(store.spawnState(pending).availableAt<=now);
            assert.equal(byKey(pending).hp,byKey(pending).maxHp);
            assert.equal(byKey(pending).economyGeneration,9);
        }
        raw=null;reload();
    }
    if (field.id==='demonDragonWasteland') {
        const saved=store.snapshot, oldDelay=30*60000;
        const kills=bossRows.map((row,i)=>({key:row.spawnId,at:now-[25,18,12,4,1][i]*60000,generation:3+i}));
        for (const {key,at,generation} of kills)
            saved.spawns[key]={generation,availableAt:at+oldDelay,respawnMs:oldDelay};
        raw=JSON.stringify(saved);reload();
        for (const {key,at,generation} of kills) {
            assert.deepEqual(store.snapshot.spawns[key],{generation,availableAt:at+delay,respawnMs:delay});
            assert.equal(battle.respawnRemainingMs(byKey(key)),Math.max(0,at+delay-now));
            assert.equal(byKey(key).hp>0,at+delay<=now);
            assert.equal(store.claimKill(key,generation-1,field.id,encounter.kind),null);
        }
        const migrated=store.snapshot;
        reload();assert.deepEqual(store.snapshot,migrated);
        raw=null;reload();
    }
    for (const row of additions) {
        const unit = byKey(row.spawnId);
        assert(unit && battle.canOccupy(unit.x,unit.y,unit.radius),row.spawnId+' placement');
    }
    const [first, second] = bossRows.sort((a,b)=>a.respawn.delayMs-b.respawn.delayMs).map(r=>r.spawnId);
    if (field.id==='squareForest') {
        for (const key of [first,second]) {
            const boss = byKey(key);
            assert(distance(boss,map.heroSpawn)>boss.alert,'Forest boss within alert range of the starter spawn');
            const plan = store.rewardPlan(field.id,boss.kind,key), desert = store.rewardPlan('lostDesert','niumoKing');
            assert(plan.reward.experience < desert.reward.experience);
            assert(plan.reward.goldMax < desert.reward.goldMin);
            assert(plan.reward.yuanbaoMax < desert.reward.yuanbaoMin);
            assert.equal(plan.reward.lootTableId,'boss:squareForest:evilCentipede');
            assert.equal(desert.reward.lootTableId,'boss:lostDesert:niumoKing');
            const reference=Object.fromEntries(require('./fixtures/approved-field-loot-20261207.json').map(row=>[row.id,row]));
            const expectedRate=m=>10000*(1-Object.values(m.rates).reduce((miss,p)=>miss*(1-p/100),1));
            assert(Math.abs(plan.drop.chanceBps-expectedRate(reference.evilCentipede))<1e-9);
            assert(Math.abs(desert.drop.chanceBps-expectedRate(reference.niumoKing))<1e-9);
            assert.equal(plan.respawnMs,delay);
        }
    }
    const deathPositions=new Map();
    function kill(key) {
        const unit=byKey(key);
        assert(unit.hp>0,key);
        const generation=unit.economyGeneration;
        const deathPosition=[{x:unit.x+.25,y:unit.y-.25},{x:unit.x-.25,y:unit.y+.25}]
            .find(p=>ground.contains(p,unit.radius));
        assert(deathPosition,key+' has room to move before the kill');
        Object.assign(unit,deathPosition);
        battle.events=[];
        battle.applyHit({...battle.hero,attrs:{...battle.hero.attrs,3:1000000}},unit,{dmg:10000});
        const receipt=battle.events.find(event=>event.type==='death'&&event.unit===unit.id)?.reward;
        assert(receipt?.boss,key+' real boss reward');
        assert.equal(receipt.respawnMs,delay);
        assert.equal(receipt.eventId,key+':'+generation);
        assert.deepEqual(unit.deathPosition,deathPosition);
        assert(distance(deathPosition,unit.origin)>0);
        assert.equal(store.claimKill(key,generation,field.id,unit.kind,0,unit.origin),null,key+' duplicate');
        deathPositions.set(key,deathPosition);
        return receipt;
    }
    const initialWallet=store.wallet, initialItems=store.ownedItems.length, firstReceipt=kill(first);
    const firstDue=now+firstReceipt.respawnMs;
    reload(map.monsterSpawnSeed+1);
    assert.equal(byKey(first).hp,0);
    assert.deepEqual(byKey(first).deathPosition,deathPositions.get(first));
    battle.restart(map.heroSpawn,map.monsterSpawnSeed+2);
    assert.deepEqual(byKey(first).deathPosition,deathPositions.get(first));
    assert(byKey(second).hp>0);
    assert.equal(battle.respawnRemainingMs(byKey(first)),delay);
    assert.equal(battle.respawnRemainingMs(byKey(second)),0);
    now+=1500;
    const secondReceipt=kill(second), secondDue=now+secondReceipt.respawnMs;
    reload();
    assert.equal(store.totalExperience,firstReceipt.experience+secondReceipt.experience);
    assert.equal(store.wallet.gold,initialWallet.gold+firstReceipt.gold+secondReceipt.gold);
    assert.equal(store.wallet.yuanbao,initialWallet.yuanbao+firstReceipt.yuanbao+secondReceipt.yuanbao);
    assert.equal(store.ownedItems.length,initialItems+firstReceipt.items.length+secondReceipt.items.length);
    assert.deepEqual(store.spawnState(first),{generation:1,availableAt:firstDue,deathPosition:deathPositions.get(first)});
    assert.equal(store.snapshot.spawns[first].respawnMs,delay);
    assert.deepEqual(store.spawnState(second),{generation:1,availableAt:secondDue,deathPosition:deathPositions.get(second)});
    assert.equal(store.snapshot.spawns[second].respawnMs,delay);
    assert.deepEqual([byKey(first).deathPosition,byKey(second).deathPosition],[deathPositions.get(first),deathPositions.get(second)]);
    const camp=byKey(first).origin;
    battle.hero.x=camp.x;battle.hero.y=camp.y;
    now=firstDue-1;battle.step();assert.equal(byKey(first).hp,0);assert.equal(byKey(second).hp,0);
    assert.equal(battle.respawnRemainingMs(byKey(first)),1);
    assert.equal(battle.respawnRemainingMs(byKey(second)),secondDue-now);
    now=firstDue;battle.step();assert(byKey(first).hp>0);assert.equal(byKey(second).hp,0);
    assert.equal(byKey(first).deathPosition,undefined);
    assert(distance(byKey(first),battle.hero)>=byKey(first).radius+battle.hero.radius);
    assert(distance(byKey(first),camp)>4);
    assert(ground.contains(byKey(first),byKey(first).radius));
    assert.equal(battle.respawnRemainingMs(byKey(first)),0);
    assert.equal(battle.nextBossRespawnMs,secondDue-firstDue);
    now=secondDue;battle.step();assert(byKey(first).hp>0);assert(byKey(second).hp>0);
    if(field.id==='squareForest'){
        const previousPosition=deathPositions.get(first);
        kill(first);
        assert.notDeepEqual(deathPositions.get(first),previousPosition);
        reload(map.monsterSpawnSeed+3);
        assert.deepEqual(store.spawnState(first),{generation:2,availableAt:now+delay,deathPosition:deathPositions.get(first)});
        assert.deepEqual(byKey(first).deathPosition,deathPositions.get(first));
    }
    const otherKeys=bossRows.map(row=>row.spawnId).filter(key=>key!==first&&key!==second);
    if(otherKeys.length){
        for(const key of otherKeys)kill(key);
        reload();
        assert(byKey(first).hp>0&&byKey(second).hp>0);
        for(const key of otherKeys){
            assert.equal(byKey(key).hp,0);
            assert.deepEqual(store.spawnState(key),{generation:1,availableAt:now+delay,deathPosition:deathPositions.get(key)});
        }
        now+=delay;battle.step();
        for(const key of otherKeys)assert.equal(byKey(key).hp,byKey(key).maxHp);
    }
}
console.log('PASS seven field populations, reachable bosses, preserved save identities, defeat positions and staggered respawns');
