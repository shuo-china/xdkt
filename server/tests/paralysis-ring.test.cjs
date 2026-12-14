// Run with node --require tsx/cjs tests/paralysis-ring.test.cjs from server/.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { fieldPresence } = require('../src/ws/fieldPresence.ts');
const { createInitialRoleSave, mutateAuthoritativeRoleSave, computeAuthoritativeCombatProfile,
    originalCombatData } = require('../src/services/roleValidator.ts');
const { cumulativeExperience } = require('../../Project/assets/scripts/WarriorProgression.ts');
const { Battle } = require('../../Project/assets/scripts/Battle.ts');
const { PARALYSIS_RING_ID: ringId, paralysisOnHit } = require('../../Project/assets/scripts/ParalysisRing.ts');

const initial = createInitialRoleSave().normalizedRaw;
const save = mutateAuthoritativeRoleSave(initial, economy => {
    economy.saveAutoRecycle({enabled:true, tiers:economy.config.tierOrder});
    for (const [kind, map, chance] of [
        ['fireDragonGod','scorchingCanyon',.0015], ['magicDragonLord','demonDragonWasteland',.0005],
    ]) {
        const plan = economy.rewardPlan(map, kind);
        assert.equal(plan.drop.independent[0].chanceBps / 10000, chance);
        // Reward currency draws, ordinary tier misses, then the special-item boundary.
        for (const [generation, draw, expected] of [[0,chance,[]],[1,chance-1e-9,[ringId]]]) {
            const draws = [.9,.9,.9,...Object.keys(plan.drop.weights).map(()=>.9999),draw];
            economy.setExternalRandom(()=>{assert(draws.length);return draws.shift();});
            const receipt = economy.claimKill(kind+generation,0,map,kind);
            assert.deepEqual(receipt.items, expected);
            assert.equal(draws.length,0);
        }
    }
    const rings = economy.ownedItems.filter(i => i.catalogId === ringId);
    assert.equal(rings.length,2);
    economy.transaction(s=>{s.experienceMilli=cumulativeExperience(15)*1000;});
    assert.throws(()=>economy.equip('ringLeft',rings[0].id),/16/);
    economy.transaction(s=>{s.experienceMilli=cumulativeExperience(16)*1000;});
    economy.equip('ringLeft',rings[0].id);
    economy.equip('ringRight',rings[1].id);
    assert.deepEqual(rings[0].attack,[0,1]);
}).extracted.normalizedRaw;
const profile = computeAuthoritativeCombatProfile(save);
assert.equal(profile.stats.wearsParalysisRing,true);
const unwear = mutateAuthoritativeRoleSave(save, economy=>{
    economy.equip('ringLeft',null); economy.equip('ringRight',null);
}).extracted.normalizedRaw;
assert.equal(computeAuthoritativeCombatProfile(unwear).stats.wearsParalysisRing,false);
assert.equal(paralysisOnHit(true,undefined,1,'player',0,100,()=>0.1),0);
assert.equal(paralysisOnHit(true,undefined,1,'player',0,100,()=>0.1-1e-9),3100);
assert.equal(paralysisOnHit(true,undefined,1,'monster',0,100,()=>0.1-1e-9),5100);
assert.equal(paralysisOnHit(true,undefined,0,'monster',0,100,()=>0),0);

// Local primary contact and piercing damage share a swing, but only one may paralyze.
const battle = new Battle(originalCombatData,{id:'ring-test',width:40,height:40,heroSpawn:{x:0,y:0},
    wolfSpawns:[],sheepSpawns:[{x:1,y:0},{x:2,y:0}],obstacles:[],seed:1});
battle.random=()=>0;
battle.applyEquipment([{kind:'ring',id:ringId}]);
const [hero,first,second]=battle.units;
for(const unit of [first,second])Object.assign(unit,{hp:10000,maxHp:10000,defenseRange:[0,0]});
battle.hit({source:0,attack:40,meta:{dmg:10000},sword:{ability:'cisha',origin:hero,
    direction:{x:1,y:0},cishaEnabled:true}},first);
assert(first.hp<10000 && second.hp<10000);
assert.equal(first.paralyzedUntil,battle.time+5000);
assert.equal(second.paralyzedUntil,undefined);

// Sample the same committed boss swing locally and in the room simulation below.
const duel=new Battle(originalCombatData,{id:'demonDragonWasteland',width:80,height:80,
    heroSpawn:{x:0,y:0},magicDragonLordSpawns:[{x:1,y:0}],wolfSpawns:[],obstacles:[],seed:1});
const boss=duel.units.find(unit=>unit.kind==='magicDragonLord');
duel.hero.hp=duel.hero.maxHp=10000;
duel.hero.alert=0;
boss.target=duel.hero.id;
duel.step();
assert.equal(boss.castPhase,'windup');
const release=duel.time+boss.timer;
boss.paralyzedUntil=duel.time+5000;
duel.relocateHero({x:20,y:0});
while(duel.time<boss.paralyzedUntil)duel.step();
const bossEvents=duel.events.filter(event=>event.unit===boss.id);
assert.deepEqual(bossEvents.filter(event=>event.type==='hit').map(event=>event.time),[release]);
assert.equal(bossEvents.filter(event=>event.type==='attack').length,1);
assert(duel.hero.hp<10000);

