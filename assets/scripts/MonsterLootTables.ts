/** Basis points: 10000 = 100%. Multipliers affect chance only, never weight or quantity. */
export type DropBonusScope='equipment'|'none';
export interface IndependentDrop {id:string;catalogId:string;quantity:number;chanceBps:number;bonusScope:DropBonusScope}
export interface MonsterLootTable {mode:'singleWeighted';chanceBps:number;bonusScope:DropBonusScope;weights:Record<string,number>;weightTotal?:number;independent:IndependentDrop[]}
export interface MonsterLootContent {groups:Record<string,string[]>;tables:Record<string,MonsterLootTable>}
// Upper and lower bounds refer to the item's required wear level in the backpack catalog.
const WEAR_LEVEL_BANDS = {
    '1–9级': [1, 9], '10–14级': [10, 14], '15–19级': [15, 19], '20–23级': [20, 23],
    '24–26级': [24, 26], '27–29级': [27, 29], '30–32级': [30, 32], '33–35级': [33, 35],
    '36–40级': [36, 40], '41–42级': [41, 42], '43–45级': [43, 45], '46–48级': [46, 48],
    '49–52级': [49, 52], '53–60级': [53, 60],
} as const;

// Every entry is the base percent per kill. Each integer weight represents 0.001%.
function perKill(percentages: Partial<Record<keyof typeof WEAR_LEVEL_BANDS, number>>): MonsterLootTable {
    const weights: Record<string, number> = {};
    let weightTotal = 0;
    for (const [band, percent] of Object.entries(percentages)) {
        const weight = Math.round(percent * 1000);
        if (!Number.isSafeInteger(weight) || weight <= 0 || weight / 1000 !== percent) {
            throw new Error('Invalid per-kill equipment rate: ' + band);
        }
        weights[band] = weight;
        weightTotal += weight;
    }
    return { mode: 'singleWeighted', chanceBps: weightTotal / 10, bonusScope: 'equipment', weights, weightTotal, independent: [] };
}

export function createMonsterLoot(catalog: readonly {id: string; requiredLevel?: number}[]): MonsterLootContent {
    const groups: Record<string, string[]> = {};
    for (const [band, [minimum, maximum]] of Object.entries(WEAR_LEVEL_BANDS)) {
        groups[band] = catalog.filter(item => item.requiredLevel >= minimum && item.requiredLevel <= maximum)
            .map(item => item.id);
    }

    return { groups, tables: {
        'normal:squareForest': perKill({'1–9级': 10}),
        'normal:squareForest:orc': perKill({'1–9级': 7, '10–14级': 4}),
        'boss:squareForest:evilCentipede': perKill({'1–9级': 5, '10–14级': 14, '15–19级': 6}),

        'normal:centipedeCave': perKill({'10–14级': 4.5, '15–19级': 2.5}),
        'normal:centipedeCave:spiders': perKill({'10–14级': 1.5, '15–19级': 4.5, '20–23级': 2}),
        'normal:centipedeCave:blackJawSpider': perKill({'10–14级': 1, '15–19级': 3.5, '20–23级': 4}),
        'boss:centipedeCave:corpseKing': perKill({'15–19级': 5, '20–23级': 12, '24–26级': 3}),

        'normal:lostDesert': perKill({'20–23级': 3.5, '24–26级': 1.75, '27–29级': 0.25}),
        'normal:lostDesert:scorpionSnake': perKill({'20–23级': 2, '24–26级': 2.75, '27–29级': 0.75}),
        'normal:lostDesert:whiteBoar': perKill({'24–26级': 3.5, '27–29级': 2.5}),
        'boss:lostDesert:niumoKing': perKill({'30–32级': 12.5}),

        'normal:womaForestTemple': perKill({'24–26级': 1.25, '27–29级': 2.5, '30–32级': 0.75}),
        'normal:womaForestTemple:womaGuard': perKill({'27–29级': 2.5, '30–32级': 2.4, '33–35级': 0.1}),
        'boss:womaForestTemple:womaLeader': perKill({'30–32级': 6.5, '33–35级': 2, '36–40级': 1.5}),

        'normal:womaTemple': perKill({'30–32级': 2.6, '33–35级': 0.25, '36–40级': 0.15}),
        'normal:womaTemple:guardians': perKill({'33–35级': 0.3, '36–40级': 0.375, '41–42级': 0.075}),
        'normal:womaTemple:zumaGuardian': perKill({'33–35级': 0.375, '36–40级': 0.5, '41–42级': 0.125}),
        'boss:womaTemple:huangquanLeader': perKill({'36–40级': 4, '41–42级': 2, '43–45级': 1.5, '46–48级': 0.75}),

        'normal:demonDragonWasteland': perKill({'41–42级': 0.2, '43–45级': 0.1, '46–48级': 0.05}),
        'normal:demonDragonWasteland:demonDragonBruiser': perKill({'41–42级': 0.25, '43–45级': 0.16, '46–48级': 0.08, '49–52级': 0.01}),
        'boss:demonDragonWasteland:magicDragonLord': perKill({'43–45级': 2.5, '46–48级': 1.4, '49–52级': 1, '53–60级': 0.1}),
    } };
}
export function dropChance(chanceBps:number,scope:DropBonusScope,equipmentBonusBps:number){return Math.min(1,chanceBps/10000*(scope==='equipment'?1+Math.max(0,equipmentBonusBps)/10000:1));}
