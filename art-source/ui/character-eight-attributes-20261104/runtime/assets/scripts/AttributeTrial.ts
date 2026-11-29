import type { MapConfig } from './Battle';
import type { EquipmentLootEntry } from './EquipmentLoot';
/** Isolated fixture; production monster values and drop tables remain unassigned. */
export function attributeTrialMap():MapConfig {
    return {id:'attributeTrial',name:'属性试验场',width:48,height:48,seed:20261104,heroSpawn:{x:0,y:0},
        wolfSpawns:[],sheepSpawns:[{x:4,y:0}],obstacles:[]};
}
export const ATTRIBUTE_TRIAL_LOOT:EquipmentLootEntry[]=[{itemId:'weapon-wood-sword-192-width2-20261028',probabilityBps:1000}];
