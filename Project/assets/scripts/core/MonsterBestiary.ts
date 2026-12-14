import { BOSS_HOME_ID } from './BossHome';
import { MONSTER_TEMPLATES, monsterTemplateForMap } from './MonsterTemplates';

// One group per field in progression order, with its boss last. The tomb-exclusive boss follows.
export const BESTIARY_IDS = [
    'sheep', 'deer', 'orc', 'evilCentipede',
    'scorpion', 'steelFangSpiderNew', 'blackJawSpider', 'corpseKing',
    'redBoar', 'scorpionSnake', 'whiteBoar', 'niumoKing',
    'womaWarlord', 'niutoumo', 'niumoGuard', 'womaGuard', 'womaLeader',
    'bloodZombie', 'zumaStatue', 'zumaGuardian', 'zumaLeader',
    'dragonMoth', 'demonDragonBladesman', 'demonDragonBruiser', 'magicDragonLord',
    'fireLizard', 'templeGuard', 'giantScytheSpider', 'fireDragonGod',
    'huangquanLeader',
];
export type BestiaryProgress = Record<string,'ready'|'collected'>;
export function bestiaryRewardBps(id:string){
    return BESTIARY_IDS.includes(id) ? (MONSTER_TEMPLATES[id].category==='boss'?300:100) : 0;
}
export function bestiaryAvailable(id:string){
    return BESTIARY_IDS.includes(id) && (MONSTER_TEMPLATES[id].status==='field'
        || monsterTemplateForMap(BOSS_HOME_ID,id)?.status==='field');
}
export function validBestiary(progress:BestiaryProgress){
    return progress && typeof progress==='object' && !Array.isArray(progress)
        && Object.entries(progress).every(([id,state])=>bestiaryAvailable(id) && (state==='ready'||state==='collected'));
}
