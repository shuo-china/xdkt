import { ExtractedRoleStats, mutateAuthoritativeRoleSave } from './roleValidator';

export function warehouseAction(action:string,params:Record<string,any>,rawSave:string,nextMapId:string){
    let actionResult:unknown;
    let extracted:ExtractedRoleStats;
    let profileDirty=false;
    if (action === 'warehouse_deposit') {
        if (nextMapId !== 'mengzhong') {
            throw new Error('仅在盟重土城安全区可使用仓库');
        }
        const instanceId = String(params.instanceId || '').trim();
        const out = mutateAuthoritativeRoleSave(rawSave, eco =>
            eco.depositToWarehouse(instanceId)
        );
        actionResult = out.result;
        extracted = out.extracted;
    } else if (action === 'warehouse_withdraw') {
        if (nextMapId !== 'mengzhong') {
            throw new Error('仅在盟重土城安全区可使用仓库');
        }
        const instanceId = String(params.instanceId || '').trim();
        const out = mutateAuthoritativeRoleSave(rawSave, eco =>
            eco.withdrawFromWarehouse(instanceId)
        );
        actionResult = out.result;
        extracted = out.extracted;
    } else if (action === 'warehouse_sort') {
        if (nextMapId !== 'mengzhong') {
            throw new Error('仅在盟重土城安全区可使用仓库');
        }
        const out = mutateAuthoritativeRoleSave(rawSave, eco => eco.sortWarehouse());
        actionResult = out.result;
        extracted = out.extracted;
    } else throw Error('Unknown role action');
    return {actionResult,extracted,profileDirty};
}
