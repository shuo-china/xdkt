import type { AutoRecycleSettings } from '../../../Project/assets/scripts/core/EquipmentRecycleModel';
import { ExtractedRoleStats, mutateAuthoritativeRoleSave } from './roleValidator';

export function craftingAction(action:string,params:Record<string,any>,rawSave:string){
    let actionResult:unknown;
    let extracted:ExtractedRoleStats;
    let profileDirty=false;
    if (action === 'recycle') {
        const ids = Array.isArray(params.instanceIds)
            ? params.instanceIds.map((x: unknown) => String(x))
            : [];
        const out = mutateAuthoritativeRoleSave(rawSave, eco => ({
            reward: eco.recycle(ids),
        }));
        actionResult = out.result;
        extracted = out.extracted;
    } else if (action === 'save_auto_recycle') {
        const settings = params.settings as AutoRecycleSettings;
        const out = mutateAuthoritativeRoleSave(rawSave, eco => ({
            reward: eco.saveAutoRecycle(settings),
        }));
        actionResult = out.result;
        extracted = out.extracted;
    } else if (action === 'enhance') {
        const instanceId = String(params.instanceId || '').trim();
        const out = mutateAuthoritativeRoleSave(rawSave, eco => {
            const expected =
                params.expectedLevel !== undefined
                    ? Number(params.expectedLevel)
                    : undefined;
            const result = eco.enhance(instanceId, expected);
            return { result };
        });
        actionResult = out.result;
        extracted = out.extracted;
        profileDirty = true;
    } else if (action === 'improve_weapon_luck') {
        const instanceId = String(params.instanceId || '').trim();
        const expectedLuck = Number(params.expectedLuck ?? 0);
        const out = mutateAuthoritativeRoleSave(rawSave, eco => ({
            result: eco.improveWeaponLuck(instanceId, expectedLuck),
        }));
        actionResult = out.result;
        extracted = out.extracted;
        profileDirty = true;
    } else throw Error('Unknown role action');
    return {actionResult,extracted,profileDirty};
}
