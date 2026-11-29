const {monsterTemplateForMap}=require('../assets/scripts/MonsterTemplates.ts'),{MAP_MONSTER_SPAWNS}=require('../assets/scripts/MapMonsterSpawns.ts'),{createMonsterLoot}=require('../assets/scripts/MonsterLootTables.ts'),{LEGACY_MONSTER_ECONOMY}=require('../assets/scripts/MonsterRewards.ts');
const loot=createMonsterLoot(require('../assets/resources/data/backpack-catalog.json').items);
// Read-only compatibility projection for pre-migration regression assertions, never a runtime source.
const equipmentDropTables={groups:loot.groups,normal:{},bosses:{}};
for(const [id,row] of Object.entries(loot.tables)){const [type,map,kind]=id.split(':');if(type==='normal'&&!kind)equipmentDropTables.normal[map]=row;}
const monsterRewards20261116={};
for(const [map,rows] of Object.entries(MAP_MONSTER_SPAWNS))for(const row of rows){
 const t=monsterTemplateForMap(map,row.monsterId),reward={...t.reward,...row.rewardOverride};
 if(t.category==='boss'){
  reward.respawnMs=row.respawn.delayMs;
  (equipmentDropTables.bosses[map]||={})[row.monsterId]=loot.tables[reward.lootTableId];
 }
 (monsterRewards20261116[map]||={})[row.monsterId]=reward;
}
module.exports={...LEGACY_MONSTER_ECONOMY,equipmentDropTables,monsterRewards20261116};
