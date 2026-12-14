import type { Slot } from '../../../Project/assets/scripts/core/Equipment';
import { ExtractedRoleStats, mutateAuthoritativeRoleSave } from './roleValidator';

export function equipmentAction(action:string,params:Record<string,any>,rawSave:string){
    let actionResult:unknown;
    let extracted:ExtractedRoleStats;
    let profileDirty=false;
    if (action === 'buy_equipment') {
        const catalogId = String(params.catalogId || '').trim();
        const out = mutateAuthoritativeRoleSave(rawSave, eco => {
            const instanceId = eco.buyEquipment(catalogId);
            return { instanceId, catalogId };
        });
        actionResult = out.result;
        extracted = out.extracted;
    } else if (action === 'equip') {
        const slot = String(params.slot || '') as Slot;
        const instanceId =
            params.instanceId === null || params.instanceId === ''
                ? null
                : String(params.instanceId);
        const out = mutateAuthoritativeRoleSave(rawSave, eco => {
            eco.equip(slot, instanceId);
            return { slot, instanceId };
        });
        actionResult = out.result;
        extracted = out.extracted;
        profileDirty = true;
    } else if (action === 'lock_equipment') {
        const instanceId = String(params.instanceId || '').trim();
        const locked = Boolean(params.locked);
        const out = mutateAuthoritativeRoleSave(rawSave, eco => {
            eco.setEquipmentLocked(instanceId, locked);
            return { instanceId, locked };
        });
        actionResult = out.result;
        extracted = out.extracted;
    } else throw Error('Unknown role action');
    return {actionResult,extracted,profileDirty};
}