const room=fieldPresence.getOrCreateRoom('ring-qa','scorchingCanyon',true);
const savedRandom=crypto.randomInt;
try {
    for(const id of [11,12])room.enterWithProfile(id,'Test'+id,{pkMode:'all'},profile);
    const attacker=room.players.get(11), victim=room.players.get(12);
    // Nonlethal deterministic hits keep the test independent of reward persistence.
    attacker.stats.attackRange=[20,20]; attacker.stats.skills.cisha=4;
    Object.assign(victim,{hp:10000,maxHp:10000,pkPoints:400});
    victim.stats.defenseRange=[0,0];
    const now=Date.now();
    crypto.randomInt=()=>0;
    room.commitPlayerSwing(attacker,now,'cisha',victim,'player',attacker.stats.attackIntervalMs);
    assert.equal(victim.paralyzedUntil,now+3000);
    fieldPresence.userRoomKey.set(12,'ring-qa');
    assert.throws(()=>fieldPresence.pickRandomScrollDestination(12),/麻痹中，无法随机传送/);
    assert.throws(()=>fieldPresence.assertCanReturnToTown(12),/麻痹中，无法回城/);
    victim.dead=true;
    fieldPresence.assertCanReturnToTown(12);
    victim.dead=false;
    victim.paralyzedUntil=Date.now();
    fieldPresence.assertCanReturnToTown(12);
    victim.paralyzedUntil=now+3000;
    room.commitPlayerSwing(attacker,now+100,'cisha',victim,'player',attacker.stats.attackIntervalMs);
    assert.equal(victim.paralyzedUntil,now+3000);
    const previousX=victim.x;
    room.move(12,{x:previousX+.5,y:victim.y,moving:true});
    assert.equal(victim.x,previousX);
    assert.equal(room.beginSwing(victim,{targetId:11,targetKind:'player'},now+2999),false);
    room.commitPlayerSwing(attacker,now+3000,'cisha',victim,'player',attacker.stats.attackIntervalMs);
    assert.equal(victim.paralyzedUntil,now+6000);
    for(const monster of [Array.from(room.monsters.values()).find(m=>m.kind==='fireDragonGod'),
        Array.from(room.monsters.values()).find(m=>m.kind==='fireLizard')]){
        monster.defenseRange=[0,0]; monster.hp=10000;
        for(const ability of ['liehuo','kaitian','zhuri']){
            room.commitPlayerSwing(attacker,now,ability,monster,'monster',attacker.stats.attackIntervalMs);
            assert(!monster.paralyzedUntil);
        }
        room.commitPlayerSwing(attacker,now,'cisha',monster,'monster',attacker.stats.attackIntervalMs);
        assert.equal(monster.paralyzedUntil,now+5000);
        const position=[monster.x,monster.y,monster.nextAttackAt];
        room.stepMonsterAi(monster,50,now+4999);
        assert.deepEqual([monster.x,monster.y,monster.nextAttackAt],position);
        assert.equal(room.snapshotMonster(monster,now+4999).paralysisRemainingMs,1);
        assert.equal(room.snapshotMonster(monster,now+5000).paralysisRemainingMs,0);
    }
    const bossRoom=fieldPresence.getOrCreateRoom('ring-qa-dragon','demonDragonWasteland',true);
    try {
        bossRoom.enterWithProfile(13,'BossTarget',{pkMode:'all'},profile);
        const player=bossRoom.players.get(13);
        const lord=Array.from(bossRoom.monsters.values()).find(m=>m.kind==='magicDragonLord');
        Object.assign(player,{x:lord.x+1,y:lord.y,hp:10000,maxHp:10000});
        player.stats.defenseRange=[0,0];
        lord.targetUserId=player.userId;
        bossRoom.triggerMonsterAttack(lord,player,now);
        const contact=lord.windupHitAt;
        lord.paralyzedUntil=now+5000;
        player.x+=20;
        for(const t of [contact-1,contact,contact+1,now+4999,now+5000]){
            bossRoom.stepMonsterAi(lord,1,t);
            assert.equal(bossRoom.pendingTickHits.length,t<contact?0:1);
        }
        assert.equal(bossRoom.pendingMonsterAttacks.length,1);
        assert(player.hp<10000);
        // A target that has died before the hit cannot be struck again.
        bossRoom.triggerMonsterAttack(lord,player,now+6000);
        player.dead=true;
        bossRoom.stepMonsterAi(lord,1,lord.windupHitAt);
        assert.equal(bossRoom.pendingTickHits.length,1);
    } finally {bossRoom.destroy();}
} finally {
    fieldPresence.userRoomKey.delete(12);
    crypto.randomInt=savedRandom;
    room.destroy();
}
console.log('PASS paralysis ring: boss loot boundaries, auto-recycle, wear levels, two slots, save restore, primary vs splash, timed PvE and PvP control');
