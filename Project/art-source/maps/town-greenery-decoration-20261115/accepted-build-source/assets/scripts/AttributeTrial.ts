import type { MapConfig } from './Battle';
import type { EquipmentLootEntry } from './EquipmentLoot';
/** Reference sheep combat/XP, with intentionally separate Project test loot and movement. */
export const ATTRIBUTE_TRIAL_SHEEP={hp:20,attack:[1,3] as [number,number],defense:[0,0] as [number,number],
    delayTime:400,reloadTime:2600,experience:20,damageBps:10000};
export function attributeTrialMap():MapConfig {
    return {id:'attributeTrial',name:'属性试验场',width:48,height:48,seed:20261104,heroSpawn:{x:0,y:0},
        wolfSpawns:[],sheepSpawns:[{x:4,y:0}],obstacles:[]};
}
export const ATTRIBUTE_TRIAL_LOOT:EquipmentLootEntry[]=[{itemId:'weapon-wood-sword-192-width2-20261028',probabilityBps:1000}];
