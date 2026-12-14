const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,f);
const {EconomyStore}=require('../assets/scripts/EconomyStore.ts');
const {BESTIARY_IDS,bestiaryRewardBps}=require('../assets/scripts/MonsterBestiary.ts');
const {MAP_MONSTER_SPAWNS}=require('../assets/scripts/MapMonsterSpawns.ts');
const {MONSTER_TEMPLATES}=require('../assets/scripts/MonsterTemplates.ts');
const {FIELD_BALANCE}=require('../assets/scripts/FieldBalance.ts');
const {Battle}=require('../assets/scripts/Battle.ts');
const catalog=require('../assets/resources/data/monster-catalog.json').monsters.filter(m=>m.skeleton);
const config=require('../assets/resources/data/economy-config.json'),items=require('../assets/resources/data/backpack-catalog.json').items;
const stones=require('../assets/resources/data/recovery-stones.json').items;
assert.deepEqual(new Set(BESTIARY_IDS),new Set(catalog.map(m=>m.id)));
assert.equal(BESTIARY_IDS.length,30);
const fieldOrder=['squareForest','centipedeCave','lostDesert','womaForestTemple','womaTemple','demonDragonWasteland','scorchingCanyon'];
const expectedFieldIds=fieldOrder.flatMap(mapId=>Object.keys(FIELD_BALANCE)
    .filter(id=>FIELD_BALANCE[id].mapId===mapId)
    .sort((a,b)=>Number(MONSTER_TEMPLATES[a].category==='boss')-Number(MONSTER_TEMPLATES[b].category==='boss')
        || FIELD_BALANCE[a].level-FIELD_BALANCE[b].level));
assert.deepEqual(BESTIARY_IDS,[...expectedFieldIds,'huangquanLeader']);
assert.equal(BESTIARY_IDS.reduce((a,id)=>a+bestiaryRewardBps(id),0),4600);
assert.equal(BESTIARY_IDS.filter(id=>bestiaryRewardBps(id)===300).length,8);
assert(config.membership.every(row=>row.monsterDamageBonusBps===0));
let raw=null,fail=false;
const open=()=>new EconomyStore(config,items,stones,{getItem:()=>raw,setItem:(_,v)=>{if(fail)throw Error('full');raw=v}});
let store=open();
const stale=open();
const rows=Object.values(MAP_MONSTER_SPAWNS).flat();
for(const id of BESTIARY_IDS.filter(id=>MONSTER_TEMPLATES[id].status==='field')){
    const row=rows.find(r=>r.monsterId===id);
    assert.equal(store.bestiaryState(id),'unseen');assert.equal(store.collectMonster(id),false);
    assert(store.claimKill(row.spawnId,0,row.mapId,id));
    assert.equal(store.bestiaryState(id),'ready');
    assert.equal(store.claimKill(row.spawnId,0,row.mapId,id),null);
    const before=store.bestiaryBonusBps,bytes=raw;
    fail=true;assert.throws(()=>store.collectMonster(id),/写入失败/);fail=false;
    assert.equal(raw,bytes);assert.equal(store.bestiaryState(id),'ready');
    assert(store.collectMonster(id));assert.equal(store.bestiaryBonusBps,before+bestiaryRewardBps(id));
    assert.equal(store.collectMonster(id),false);
}
assert.equal(store.bestiaryBonusBps,4300);
assert.equal(store.bestiaryState('huangquanLeader'),'unseen');assert.equal(store.collectMonster('huangquanLeader'),false);
const {bossHomeSpawnId,BOSS_HOME_ID}=require('../assets/scripts/core/BossHome.ts');
const homeKey=bossHomeSpawnId('huangquanLeader');
assert(store.claimMultiplayerKill(BOSS_HOME_ID,'huangquanLeader',homeKey,'book'));
assert.equal(store.bestiaryState('huangquanLeader'),'ready');
assert(store.collectMonster('huangquanLeader'));
assert.equal(store.collectMonster('huangquanLeader'),false);
assert.throws(()=>stale.upgradeMembership(),/另一窗口/);
store=open();assert.equal(store.bestiaryBonusBps,4600);
const map=require('./fixtures/combat-arena.json'),battle=new Battle(require('../assets/resources/data/original.json'),map);
battle.attachEconomy(store,map,false);assert.equal(battle.characterAttributes.monsterDamageBonusBps,4600);
const attacker={...battle.hero,attrs:{...battle.hero.attrs,3:100},castModifiers:battle.characterAttributes};
for(const kind of ['hero',...BESTIARY_IDS]){
    const target={...battle.hero,kind,hp:1000,defenseRange:[0,0]};
    battle.applyHit(attacker,target,{dmg:10000});
    assert.equal(1000-target.hp,kind==='hero'?100:146,kind);
}
const item=store.snapshot.instances.find(i=>items.find(m=>m.id===i.catalogId).kind==='weapon');
const legacy=store.projectInstance({...item,weaponAffixes:[{stat:'monsterDamageBonusBps',value:50}],equipmentAffixes:undefined});
assert.equal(legacy.attributes.attackSpeedBps,50);assert.equal(legacy.attributes.monsterDamageBonusBps,undefined);
const old=store.snapshot;delete old.bestiary;raw=JSON.stringify(old);
store=open();assert.equal(store.bestiaryState('deer'),'ready');assert.equal(store.bestiaryState('huangquanLeader'),'unseen');assert.equal(store.bestiaryBonusBps,0);
console.log('PASS bestiary: all 30 species, 22 ordinary/8 bosses, live 46%, first kill, single collection, failed writes, reload, legacy gear and receipts');
