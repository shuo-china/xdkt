import type { SkillId } from '../../../Project/assets/scripts/core/ProjectUIState';
import { ExtractedRoleStats, mutateAuthoritativeRoleSave } from './roleValidator';

export function growthAction(action:string,params:Record<string,any>,rawSave:string){
    let actionResult:unknown;
    let extracted:ExtractedRoleStats;
    let profileDirty=false;
    if (action === 'upgrade_vip') {
        const out = mutateAuthoritativeRoleSave(rawSave, eco => {
            const expected =
                params.expectedVip !== undefined
                    ? Number(params.expectedVip)
                    : eco.vip;
            const level = eco.upgradeMembership(expected);
            return { vip: level };
        });
        actionResult = out.result;
        extracted = out.extracted;
        profileDirty = true;
    } else if (action === 'upgrade_stone') {
        const out = mutateAuthoritativeRoleSave(rawSave, eco => {
            const expected =
                params.expectedStone !== undefined
                    ? Number(params.expectedStone)
                    : eco.stone;
            const rank = eco.upgradeStone(expected);
            return { stone: rank };
        });
        actionResult = out.result;
        extracted = out.extracted;
        profileDirty = true;
    } else if (action === 'upgrade_skill') {
        const skillId = String(params.skillId || '') as SkillId;
        const out = mutateAuthoritativeRoleSave(rawSave, eco => {
            const expected =
                params.expectedLevel !== undefined
                    ? Number(params.expectedLevel)
                    : eco.level(skillId);
            const level = eco.upgradeSkill(skillId, expected);
            return { skillId, level };
        });
        actionResult = out.result;
        extracted = out.extracted;
        profileDirty = true;
    } else if (action === 'collect_bestiary') {
        const monsterId = String(params.monsterId || '').trim();
        const out = mutateAuthoritativeRoleSave(rawSave, eco => {
            const collected = eco.collectMonster(monsterId);
            if (!collected) {
                throw new Error('该怪物图鉴尚未达成或已激活');
            }
            return { monsterId, collected: true };
        });
        actionResult = out.result;
        extracted = out.extracted;
        profileDirty = true;
    } else throw Error('Unknown role action');
    return {actionResult,extracted,profileDirty};
}
